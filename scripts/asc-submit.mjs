// Submits an uploaded Safari build to App Review.
//
//   npm run safari:submit -- 0.8.0              waits for the build, then submits it
//   npm run safari:submit -- --has-build 0.8.0  prints exists=true|false and stops
//
// The upload itself is xcodebuild's job and needs a Mac (safari-archive.sh);
// everything after it is the App Store Connect API and does not. Credentials:
//
//   ASC_KEY_ID          the API key's ID
//   ASC_ISSUER_ID       the team's issuer ID
//   ASC_KEY_P8_BASE64   the .p8 private key, base64-encoded
//
// In order: wait until Apple has processed the build, stop if a macOS submission
// is already with App Review, find or create the version, fill in What's New,
// attach the build, and submit. Every step looks before it writes, so running it
// again after a failure picks up where the last run stopped.
//
// No dependency: Node signs the ES256 token itself.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildNumber } from './lib/safari.mjs';

export const API = 'https://api.appstoreconnect.apple.com';
export const APP_ID = '6838958669'; // public: it is in the App Store URL
export const FALLBACK_NOTES = 'Bug fixes and improvements.';
const PLATFORM = 'MAC_OS';
const NOTES_LIMIT = 4000;

/** With App Review, or waiting on a person: a second submission is not possible. */
const BUSY = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES', 'CANCELING', 'COMPLETING'];

/** Version states App Store Connect still lets us change. */
const EDITABLE = [
  'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY',
];

/** Scopes whose changes someone using the app can notice. */
const VISIBLE_SCOPES = ['popup', 'overlay', 'parser', 'rates', 'background', 'calc'];

export class AscError extends Error {}

export function readCredentials(env) {
  const names = ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8_BASE64'];
  const missing = names.filter((name) => !env[name] || !env[name].trim());
  if (missing.length > 0) {
    throw new AscError(`missing ${missing.join(', ')} -- see docs/safari/README.md`);
  }
  let privateKey;
  try {
    privateKey = crypto.createPrivateKey(Buffer.from(env.ASC_KEY_P8_BASE64, 'base64'));
  } catch {
    // The parser's own message is dropped: nothing about the key goes in a log.
    throw new AscError('ASC_KEY_P8_BASE64 is not a base64-encoded .p8 key');
  }
  return { keyId: env.ASC_KEY_ID.trim(), issuerId: env.ASC_ISSUER_ID.trim(), privateKey };
}

/** Apple refuses a token that lives longer than 20 minutes; this one lives 10. */
export function token({ keyId, issuerId, privateKey }, now = Date.now()) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const iat = Math.floor(now / 1000);
  const unsigned = `${encode({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${encode({
    iss: issuerId, iat, exp: iat + 600, aud: 'appstoreconnect-v1',
  })}`;
  const signature = crypto.sign('sha256', Buffer.from(unsigned), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363', // JWT wants raw r||s, not the DER Node defaults to
  });
  return `${unsigned}.${signature.toString('base64url')}`;
}

/**
 * What's New, from release-please's changelog section for this version.
 *
 * Only features and fixes in a scope a user can see, without the scope, the
 * links and the hashes: the App Store shows plain text, and a CI change is not
 * news to anyone reading it there.
 */
