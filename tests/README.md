# Tests

Plain Node tests — `node:test` plus `node:assert/strict`, no browser and no test framework
dependency. Run them with `npm test`; they must pass before a build.

The modules under `lib/` are classic browser scripts with a CommonJS export tail, so each suite
simply `require()`s the same file the extension ships.

| Suite | Covers |
| --- | --- |
| `tooling.test.js` | the repository's own contract: that commitlint, the PR-title workflow and `CONTRIBUTING.md` agree on the commit types and scopes, that the npm scripts the workflows call exist, and that the packaging ignore list keeps non-runtime files out of the zip |
| `parser.test.js` | `(price string, page context)` to `(amount, currency)`: separators, prefix and suffix symbols, ISO codes, currency words and native scripts, regional quirks, zero-decimal currencies, the ambiguity resolution order, and the reject cases |
| `calc.test.js` | hourly and monthly income conversion, rounding, and the framing-line thresholds |
| `rates.test.js` | USD cross-conversion, cache-age logic, and the provider fallback order with a mocked `fetch` |
| `safari.test.js` | the Safari packaging that needs no Xcode: the build number, the bundle identifier correction and the app icon |
| `asc-submit.test.js` | submitting a Safari build to App Review against a fake App Store Connect: the token, What's New, new and reused versions, retries, and stopping while a review is under way |
| `harness.test.js` | every mock shop in `docs/amo/harness/`, one per market, badged by the real content script: each page's badge count, the currency every badge was read in, and nothing badged in the footers' dates, phone numbers and order numbers |
| `overlay.test.js` | the content script against a real DOM through jsdom: badge insertion and placement, the double-badge guard, prices split across elements, the skip list, the amount filter, unknown currencies, tooltips, and instant response to settings, per-site and rate changes |
