# Contributing

Thanks for looking. This repository runs a strict, small workflow: every change is tracked by an
issue, lands through a pull request, and is squash-merged into `main`.

## Ground rules

1. **Every task gets an issue before any code is written.** Use one of the issue forms; blank
   issues are disabled.
2. **One issue per pull request.**
3. `main` is protected: no direct pushes, a pull request is required, CI must pass, and history is
   linear. The single bootstrap commit was the only direct push to `main` and will stay that way.
4. No new network calls beyond the exchange-rate fetch, and no new stored user data. See
   [PRIVACY.md](PRIVACY.md) — `scripts/check-privacy.mjs` enforces this in CI.

## Development

```sh
npm install          # also installs the husky hooks
npm test             # Node's built-in test runner, no browser needed
npm run lint         # eslint
npx web-ext lint     # extension-specific linting
npm run build        # produces web-ext-artifacts/*.zip
npm run check-zip    # asserts the zip holds only runtime files
npm run measure-popup # popup height per language, in headless Chrome
```

`measure-popup` is the popup's height budget. Chrome, Edge and Firefox clamp an action popup to
800 x 600 CSS px and scroll anything past it (Safari's maximum is undocumented and unmeasured, so the
same figure is assumed), so a view that fits in one language and overflows in another is a bug
([#107](https://github.com/whogivadam/worthit/issues/107)) — the script renders the real markup with
the real string table in every language, at the shipped width and 15px narrower for a classic
scrollbar, and fails if a budgeted view passes 592px, if a view's height varies by more than one line
between languages, or if the footer's rate line wraps. The 600px cap is the browsers'; the 8px margin
under it is ours, because heights shift with each machine's fonts. It needs a real layout engine, so
it drives Chrome (`CHROME_PATH=` to point it elsewhere) and is not part of `npm test`, which stays
browser-free. Run it after any change to `popup/popup.css`,
`popup/popup.html` or a translated string that the popup renders.
`npm run measure-popup -- --page out.html` writes the harness page itself: open it with
`?view=settings&lang=de&width=440` to photograph one view for a pull request.

Load the extension while developing:

- *Firefox*: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and
  pick `manifest.json` in the repository root.
- *Chrome*: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and
  pick the repository root.

One `manifest.json` serves both browsers; see [docs/chrome/README.md](docs/chrome/README.md) for how
and for the warning each browser shows about the other's background key.

There is no bundler, minifier or transpiler, and there must not be one: the extension ships its
source exactly as written, which is also why AMO needs no separate source-code submission. Files in
`lib/` are therefore classic scripts with a CommonJS export tail, so the same file runs in the
browser and is `require()`d by the test suite.

## Commits

Conventional Commits v1.0.0, enforced by commitlint through the `commit-msg` hook.

```
type(scope): imperative summary
```

- the header is at most 72 characters
- the scope is required
- a breaking change uses `type(scope)!:` and adds a `BREAKING CHANGE:` footer
- every commit references its issue in the footer: `Refs #12` or `Closes #12`

**Types** — `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`,
`revert`. Nothing else.

**Scopes** — `popup`, `overlay`, `parser`, `rates`, `background`, `calc`, `manifest`, `tests`,
`ci`, `deps`, `release`, `safari`, `repo`. Nothing else. `safari` means the Safari/macOS App Store
package — the generated Xcode project and the scripts around it, which no other store needs. `repo`
means repository meta: README, CONTRIBUTING, SECURITY, PRIVACY, LICENSE, templates,
editor/lint/commit configs.

Example:

```
feat(rates): add Frankfurter fallback

Falls back to the ECB feed when the primary provider fails, merging it over
the cached set so currencies it does not carry are kept.

Closes #12
```

## Issues

- the title uses the commit convention too: `feat(rates): add Frankfurter fallback`
- labels: `type:*` mirroring the commit types, `scope:*` mirroring the scopes, and
  `priority:p1`/`p2`/`p3`
- every issue carries acceptance criteria

## Branches and pull requests

- branch name: `type/issue-number-short-slug`, e.g. `feat/12-rate-fallback`
- the pull request title follows the commit convention and is linted in CI, because **the PR title
  becomes the commit on `main`** — squash merge is the only merge method enabled
- fill in the PR template: linked issue, what changed, how tested, and screenshots for any popup or
  overlay change

## Hooks

- `commit-msg` runs commitlint
- `pre-commit` runs eslint on staged files and the full test suite

Please do not bypass them with `--no-verify`.

## Releases

Releases are automated with release-please and driven by commit types: `fix` bumps the patch,
`feat` bumps the minor, a breaking change bumps the major. The project stays on `0.x` until it is
stable.

release-please keeps a release pull request open, writes `CHANGELOG.md` (never edit it by hand) and
bumps the version in both `package.json` and `manifest.json`. Merging that pull request tags the
release, attaches the unsigned zip to the GitHub Release and submits the same zip to AMO, the
Chrome Web Store and Microsoft Edge Add-ons for review. Store credentials live only in GitHub
Actions secrets — `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` for AMO, the five `CHROME_*` secrets listed
in [docs/chrome/README.md](docs/chrome/README.md) for Chrome, the three `EDGE_*` secrets listed in
[docs/edge/README.md](docs/edge/README.md) for Edge, the eight Apple secrets listed in
[docs/safari/README.md](docs/safari/README.md) for Safari — and must never appear in the repository.

The release pull request is created with `GITHUB_TOKEN`, which cannot trigger workflows, so no
checks ever report on it and branch protection shows it as blocked. Merge it with
`gh pr merge <n> --squash --admin`. The build is still verified: the release job runs the tests,
the build and both guards before it signs.

**If the AMO submission fails** -- bad credentials, an AMO outage -- the release itself is already
published, and re-running the job will not help: release-please runs first, sees the release, and
every later step is skipped. Use the **Release** workflow's *Run workflow* button instead and give
it the existing tag. That path re-runs the tests, the build and both guards against that tag, checks
the tag matches the version it carries, and submits to every store again.

**Chrome is published by hand.** Its refresh token lasts only 7 days, so the workflow's Chrome
submission is expected to fail; it runs after AMO with `continue-on-error`, leaving a published release
and one step to finish by hand. Run `npm run chrome:zip`, which puts the release's own zip in
`web-ext-artifacts/`, and upload that at the developer console. The other cause of a red Chrome
step is a previous version still in review. See [docs/chrome/README.md](docs/chrome/README.md).

**Edge is published from CI.** `npm run publish:edge` uploads the zip and submits it, last of all and
with `continue-on-error`. Its API key expires on the date shown in Partner Center; a red Edge step is
usually that or a previous version still in review. See [docs/edge/README.md](docs/edge/README.md).

**Safari is published from CI**, in two jobs of its own: `safari` wraps the release zip in a signed
macOS app and uploads it, `safari-submit` sends it to App Review. Neither can fail the release. If a
previous version is still in review, the build is uploaded and the summary says to submit it by hand.

**The Apple certificates and provisioning profiles expire after a year**, and the `safari` job fails
once they have. To renew:

1. At <https://developer.apple.com/account/resources>, create new **Mac App Distribution** and **Mac
   Installer Distribution** certificates, and install both in Keychain Access.
2. Export both, with their private keys, as one password-protected `.p12`.
3. Regenerate the two Mac App Store provisioning profiles — `com.whogivadam.worthit` and
   `com.whogivadam.worthit.Extension` — against the new app certificate, and download them.
4. Update the four secrets (`gh secret set` without a value prompts for the password):

   ```sh
   base64 -i certs.p12 | gh secret set MAC_CERTS_P12_BASE64
   gh secret set MAC_CERTS_P12_PASSWORD
   base64 -i app.provisionprofile | gh secret set MAC_PROFILE_APP_BASE64
   base64 -i ext.provisionprofile | gh secret set MAC_PROFILE_EXT_BASE64
   ```

5. Delete the exported files, and retry the release with *Run workflow* and only **safari** ticked.
