'use strict';

// Covers the App Store Connect submission without a network: the token, What's
// New, and every path from an uploaded build to App Review. The upload itself
// needs macOS, Xcode and the certificates, so it is not covered here.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const load = () => import('../scripts/asc-submit.mjs');

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const credentials = { keyId: 'KEY1', issuerId: 'issuer-1', privateKey };

const build = (processingState) => ({ type: 'builds', id: 'b1', attributes: { processingState } });
const version = (id, versionString, appVersionState, buildId) => ({
  type: 'appStoreVersions',
  id,
  attributes: { versionString, appVersionState },
  relationships: buildId ? { build: { data: { type: 'builds', id: buildId } } } : {},
});
const submission = (id, state) => ({ type: 'reviewSubmissions', id, attributes: { state } });

/** A small App Store Connect: `state` is what it holds, `writes` what was sent. */
function fakeApi(state) {
  const writes = [];
  const polls = [...(state.builds || [[build('VALID')]])];
  const fetch = async (href, { method, body }) => {
    const { pathname: route, searchParams } = new URL(href);
    const answer = (status, json) => ({ status, text: async () => (json ? JSON.stringify(json) : '') });
    if (method === 'GET') {
      if (route === '/v1/builds') {
        const next = polls.length > 1 ? polls.shift() : polls[0];
        if (typeof next === 'number') return answer(next, { errors: [{ code: 'X', detail: 'no' }] });
        return answer(200, { data: next });
      }
      if (route.endsWith('/appStoreVersions')) return answer(200, { data: state.versions || [] });
      if (route === '/v1/reviewSubmissions') {
        assert.equal(searchParams.get('filter[platform]'), 'MAC_OS');
        return answer(200, { data: state.submissions || [] });
      }
      if (route.endsWith('/items')) return answer(200, { data: state.items || [] });
      if (route.endsWith('/appStoreVersionLocalizations')) {
        return answer(200, { data: [{ id: 'en' }, { id: 'sv' }] });
      }
    }
    writes.push({ call: `${method} ${route}`, body: JSON.parse(body) });
    if (route.endsWith('/relationships/build')) return answer(204);
    const id = route === '/v1/appStoreVersions' ? 'v-new' : route.split('/').pop();
    return answer(method === 'POST' ? 201 : 200, {
      data: { id: route === '/v1/reviewSubmissions' ? 's-new' : id, attributes: {} },
    });
  };
  return { io: { fetch, sleep: async () => {}, log: () => {}, attempts: 4, interval: 1 }, writes };
}

const calls = (writes) => writes.map(({ call }) => call);