export function whatsNew(changelog, version) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`)
    || line.startsWith(`## ${version} `));
  if (start === -1) return FALLBACK_NOTES;

  const notes = [];
  let wanted = false;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (line.startsWith('### ')) wanted = /Features|Bug Fixes/.test(line);
    const item = /^\* \*\*([\w-]+):\*\* (.+)$/.exec(line);
    if (!wanted || !item || !VISIBLE_SCOPES.includes(item[1])) continue;
    const text = item[2]
      .replace(/\s*\(\[[^\]]+\]\([^)]*\)\)/g, '') // ([#1](url)) ([abc](url))
      .replace(/,\s*closes\s.*$/, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[`*]/g, '')
      .trim();
    notes.push(`- ${text[0].toUpperCase()}${text.slice(1)}`);
  }

  let result = '';
  for (const note of notes) {
    if (result.length + note.length + 1 > NOTES_LIMIT) break;
    result += `${result ? '\n' : ''}${note}`;
  }
  return result || FALLBACK_NOTES;
}

const isTransient = (status) => status === 429 || status >= 500;

/** The API, reduced to one call that returns parsed JSON or throws. */
function client(credentials, io) {
  return async function call(method, route, { query, body } = {}) {
    const url = new URL(route, API);
    for (const [name, value] of Object.entries(query || {})) url.searchParams.set(name, value);
    let response;
    try {
      response = await io.fetch(url.href, {
        method,
        headers: {
          // Per request: waiting for a build outlasts any one token.
          Authorization: `Bearer ${token(credentials)}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (error) {
      const failure = new AscError(`${method} ${url.pathname}: ${error.message}`);
      failure.transient = true;
      throw failure;
    }
    const text = await response.text();
    if (response.status >= 200 && response.status < 300) return text ? JSON.parse(text) : {};

    let detail = text.trim();
    try {
      detail = JSON.parse(text).errors.map((e) => `  - ${e.code}: ${e.detail || e.title}`).join('\n');
    } catch { /* not the API's error shape; show it as it came */ }
    const hint = response.status === 401 || response.status === 403
      ? ' -- the API key is wrong, revoked or lacks the App Manager role; see docs/safari/README.md'
      : '';
    const failure = new AscError(`${method} ${url.pathname}: HTTP ${response.status}${hint}\n${detail}`);
    failure.transient = isTransient(response.status);
    throw failure;
  };
}

const defaults = {
  fetch: (...args) => globalThis.fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (line) => console.error(line),
  interval: 30_000,
  attempts: 90, // 45 minutes; processing usually takes a few
};

async function findBuild(call, version) {
  const { data = [] } = await call('GET', '/v1/builds', {
    query: {
      'filter[app]': APP_ID,
      'filter[version]': String(buildNumber(version)),
      'filter[preReleaseVersion.version]': version,
      'filter[preReleaseVersion.platform]': PLATFORM,
    },
  });
  return data[0] || null;
}

/** Whether this version's build is already uploaded, so a retry need not repeat it. */
export async function hasBuild(version, credentials, io = {}) {
  const build = await findBuild(client(credentials, { ...defaults, ...io }), version);
  return Boolean(build) && ['PROCESSING', 'VALID'].includes(build.attributes.processingState);
}

async function waitForBuild(call, version, io) {
  const name = `${version} (${buildNumber(version)})`;
  let last = 'not visible yet';
  for (let i = 0; i < io.attempts; i += 1) {
    try {
      const build = await findBuild(call, version);
      const state = build?.attributes.processingState || 'not visible yet';
      if (state === 'VALID') return build;
      if (state === 'FAILED' || state === 'INVALID') {
        throw new AscError(`Apple marked build ${name} ${state}; the reason arrives by email`);
      }
      if (state !== last) io.log(`asc-submit: build ${name} is ${state}`);
      last = state;
    } catch (error) {
      if (!error.transient) throw error;
      io.log(`asc-submit: ${error.message.split('\n')[0]}; still waiting`);
    }
    await io.sleep(io.interval);
  }
  throw new AscError(
    `build ${name} was not ready after ${(io.attempts * io.interval) / 60_000} minutes (last: ${last})`,
  );
}

/** Finds or creates the version, and gives it the build and What's New. */
async function prepareVersion(call, version, build, notes, io) {
  const { data: versions = [] } = await call('GET', `/v1/apps/${APP_ID}/appStoreVersions`, {
    query: { 'filter[platform]': PLATFORM, include: 'build', limit: '200' },
  });
  const stateOf = (entry) => entry.attributes.appVersionState;
  const attached = (entry) => entry.relationships?.build?.data?.id === build.id;

  let target = versions.find((entry) => entry.attributes.versionString === version);
  // Already in a draft submission, which locks it: a previous run got this far.
  if (target && stateOf(target) === 'READY_FOR_REVIEW' && attached(target)) return target;
  if (target && !EDITABLE.includes(stateOf(target))) {
    throw new AscError(`version ${version} is ${stateOf(target)} and can no longer be changed`);
  }

  if (!target) {
    // App Store Connect allows one editable version at a time, so an existing
    // one is renamed rather than joined by a second.
    const editable = versions.find((entry) => EDITABLE.includes(stateOf(entry)));
    if (editable) {
      io.log(`asc-submit: reusing version ${editable.attributes.versionString} as ${version}`);
      ({ data: target } = await call('PATCH', `/v1/appStoreVersions/${editable.id}`, {
        body: {
          data: { type: 'appStoreVersions', id: editable.id, attributes: { versionString: version } },
        },
      }));
    } else {
      io.log(`asc-submit: creating version ${version}`);
      ({ data: target } = await call('POST', '/v1/appStoreVersions', {
        body: {
          data: {
            type: 'appStoreVersions',
            attributes: { platform: PLATFORM, versionString: version, releaseType: 'AFTER_APPROVAL' },
            relationships: { app: { data: { type: 'apps', id: APP_ID } } },
          },
        },
      }));
    }
  }

  await call('PATCH', `/v1/appStoreVersions/${target.id}/relationships/build`, {
    body: { data: { type: 'builds', id: build.id } },
  });

  // Required in every language the listing has, and the changelog is English.
  const { data: localizations = [] } = await call(
    'GET', `/v1/appStoreVersions/${target.id}/appStoreVersionLocalizations`, { query: { limit: '50' } },
  );
  for (const { id } of localizations) {
    await call('PATCH', `/v1/appStoreVersionLocalizations/${id}`, {
      body: { data: { type: 'appStoreVersionLocalizations', id, attributes: { whatsNew: notes } } },
    });
  }
  return target;
}

