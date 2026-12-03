'use strict';

// Guards the repository's own contract. The commit types and scopes are declared
// in three places that have to agree -- commitlint, the PR-title workflow and
// CONTRIBUTING.md -- and the packaging ignore list has to keep non-runtime files
// out of the zip. Nothing here touches the extension; it exists so that drift in
// the tooling fails a test run instead of a release.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const pkg = JSON.parse(read('package.json'));
const commitlint = require('../commitlint.config.js');

/** Pulls the items out of a `key: |` YAML block scalar. */
function blockScalarList(yaml, key) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((line) => line.trim() === `${key}: |`);
  assert.notEqual(start, -1, `expected a "${key}: |" block`);
  const indent = lines[start].match(/^ */)[0].length;
  const items = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') break;
    if (line.match(/^ */)[0].length <= indent) break;
    items.push(line.trim());
  }
  return items;
}

/** Pulls the `backticked` tokens out of a "**Label** — ..." paragraph. */
function documentedTokens(markdown, label) {
  const start = markdown.indexOf(`**${label}** —`);
  assert.notEqual(start, -1, `expected a "**${label}**" paragraph in CONTRIBUTING.md`);
  const end = markdown.indexOf('Nothing else.', start);
  assert.notEqual(end, -1, `expected "Nothing else." after **${label}**`);
  return [...markdown.slice(start, end).matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

test('package.json exposes every script the workflows and docs call', () => {
  for (const script of [
    'test',
    'lint',
    'build',
    'sign',
    'snapshot',
    'check-zip',
    'check-privacy',
    'measure-popup',
    'publish:chrome',
    'publish:edge',
    'chrome:zip',
    'edge:zip',
    'safari:project',
    'safari:build-number',
    'prepare',
  ]) {
    assert.equal(typeof pkg.scripts[script], 'string', `missing npm script: ${script}`);
  }
});

/** A script with its comments stripped: the code is what must not spring a trap. */
function codeOf(file) {
  return fs.readFileSync(path.join(root, file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
}

test('the hand-upload zip is fetched from a release, never built locally', () => {
  // The trap this closes: while a release PR is held, main runs ahead of the tag
  // but manifest.json still carries the released version, so `npm run build`
  // produces a zip named for the old version carrying the next one's code. The
  // zip to upload is the one CI attached to the tag.
  assert.match(
    codeOf('scripts/lib/release-zip.mjs'),
    /release', 'download'/,
    'it must download the release artifact',
  );
  // `web-ext-artifacts` is where the download lands, so the test names the
  // three ways a zip could be built instead of the directory it would land in.
  // Both store scripts go through the shared module, so all three are checked.
  for (const file of [
    'scripts/lib/release-zip.mjs',
    'scripts/chrome-zip.mjs',
    'scripts/edge-zip.mjs',
  ]) {
    assert.ok(
      !/web-ext build|run build|\bnpx\b/.test(codeOf(file)),
      `${file} must not build a zip of its own`,
    );
  }

  // And the docs point at the command rather than describing the steps.
  assert.match(fs.readFileSync(path.join(root, 'docs/chrome/README.md'), 'utf8'), /npm run chrome:zip/);

  // Edge's by-hand route must name its own command: the Chrome zip is a
  // different artifact, and Partner Center rejects it. The docs used to say
  // "the same bytes go to every store", which is how a release went wrong.
  const edge = fs.readFileSync(path.join(root, 'docs/edge/README.md'), 'utf8');
  assert.match(edge, /npm run edge:zip/, 'the Edge docs must name edge:zip');
  assert.match(edge, /background\.scripts/, 'the Edge docs must say the key has to go');
  assert.ok(
    !/same bytes go to every store/.test(edge),
    'the Edge docs must not claim every store takes the same zip',
  );
});

test('Edge is sent a package with background.scripts removed, and the others are not', () => {
  // manifest.json carries both background keys on purpose: Firefox MV3 needs
  // `scripts`, Chrome ignores it, and Edge refuses the pair. Only the Edge
  // upload may differ -- if this rule leaks into the build, AMO gets a manifest
  // with no background at all.
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.ok(manifest.background.scripts, 'manifest.json must keep background.scripts for AMO');
  assert.ok(manifest.background.service_worker, 'manifest.json must keep service_worker');

  // The rule lives in one module, and both routes to Edge go through it.
  for (const file of ['scripts/edge-zip.mjs', 'scripts/edge-publish.mjs']) {
    assert.match(codeOf(file), /edge-package\.mjs/, `${file} must use the shared Edge package rule`);
  }
  // Nothing else may strip it: that would change what AMO or Chrome receives.
  // (`background/` the directory is fine and expected; the keys are not.)
  for (const file of ['scripts/chrome-zip.mjs', 'scripts/check-zip.mjs', 'scripts/lib/release-zip.mjs']) {
    assert.ok(
      !/background\.scripts|service_worker/.test(codeOf(file)),
      `${file} must not touch the background keys`,
    );
  }
});

test('Edge is sent a package with background.scripts removed, and the others are not', () => {
  // manifest.json carries both background keys on purpose: Firefox MV3 needs
  // `scripts`, Chrome ignores it, and Edge refuses the pair. Only the Edge
  // upload may differ -- if this rule leaks into the build, AMO gets a manifest
  // with no background at all.
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.ok(manifest.background.scripts, 'manifest.json must keep background.scripts for AMO');
  assert.ok(manifest.background.service_worker, 'manifest.json must keep service_worker');

  // The rule lives in one module, and both routes to Edge go through it.
  for (const file of ['scripts/edge-zip.mjs', 'scripts/edge-publish.mjs']) {
    assert.match(codeOf(file), /edge-package\.mjs/, `${file} must use the shared Edge package rule`);
  }
  // Nothing else may strip it: that would change what AMO or Chrome receives.
  // (`background/` the directory is fine and expected; the keys are not.)
  for (const file of ['scripts/chrome-zip.mjs', 'scripts/check-zip.mjs', 'scripts/lib/release-zip.mjs']) {
    assert.ok(
      !/background\.scripts|service_worker/.test(codeOf(file)),
      `${file} must not touch the background keys`,
    );
  }
});

test('the test script names files rather than a directory', () => {
  // `node --test tests/` is not portable: Node 26 scans the directory, while
  // Node 24 -- which CI runs -- takes the positional as a single test file and
  // dies with MODULE_NOT_FOUND. Letting the shell expand the glob hands Node
  // explicit file paths, which every version accepts.
  assert.match(
    pkg.scripts.test,
    /tests\/\*\.test\.js/,
    'npm test must pass explicit file paths, not a bare directory',
  );

  const suites = fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.js'));
  assert.ok(suites.length > 0, 'tests/ must contain at least one *.test.js file');
});

test('.gitignore keeps build output and secrets out of the repository', () => {
  const ignored = read('.gitignore')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const entry of [
    'node_modules/',
    'web-ext-artifacts/',
    'dist/',
    'coverage/',
    '.env',
    '.env.*',
    '.amo-upload-uuid',
    '*.log',
    '.DS_Store',
  ]) {
    assert.ok(ignored.includes(entry), `.gitignore is missing ${entry}`);
  }
});

test('commitlint, the pr-title workflow and CONTRIBUTING.md agree on the types', () => {
  const fromCommitlint = commitlint.rules['type-enum'][2];
  const fromWorkflow = blockScalarList(read('.github/workflows/pr-title.yml'), 'types');
  const fromDocs = documentedTokens(read('CONTRIBUTING.md'), 'Types');

  assert.deepEqual([...fromWorkflow].sort(), [...fromCommitlint].sort());
  assert.deepEqual([...fromDocs].sort(), [...fromCommitlint].sort());
});

test('commitlint, the pr-title workflow and CONTRIBUTING.md agree on the scopes', () => {
  const fromCommitlint = commitlint.rules['scope-enum'][2];
  const fromWorkflow = blockScalarList(read('.github/workflows/pr-title.yml'), 'scopes');
  const fromDocs = documentedTokens(read('CONTRIBUTING.md'), 'Scopes');

  assert.deepEqual([...fromWorkflow].sort(), [...fromCommitlint].sort());
  assert.deepEqual([...fromDocs].sort(), [...fromCommitlint].sort());
});

test('commitlint enforces a scope and a 72 character header', () => {
  assert.deepEqual(commitlint.rules['scope-empty'], [2, 'never']);
  assert.deepEqual(commitlint.rules['header-max-length'], [2, 'always', 72]);
});

test('dependabot commits a scope that commitlint accepts', () => {
  const dependabot = read('.github/dependabot.yml');
  const prefixes = [...dependabot.matchAll(/prefix: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(prefixes.length >= 2, 'expected a commit-message prefix per ecosystem');

  const types = commitlint.rules['type-enum'][2];
  const scopes = commitlint.rules['scope-enum'][2];
  for (const prefix of prefixes) {
    const match = prefix.match(/^(\w+)\(([\w-]+)\)$/);
    assert.ok(match, `dependabot prefix "${prefix}" is not type(scope)`);
    assert.ok(types.includes(match[1]), `dependabot type "${match[1]}" is not allowed`);
    assert.ok(scopes.includes(match[2]), `dependabot scope "${match[2]}" is not allowed`);
  }
});

test('release-please keeps package.json and manifest.json versions together', async () => {
  const config = JSON.parse(read('release-please-config.json'));
  const root_ = config.packages['.'];
  assert.equal(root_['bump-minor-pre-major'], true, 'must stay on 0.x until stable');
  // With no prior tag release-please falls back to its own default of 1.0.0,
  // which is how the first release PR proposed 1.0.0 instead of 0.1.0.
  assert.match(root_['initial-version'], /^0\./, 'the first release must be on 0.x');
  assert.deepEqual(root_['extra-files'], [
    { type: 'json', path: 'manifest.json', jsonpath: '$.version' },
  ]);

  // The release PR title has to satisfy the pr-title check as well, so its scope
  // must be one commitlint accepts.
  const pattern = config['pull-request-title-pattern'];
  const scopes = commitlint.rules['scope-enum'][2];
  const match = pattern.match(/^(\w+)\(([\w-]+)\):/);
  assert.ok(match, `release PR title pattern "${pattern}" is not type(scope):`);
  assert.ok(scopes.includes(match[2]), `release PR scope "${match[2]}" is not allowed`);

  const manifest = JSON.parse(read('.release-please-manifest.json'));
  assert.equal(manifest['.'], pkg.version, 'release-please manifest is out of step with package.json');
});

test('one manifest serves both browsers, from two background keys', () => {
  // Chrome takes service_worker and ignores scripts from Chrome 121; Firefox
  // takes scripts and starts its event page regardless of service_worker from
  // Firefox 121. Declaring both is what lets one zip go to both stores with no
  // build step. Dropping either key silently breaks one browser: Chrome loses
  // its background entirely, Firefox loses rate fetching.
  const manifest = JSON.parse(read('manifest.json'));
  const background = manifest.background;

  assert.ok(Array.isArray(background.scripts), 'Firefox needs background.scripts');
  assert.equal(
    typeof background.service_worker,
    'string',
    'Chrome needs background.service_worker, and it takes one file, not a list'
  );

  // The service worker is the last of the scripts, and loads the rest itself.
  assert.equal(background.service_worker, background.scripts[background.scripts.length - 1]);
  background.scripts.forEach((file) => {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
  });
});

test('the service-worker path loads its own dependencies', () => {
  // Chrome hands the worker one file. Anything background.scripts would have
  // loaded for Firefox has to be imported here, or Chrome throws on a
  // globalThis.WorthIt* that was never defined.
  const manifest = JSON.parse(read('manifest.json'));
  const source = read(manifest.background.service_worker);
  const others = manifest.background.scripts.filter(
    (file) => file !== manifest.background.service_worker
  );

  assert.ok(others.length, 'expected the event page to load more than the worker file');
  others.forEach((file) => {
    assert.ok(
      source.includes(`importScripts('/${file}')`),
      `${manifest.background.service_worker} must importScripts('/${file}')`
    );
  });
  assert.match(source, /typeof importScripts === 'function'/, 'guarded for the event page');
});

test('the background registers every listener at the top level', () => {
  // The MV3 requirement neither browser forgives: a listener added inside an
  // async callback is not registered when the context is rebuilt for an event,
  // so the event is missed. Indentation is the signal -- these must sit in the
  // IIFE body, two spaces in, not nested inside anything.
  const source = read('manifest.json');
  const background = read(JSON.parse(source).background.service_worker);
  const listeners = background.match(/^ {0,2}browser\.[\w.]+\.addListener\(/gm) || [];
  const nested = background.match(/^ {3,}browser\.[\w.]+\.addListener\(/gm) || [];

  assert.ok(listeners.length >= 4, `expected top-level listeners, found ${listeners.length}`);
  assert.deepEqual(nested, [], 'these listeners are nested and will miss events');
});

test('Chrome gets a minimum version it can actually run', () => {
  // 148 is the first Chrome to expose the extension APIs under `browser`, which
  // is the whole reason no shim or polyfill ships. Lowering this without adding
  // one would leave `browser` undefined in Chrome and break everything.
  const manifest = JSON.parse(read('manifest.json'));
  assert.ok(manifest.minimum_chrome_version, 'minimum_chrome_version must be set');
  assert.ok(
    Number(manifest.minimum_chrome_version) >= 148,
    'below Chrome 148 the `browser` namespace does not exist and a shim is required'
  );
});

test('the 128px icon is declared and shipped', () => {
  // It was excluded from the zip while it was only the AMO listing icon. Chrome
  // shows it in the browser, so it ships now -- and check-zip rejects an icon
  // the manifest does not reference, so the two have to agree.
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.icons['128'], 'icons/icon-128.png');
  assert.ok(fs.existsSync(path.join(root, 'icons/icon-128.png')));

  const checkZip = read('scripts/check-zip.mjs');
  assert.match(checkZip, /'icons\/icon-128\.png'/, 'check-zip must require it');
});

test('the packaging ignore list excludes everything that is not runtime code', async () => {
  const config = (await import('../web-ext-config.mjs')).default;
  const ignored = config.ignoreFiles;
  for (const entry of [
    'tests',
    'docs',
    'scripts',
    '.github',
    'node_modules',
    'web-ext-artifacts',
    'dist',
    'coverage',
    'safari',
    '.husky',
    'amo-metadata.json',
    'package.json',
    'package-lock.json',
    'web-ext-config.mjs',
    'eslint.config.js',
    'commitlint.config.js',
    '**/*.md',
  ]) {
    assert.ok(ignored.includes(entry), `ignoreFiles is missing ${entry}`);
  }
  // LICENSE must stay in the zip.
  assert.ok(!ignored.includes('LICENSE'), 'LICENSE must ship inside the extension');
});

test('every element the popup script reaches for exists in its HTML', () => {
  // The popup has no automated DOM test, so this pins the one contract that
  // breaks silently: a renamed or mistyped id. A miss here would show up as a
  // dead button rather than an error.
  const script = read('popup/popup.js');
  const markup = read('popup/popup.html');

  const ids = new Set(
    [...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]),
  );
  const wanted = new Set([
    ...[...script.matchAll(/\$\('([^']+)'\)/g)].map((match) => match[1]),
    ...[...script.matchAll(/getElementById\('([^']+)'\)/g)].map((match) => match[1]),
  ]);

  assert.ok(wanted.size > 10, `expected the popup to address many elements, saw ${wanted.size}`);
  for (const id of wanted) {
    assert.ok(ids.has(id), `popup.js addresses #${id}, which popup.html does not define`);
  }

  // Attribute selectors too, e.g. the income-mode radios.
  const names = new Set([...markup.matchAll(/\bname="([^"]+)"/g)].map((match) => match[1]));
  for (const [, name] of script.matchAll(/\[name="([^"]+)"\]/g)) {
    assert.ok(names.has(name), `popup.js selects [name="${name}"], which popup.html does not define`);
  }
});

test('the popup has a width token, and the height budget can read it', () => {
  // The stores clamp an action popup to 800x600 CSS px and scroll anything past
  // it, with no sizing API to ask for more. Height is therefore a budget, and
  // width is the only lever over it: how the strings wrap is what made the
  // height depend on the active language (#107). The budget itself is
  // scripts/measure-popup.mjs, which needs a real layout engine and so cannot
  // run in this suite -- jsdom reports every height as 0. What can be checked
  // here is that the two still speak the same language.
  const css = read('popup/popup.css');
  const declared = /--popup-width:\s*(\d+)px/.exec(css);
  assert.ok(declared, 'popup.css must declare --popup-width');
  assert.match(css, /width:\s*var\(--popup-width\)/, 'body must take its width from the token');
  assert.ok(Number(declared[1]) <= 800, 'the stores clamp a popup to 800px wide');
  assert.match(
    css,
    /max-width:\s*100%/,
    'body needs max-width so a vertical scrollbar cannot cost a horizontal one'
  );
  assert.match(
    read('scripts/measure-popup.mjs'),
    /--popup-width/,
    'measure-popup.mjs must read the shipped width out of the CSS'
  );
});

test('the popup builds nodes instead of assigning markup', () => {
  // innerHTML in an extension popup is what AMO review flags first, and the
  // history list renders user-entered text.
  const script = read('popup/popup.js');
  const assignments = script.match(/\.innerHTML\s*=/g) || [];
  assert.deepEqual(assignments, [], 'popup.js must not assign innerHTML');
  assert.match(script, /replaceChildren\(/, 'expected DOM construction');
});

test('the AMO listing is translated wherever the extension is', () => {
  // AMO spells Swedish 'sv-SE' and Spanish 'es-ES'; the extension spells them
  // 'sv' and 'es' in _locales/, in I18n.LANGUAGES and in the language setting.
  // The two are not interchangeable and amo-metadata.json is strict JSON with
  // nowhere to write that down, so the map lives in scripts/chrome-listing.js,
  // which needs it too, and is explained in docs/amo/README.md.
  const { AMO_LOCALE } = require('../scripts/chrome-listing.js');

  // Prose the reader sees, which has to exist in every language the UI offers.
  const TRANSLATED = ['summary', 'description'];
  // Deliberately one locale only: 'Worth It?' is the product name, untranslated
  // in _locales/sv/messages.json too, and the rest are URLs and an address.
  const SINGLE = ['name', 'homepage', 'support_email', 'support_url'];

  const metadata = JSON.parse(read('amo-metadata.json'));
  const locales = Object.keys(metadata.summary).sort();

  TRANSLATED.forEach((field) => {
    assert.deepEqual(Object.keys(metadata[field]).sort(), locales, `${field} locales`);
    locales.forEach((locale) => {
      assert.ok(metadata[field][locale], `${field} is empty in ${locale}`);
    });
  });

  SINGLE.forEach((field) => {
    assert.deepEqual(Object.keys(metadata[field]), ['en-US'], `${field} should not be translated`);
  });

  // AMO rejects a summary over 250 characters, and Swedish runs longer than
  // English, so this is worth asserting rather than eyeballing.
  locales.forEach((locale) => {
    assert.ok(
      metadata.summary[locale].length <= 250,
      `summary ${locale} is ${metadata.summary[locale].length} characters, over AMO's 250`
    );
  });

  // The point of the test: adding a third UI language fails here until the
  // listing is translated too, rather than shipping a store page in English.
  const i18n = require('../lib/i18n.js');
  i18n.LANGUAGES.forEach((language) => {
    const locale = AMO_LOCALE[language];
    assert.ok(locale, `no AMO locale is mapped for the UI language ${language}`);
    assert.ok(locales.includes(locale), `the listing has no ${locale} for UI language ${language}`);
  });
});

test('every locale of the listing makes the same privacy claims', () => {
  // The privacy section is more than half the description and states facts that
  // check-privacy and the manifest enforce. A translation that softened or
  // dropped one of them would be an inaccurate claim on a public store page.
  //
  // Each claim is matched per locale, and the patterns allow synonyms on purpose:
  // the point is to catch a claim going missing, not to freeze the wording. An
  // earlier version of this test pinned 'exakt en typ' and failed the moment a
  // Swedish speaker quite rightly made it 'endast en typ'.
  const CLAIMS = [
    {
      claim: 'browser sync is never used',
      'en-US': /never uses browser sync/i,
      'sv-SE': /aldrig webbläsarsynkronisering/i,
      fr: /n’utilise jamais la synchronisation du navigateur/i,
      de: /nie die Browser-Synchronisierung/i,
      'es-ES': /nunca usa la sincronización del navegador/i,
      'pt-BR': /nunca usa a sincronização do navegador/i,
      ja: /ブラウザーの同期を一切使用しない/,
      'zh-CN': /从不使用浏览器同步/,
      'zh-TW': /從不使用瀏覽器同步/,
    },
    {
      claim: 'there is only one kind of network request',
      'en-US': /(exactly|only|just) one kind of network request/i,
      'sv-SE': /(endast|exakt|bara) en typ av nätverksanrop/i,
      fr: /(qu’un seul|un seul|uniquement un) type de requête réseau/i,
      de: /(nur|genau) eine Art von Netzwerkanfrage/i,
      'es-ES': /(un solo|solo un|únicamente un) tipo de petición de red/i,
      'pt-BR': /(apenas|somente|só) um tipo de requisição de rede/i,
      ja: /ネットワーク通信は1種類だけ/,
      'zh-CN': /只发出一种网络请求/,
      'zh-TW': /只發出一種網路請求/,
    },
    {
      claim: 'that request carries nothing but the USD-based rate table',
      'en-US': /USD as the base/i,
      'sv-SE': /USD som bas/i,
      fr: /USD comme base/i,
      de: /USD als Basis/i,
      'es-ES': /USD como base/i,
      'pt-BR': /USD como base/i,
      ja: /USD を基準/,
      'zh-CN': /以 USD 为基准/,
      'zh-TW': /以 USD 為基準/,
    },
    {
      claim: 'no cookies',
      'en-US': /no cookies/i,
      'sv-SE': /inga kakor/i,
      fr: /aucun cookie/i,
      de: /keine Cookies/i,
      'es-ES': /ninguna cookie/i,
      'pt-BR': /nenhum cookie/i,
      ja: /Cookie もありません/i,
      'zh-CN': /没有 Cookie/i,
      'zh-TW': /沒有 Cookie/i,
    },
    {
      claim: 'no analytics or telemetry',
      'en-US': /no analytics, telemetry/i,
      'sv-SE': /ingen analys, telemetri/i,
      fr: /aucune mesure d’audience, télémétrie/i,
      de: /keine Analyse, Telemetrie/i,
      'es-ES': /no hay analítica, telemetría/i,
      'pt-BR': /não há análise, telemetria/i,
      ja: /アナリティクス、テレメトリー/,
      'zh-CN': /没有数据分析、遥测/,
      'zh-TW': /沒有數據分析、遙測/,
    },
    {
      claim: 'no third-party script, font or CDN',
      'en-US': /third-party/i,
      'sv-SE': /tredje part/i,
      fr: /CDN tiers/i,
      de: /Drittanbietern/i,
      'es-ES': /de terceros/i,
      'pt-BR': /de terceiros/i,
      ja: /サードパーティ/,
      'zh-CN': /第三方/,
      'zh-TW': /第三方/,
    },
    {
      claim: 'the tabs permission is deliberately not requested',
      'en-US': /"tabs" permission/i,
      'sv-SE': /behörigheten "tabs"/i,
      fr: /permission "tabs"/i,
      de: /Berechtigung "tabs"/i,
      'es-ES': /permiso "tabs"/i,
      'pt-BR': /permissão "tabs"/i,
      ja: /"tabs" 権限/,
      'zh-CN': /"tabs" 权限/,
      'zh-TW': /"tabs" 權限/,
    },
    {
      claim: 'MIT licensed',
      'en-US': /MIT/,
      'sv-SE': /MIT/,
      fr: /MIT/,
      de: /MIT/,
      'es-ES': /MIT/,
      'pt-BR': /MIT/,
      ja: /MIT/,
      'zh-CN': /MIT/,
      'zh-TW': /MIT/,
    },
  ];

  const metadata = JSON.parse(read('amo-metadata.json'));
  Object.keys(metadata.description).forEach((locale) => {
    CLAIMS.forEach((entry) => {
      const pattern = entry[locale];
      assert.ok(pattern, `no pattern for ${locale}: add one when adding a locale`);
      assert.match(
        metadata.description[locale],
        pattern,
        `the ${locale} description must still state: ${entry.claim}`
      );
    });
  });

  // And the claims have to be true of what actually ships.
  const manifest = JSON.parse(read('manifest.json'));
  assert.ok(!manifest.permissions.includes('tabs'), 'the listing says tabs is not requested');
  assert.deepEqual(manifest.browser_specific_settings.gecko.data_collection_permissions.required, [
    'none',
  ]);
});

test('the Chrome listing text exists in every language and never names Mozilla', () => {
  // Chrome's long description is pasted by hand from npm run chrome:listing,
  // which derives it from the AMO text. The AMO text names Mozilla, correctly,
  // and that sentence reached the Chrome listing once before (docs/chrome).
  const { AMO_LOCALE, VENDOR_NEUTRAL, chromeDescription } = require('../scripts/chrome-listing.js');
  const i18n = require('../lib/i18n.js');
  const metadata = JSON.parse(read('amo-metadata.json'));
  const repo = metadata.homepage['en-US'];
  assert.equal(repo, 'https://github.com/whogivadam/worthit');
  i18n.LANGUAGES.forEach((language) => {
    const locale = AMO_LOCALE[language];
    const text = chromeDescription(language, metadata);
    assert.doesNotMatch(text, /mozilla/i, `${language}: the Chrome text names Mozilla`);

    // Chrome has no homepage link beside the listing, so the repository URL
    // follows the MIT paragraph under OPEN SOURCE, once, on a line of its own.
    const paragraphs = text.split('\n\n');
    const at = paragraphs.indexOf(repo);
    assert.ok(at > 0, `${language}: the repository link is missing`);
    assert.match(paragraphs[at - 1], /\bMIT\b/, `${language}: the link follows the MIT paragraph`);
    assert.equal(text.split(repo).length, 2, `${language}: the link appears once`);

    // and nothing else changed: both edits undone give back the AMO text exactly
    const [from, to] = VENDOR_NEUTRAL[locale];
    const undone = text.replace(`\n\n${repo}`, '').replace(to, from);
    assert.equal(undone, metadata.description[locale], `${language}: only the vendor and the link`);
  });
});

test('the popup ships the required rate attribution, in every language', () => {
  // ExchangeRate-API's free tier requires the attribution link, so it is not
  // something a translation may quietly drop. The link lives in the markup; the
  // text it carries now comes from the string table, once per language.
  const markup = read('popup/popup.html');
  assert.match(markup, /href="https:\/\/www\.exchangerate-api\.com"/);
  assert.match(markup, /data-i18n="rates\.attribution"/);

  const i18n = require('../lib/i18n.js');
  i18n.LANGUAGES.forEach((language) => {
    const text = i18n.MESSAGES[language]['rates.attribution'];
    assert.ok(text, `${language} is missing rates.attribution`);
    assert.match(text, /ExchangeRate-API/, `${language} must name ExchangeRate-API`);
  });
});

test('the popup loads every library it uses, in dependency order', () => {
  const markup = read('popup/popup.html');
  const scripts = [...markup.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  assert.deepEqual(scripts, [
    '../lib/currencies.js',
    '../lib/parser.js',
    '../lib/calc.js',
    '../lib/i18n.js',
    '../lib/search.js',
    '../lib/rates.js',
    'popup.js',
  ]);
});

test('a failed AMO submission can be retried without a new version', () => {
  // The release job cannot retry itself: release-please runs first, sees the
  // release already exists, returns release_created false, and every later step
  // including the sign step is skipped. The dispatch path exists for that case.
  const workflow = read('.github/workflows/release-please.yml');

  assert.match(workflow, /^\s*workflow_dispatch:/m, 'expected a manual trigger');
  assert.match(workflow, /inputs:\s*\n\s*tag:/, 'the manual trigger takes a tag');

  // Each job must claim exactly one of the two triggers, or a dispatch would
  // run release-please again.
  assert.match(workflow, /release-please\n\s*if: github\.event_name == 'push'/);
  assert.match(workflow, /resubmit\n\s*if: github\.event_name == 'workflow_dispatch'/);

  // The retry has to verify the build the same way the release did.
  const resubmit = workflow.slice(workflow.indexOf('  resubmit:'));
  for (const step of ['npm test', 'npm run build', 'npm run check-zip', 'npm run check-privacy']) {
    assert.ok(resubmit.includes(step), `the retry path must run ${step}`);
  }
  assert.ok(resubmit.indexOf('npm run check-privacy') < resubmit.indexOf('npm run sign'),
    'the checks must run before signing');
});

test('a retry submits only to the stores it was asked for', () => {
  // What this closes: the retry path exists for a submission that failed after
  // the release existed, which means the other stores already accepted that
  // version. It used to submit to all three unconditionally and AMO first, so
  // `npm run sign` hit an already-signed version, failed, and the job stopped
  // before reaching the store that actually needed retrying. v0.7.1 had exactly
  // that shape: AMO fine, Edge failed, no usable retry.
  const workflow = read('.github/workflows/release-please.yml');
  const resubmit = workflow.slice(workflow.indexOf('  resubmit:'));

  for (const store of ['amo', 'chrome', 'edge']) {
    assert.match(
      workflow,
      new RegExp(`^      ${store}:\\n\\s+description:`, 'm'),
      `the dispatch must take an ${store} input`,
    );
  }
  // Nothing goes up unasked: each store defaults to off.
  assert.equal(
    (workflow.match(/^\s+default: false$/gm) || []).length,
    3,
    'every store input must default to false',
  );

  // Each submission is gated on its own input.
  for (const [store, script] of [['chrome', 'publish:chrome'], ['edge', 'publish:edge'], ['amo', 'sign']]) {
    const step = resubmit.slice(resubmit.indexOf(`npm run ${script}`) - 500, resubmit.indexOf(`npm run ${script}`));
    assert.match(step, new RegExp(`if: \\$\\{\\{ inputs\\.${store} \\}\\}`), `${script} must be gated on inputs.${store}`);
  }

  // A dispatch that ticks nothing says so instead of building for no reason.
  assert.match(resubmit, /!inputs\.amo && !inputs\.chrome && !inputs\.edge/);

  // AMO last: it is the only strict step, so it must not stand in front of the
  // two non-blocking ones.
  assert.ok(
    resubmit.indexOf('npm run sign') > resubmit.indexOf('npm run publish:chrome')
      && resubmit.indexOf('npm run sign') > resubmit.indexOf('npm run publish:edge'),
    'AMO must be submitted after Chrome and Edge in the retry path',
  );
  // And it stays strict, because it only runs when explicitly asked for.
  const amoStep = resubmit.slice(resubmit.indexOf('Submit to AMO for review'), resubmit.indexOf('npm run sign'));
  assert.ok(!/continue-on-error/.test(amoStep), 'a requested AMO failure must still go red');
});

test('a store that needs finishing by hand annotates the run', () => {
  // continue-on-error reports these steps' conclusion as success whatever
  // happens, so the step, the job and the whole run stay green -- v0.7.1 failed
  // to reach Edge and reported success. The run must not be failed (it runs
  // after the tag, the release and AMO, so failing it would report a release
  // that worked as one that did not), so an annotation is the signal: it shows
  // on the run page without opening the logs.
  const workflow = read('.github/workflows/release-please.yml');
  const summaries = workflow.split('      - name: Say that').slice(1);
  assert.equal(summaries.length, 4, 'both jobs must have a Chrome and an Edge summary');

  for (const step of summaries) {
    const name = step.split('\n')[0].trim();
    // Edge is expected to succeed, so its failure is an error; Chrome is
    // expected to fail routinely, so its failure is a warning.
    const level = /Edge/.test(name) ? 'error' : 'warning';
    assert.match(
      step,
      new RegExp(`::${level} title=`),
      `"Say that ${name}" must annotate the run with a ::${level}::`,
    );
    assert.ok(
      step.indexOf('::') < step.indexOf('GITHUB_STEP_SUMMARY'),
      `"Say that ${name}" must annotate as well as write the summary`,
    );
  }

  // And the release itself is never failed over a store.
  for (const store of ['publish:chrome', 'publish:edge']) {
    const before = workflow.slice(0, workflow.indexOf(`npm run ${store}`));
    const step = before.slice(before.lastIndexOf('      - name:'));
    assert.match(step, /continue-on-error: true/, `${store} must stay non-blocking`);
  }
});

test('the Edge summaries point at edge:zip, and the Chrome ones at chrome:zip', () => {
  // chrome:zip and edge:zip are different artifacts: Partner Center rejects the
  // Chrome zip over background.scripts. Both Edge summaries used to name
  // chrome:zip, which is how the v0.7.1 hand upload was rejected.
  const workflow = read('.github/workflows/release-please.yml');
  for (const block of workflow.split('### ').slice(1)) {
    const heading = block.split('\n')[0];
    const body = block.slice(0, block.indexOf('GITHUB_STEP_SUMMARY'));
    if (/Edge/.test(heading)) {
      assert.match(body, /npm run edge:zip/, `"${heading}" must name edge:zip`);
      assert.ok(
        !/npm run chrome:zip/.test(body),
        `"${heading}" must not send the reader to chrome:zip`,
      );
    }
    if (/Chrome Web Store/.test(heading)) {
      assert.match(body, /npm run chrome:zip/, `"${heading}" must name chrome:zip`);
    }
  }
});

test('AMO credentials come only from secrets, and only in the sign steps', () => {
  const workflow = read('.github/workflows/release-please.yml');
  const signSteps = workflow.split('npm run sign').length - 1;
  assert.equal(signSteps, 2, 'one sign step on the release path, one on the retry path');

  assert.equal(workflow.split('secrets.AMO_JWT_ISSUER').length - 1, 2);
  assert.equal(workflow.split('secrets.AMO_JWT_SECRET').length - 1, 2);
  // Nothing resembling a literal credential.
  assert.doesNotMatch(workflow, /user:\d+:\d+/, 'an issuer must never be written into the workflow');
});

test('no workflow interpolates a value straight into a shell script', () => {
  // A `${{ }}` written into a `run:` block is a script injection waiting to
  // happen -- the workflow_dispatch tag is attacker-controllable in the general
  // case. Values have to reach the shell through the environment. `ref:`,
  // `env:` and `if:` are not shell, so they are untouched by this.
  const workflows = fs
    .readdirSync(path.join(root, '.github/workflows'))
    .map((name) => ['.github/workflows/' + name, read('.github/workflows/' + name)]);

  let checked = 0;
  for (const [name, workflow] of workflows) {
    const lines = workflow.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const start_ = lines[i].match(/^(\s*)(?:-\s+)?run:(.*)$/);
      if (!start_) continue;
      checked += 1;

      // Only a block scalar continues onto the following lines; a one-line
      // `run: cmd` is just itself, and what follows is another YAML key.
      const isBlock = /^\s*[|>]/.test(start_[2]);
      const block = [lines[i]];
      if (isBlock) {
        const indent = lines[i].indexOf('run:');
        for (let j = i + 1; j < lines.length; j += 1) {
          if (lines[j].trim() === '') continue;
          if (lines[j].match(/^\s*/)[0].length <= indent) break;
          block.push(lines[j]);
        }
      }

      const injected = block.join('\n').match(/\$\{\{[^}]*\}\}/g);
      assert.equal(
        injected,
        null,
        `${name}:${i + 1} interpolates ${injected} into a shell script; pass it through env instead`,
      );
    }
  }
  assert.ok(checked > 5, `expected to inspect several run blocks, saw ${checked}`);

  // And the retry path passes its tag the right way.
  assert.match(
    read('.github/workflows/release-please.yml'),
    /env:\s*\n\s*TAG: \$\{\{ inputs\.tag \}\}/,
  );
});