test('the token is an ES256 JWT Apple will accept', async () => {
  const { token } = await load();
  const [header, claims, signature] = token(credentials, 1_700_000_000_000).split('.');
  const decode = (part) => JSON.parse(Buffer.from(part, 'base64url'));

  assert.deepEqual(decode(header), { alg: 'ES256', kid: 'KEY1', typ: 'JWT' });
  const { iss, aud, iat, exp } = decode(claims);
  assert.deepEqual([iss, aud, iat], ['issuer-1', 'appstoreconnect-v1', 1_700_000_000]);
  assert.ok(exp - iat <= 1200, 'Apple refuses more than 20 minutes');
  assert.ok(crypto.verify(
    'sha256',
    Buffer.from(`${header}.${claims}`),
    { key: publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(signature, 'base64url'),
  ));
});

test('missing or malformed credentials are named, and never printed', async () => {
  const { readCredentials } = await load();
  assert.throws(() => readCredentials({}), /ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64/);
  const env = { ASC_KEY_ID: 'k', ASC_ISSUER_ID: 'i', ASC_KEY_P8_BASE64: 'c2VjcmV0' };
  assert.throws(() => readCredentials(env), (error) => {
    assert.match(error.message, /ASC_KEY_P8_BASE64/);
    assert.doesNotMatch(error.message, /c2VjcmV0|secret/);
    return true;
  });
  env.ASC_KEY_P8_BASE64 = Buffer.from(pem).toString('base64');
  assert.equal(readCredentials(env).keyId, 'k');
});

test("What's New keeps what a user can notice, as plain text", async () => {
  const { whatsNew, FALLBACK_NOTES } = await load();
  const link = '([#1](https://x.test/1)) ([abc1234](https://x.test/c))';
  const changelog = [
    '# Changelog', '',
    '## [0.8.0](https://x.test) (2026-12-22)', '',
    '### Features', '',
    `* **safari:** generate the project ${link}`,
    `* **calc:** price against \`income\` after expenses ${link}, closes [#2](https://x.test/2)`, '',
    '### Bug Fixes', '', `* **popup:** scale the result ${link}`, '',
    '### Documentation', '', `* **popup:** describe it ${link}`, '',
    '## [0.7.1](https://x.test) (2026-11-25)', '',
    '### Bug Fixes', '', `* **overlay:** older ${link}`,
    '## [0.7.0](https://x.test) (2026-11-19)', '',
    '### Features', '', `* **release:** internal ${link}`,
  ].join('\n');

  assert.equal(whatsNew(changelog, '0.8.0'), '- Price against income after expenses\n- Scale the result');
  assert.equal(whatsNew(changelog, '0.7.1'), '- Older');
  assert.equal(whatsNew(changelog, '0.7.0'), FALLBACK_NOTES, 'nothing visible to a user');
  assert.equal(whatsNew(changelog, '9.9.9'), FALLBACK_NOTES, 'no such section');
});

test('a new version is created, given the build and notes, and submitted', async () => {
  const { submit } = await load();
  const { io, writes } = fakeApi({
    builds: [[], 503, [build('PROCESSING')], [build('VALID')]],
    versions: [version('v-old', '0.7.1', 'READY_FOR_DISTRIBUTION', 'b0')],
  });

  assert.deepEqual(await submit('0.8.0', 'Notes', credentials, io), { submitted: true });
  assert.deepEqual(calls(writes), [
    'POST /v1/appStoreVersions',
    'PATCH /v1/appStoreVersions/v-new/relationships/build',
    'PATCH /v1/appStoreVersionLocalizations/en',
    'PATCH /v1/appStoreVersionLocalizations/sv',
    'POST /v1/reviewSubmissions',
    'POST /v1/reviewSubmissionItems',
    'PATCH /v1/reviewSubmissions/s-new',
  ]);
  assert.deepEqual(writes[0].body.data.attributes, {
    platform: 'MAC_OS', versionString: '0.8.0', releaseType: 'AFTER_APPROVAL',
  });
  assert.equal(writes[2].body.data.attributes.whatsNew, 'Notes');
  assert.equal(writes.at(-1).body.data.attributes.submitted, true);
});

test('an editable version is reused rather than joined by a second', async () => {
  const { submit } = await load();
  const { io, writes } = fakeApi({ versions: [version('v1', '0.7.2', 'REJECTED')] });
  await submit('0.8.0', 'Notes', credentials, io);
  assert.equal(writes[0].call, 'PATCH /v1/appStoreVersions/v1');
  assert.equal(writes[0].body.data.attributes.versionString, '0.8.0');
  assert.ok(!calls(writes).includes('POST /v1/appStoreVersions'));
});

test('while another submission is with App Review, nothing is changed', async () => {
  const { submit } = await load();
  for (const state of ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES']) {
    const { io, writes } = fakeApi({ submissions: [submission('s1', state)] });
    assert.deepEqual(await submit('0.8.0', 'Notes', credentials, io), { submitted: false, state });
    assert.deepEqual(writes, []);
  }
});

test('a retry finishes the draft the last run left behind', async () => {
  const { submit } = await load();
  const { io, writes } = fakeApi({
    versions: [version('v1', '0.8.0', 'READY_FOR_REVIEW', 'b1')],
    submissions: [submission('s1', 'READY_FOR_REVIEW')],
    items: [{ id: 'i1', relationships: { appStoreVersion: { data: { id: 'v1' } } } }],
  });
  await submit('0.8.0', 'Notes', credentials, io);
  assert.deepEqual(calls(writes), ['PATCH /v1/reviewSubmissions/s1']);
});

test("a draft holding someone's other items is not submitted", async () => {
  const { submit } = await load();
  const { io, writes } = fakeApi({
    versions: [version('v1', '0.8.0', 'PREPARE_FOR_SUBMISSION')],
    submissions: [submission('s1', 'READY_FOR_REVIEW')],
    items: [{ id: 'i1', relationships: {} }],
  });
  await assert.rejects(submit('0.8.0', 'Notes', credentials, io), /other items/);
  assert.ok(!calls(writes).some((call) => call.includes('reviewSubmission')));
});

test('a build that fails, never arrives, or cannot be asked about stops it', async () => {
  const { submit } = await load();
  const run = (state) => submit('0.8.0', 'Notes', credentials, fakeApi(state).io);
  await assert.rejects(run({ builds: [[build('INVALID')]] }), /0\.8\.0 \(800\) INVALID/);
  await assert.rejects(run({ builds: [[]] }), /not ready after .* not visible yet/);
  await assert.rejects(run({ builds: [401] }), /HTTP 401 -- the API key/);
  await assert.rejects(
    run({ versions: [version('v1', '0.8.0', 'READY_FOR_DISTRIBUTION')] }),
    /can no longer be changed/,
  );
});

test('an uploaded build is recognised, so a retry does not upload it twice', async () => {
  const { hasBuild } = await load();
  const has = (builds) => hasBuild('0.8.0', credentials, fakeApi({ builds: [builds] }).io);
  assert.equal(await has([]), false);
  assert.equal(await has([build('PROCESSING')]), true);
  assert.equal(await has([build('VALID')]), true);
  assert.equal(await has([build('INVALID')]), false);
});