/**
 * Takes one uploaded version to App Review. Everything with a side effect comes
 * in through `io`, so the tests drive it without a network.
 */
export async function submit(version, notes, credentials, overrides = {}) {
  const io = { ...defaults, ...overrides };
  const call = client(credentials, io);

  const build = await waitForBuild(call, version, io);
  io.log(`asc-submit: build ${version} (${buildNumber(version)}) is ready`);

  const { data: submissions = [] } = await call('GET', '/v1/reviewSubmissions', {
    query: {
      'filter[app]': APP_ID,
      'filter[platform]': PLATFORM,
      'filter[state]': ['READY_FOR_REVIEW', ...BUSY].join(','),
    },
  });
  const busy = submissions.find((entry) => BUSY.includes(entry.attributes.state));
  if (busy) return { submitted: false, state: busy.attributes.state };

  const target = await prepareVersion(call, version, build, notes, io);

  let submission = submissions.find((entry) => entry.attributes.state === 'READY_FOR_REVIEW');
  let items = [];
  if (submission) {
    ({ data: items = [] } = await call('GET', `/v1/reviewSubmissions/${submission.id}/items`, {
      query: { include: 'appStoreVersion', limit: '50' },
    }));
    // A draft someone is preparing by hand is theirs to send.
    if (items.some((item) => item.relationships?.appStoreVersion?.data?.id !== target.id)) {
      throw new AscError('a draft submission in App Store Connect holds other items; submit it by hand');
    }
  } else {
    ({ data: submission } = await call('POST', '/v1/reviewSubmissions', {
      body: {
        data: {
          type: 'reviewSubmissions',
          attributes: { platform: PLATFORM },
          relationships: { app: { data: { type: 'apps', id: APP_ID } } },
        },
      },
    }));
  }

  if (items.length === 0) {
    await call('POST', '/v1/reviewSubmissionItems', {
      body: {
        data: {
          type: 'reviewSubmissionItems',
          relationships: {
            reviewSubmission: { data: { type: 'reviewSubmissions', id: submission.id } },
            appStoreVersion: { data: { type: 'appStoreVersions', id: target.id } },
          },
        },
      },
    });
  }

  await call('PATCH', `/v1/reviewSubmissions/${submission.id}`, {
    body: { data: { type: 'reviewSubmissions', id: submission.id, attributes: { submitted: true } } },
  });
  io.log(`asc-submit: ${version} submitted; the result arrives by email`);
  return { submitted: true };
}

async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args[0] === '--has-build';
  const version = checkOnly ? args[1] : args[0];
  try {
    buildNumber(version); // refuses anything that is not a version
    const credentials = readCredentials(process.env);
    if (checkOnly) {
      console.log(`exists=${await hasBuild(version, credentials)}`);
      return;
    }

    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
    const notes = whatsNew(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), version);
    const result = await submit(version, notes, credentials);
    if (!result.submitted) {
      const message = `Build ${version} (${buildNumber(version)}) uploaded, submit manually after `
        + `current review (${result.state}).`;
      console.log(`::warning title=Mac App Store::${message}`);
      if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Mac App Store\n\n${message} `
          + 'See docs/safari/README.md, "Submitting by hand".\n');
      }
    }
  } catch (error) {
    console.error(`asc-submit: ${error instanceof AscError ? error.message : error.stack}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
