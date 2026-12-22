# Mac App Store (Safari)

How Worth It? reaches Safari, and the parts of it that are not automated.

Safari is the one store that does not take the zip. It takes a **macOS app** with the extension
inside it, and the scaffolding for that app is built by a tool that ships inside Xcode. So Safari
gets the same artifact the other three stores got — the zip attached to the tag's GitHub
release — wrapped in a container app that is **generated per build and never committed**:

```sh
npm run chrome:zip                                            # fetch the release zip
scripts/safari-project.sh web-ext-artifacts/worth_it_-0.7.1.zip build/safari-test
```

Nothing about the extension is Safari-specific. `manifest.json` is used **unchanged**: Safari reads
`background.scripts` and runs the background as a document rather than a service worker, which the
`typeof importScripts` guard at the top of `background/background.js` already covers — the same
guard Chrome's worker path needs. There is no second manifest and no build step beyond the wrapper.

The script prints the two things a caller needs on stdout, and its progress on stderr:

```
PROJECT=build/safari-test/Worth It/Worth It.xcodeproj
SCHEME=Worth It
```

## The identifiers are permanent

| Bundle | Identifier |
| --- | --- |
| Container app | `com.whogivadam.worthit` |
| Extension (appex) | `com.whogivadam.worthit.Extension` |

An app extension's identifier has to sit **under** its container app's, which is why the second is
the first plus `.Extension` and not something tidier. Both are bound to the App Store Connect
record: changing either means a new app record and a new first review, so they are fixed in
`scripts/safari-project.sh` and asserted on every run rather than passed in.

The Xcode app name is `Worth It`, with no question mark — it becomes the target name, the
scheme and the `.app` file name. The store name is set in App Store Connect, where the question
mark is fine.

## What the packager gets wrong

`--bundle-identifier` is documented as the app's, but **both** real identifiers are derived from it,
and neither comes out as the value given. Observed with Xcode 27.2
(`safari-web-extension-packager`, `--app-name "Worth It"`):

| `--bundle-identifier` | App target | Extension target |
| --- | --- | --- |
| `com.whogivadam.worthit` | `com.whogivadam.Worth-It` ❌ | `com.whogivadam.worthit.Extension` ✅ |
| `com.whogivadam.worthit.Extension` | `com.whogivadam.worthit.Worth-It` ❌ | `com.whogivadam.worthit.Extension.Extension` ❌ |

The extension gets `<given>.Extension`. The app gets the **parent** of the given identifier plus a
slug of `--app-name`, which is where the capitalised `Worth-It` comes from. So the flag is passed
the *app's* identifier — the first row — because that is the only value that makes the extension
come out right, and the app target is then corrected by `scripts/safari-bundle-id.mjs`. Both are
asserted against `xcodebuild -showBuildSettings -json` before anything is built, and the script
exits non-zero if either is wrong. A silently wrong identifier would be found by App Store
validation at the end of an upload instead.

## Xcode 27.2 writes a different project file

`Worth It.xcodeproj/project.xcproj`, which is **JSON** (with trailing commas, so not a file a JSON
parser will take), where every Xcode before it wrote `project.xcproj`'s predecessor
`project.pbxproj` in the old plist format.

Two consequences, both already handled:

- **Read resolved settings only through `xcodebuild -showBuildSettings -json`.** What is written in
  the project file is not necessarily what a target resolves to, and the file's format is no longer
  stable across Xcode versions. `plutil -extract 0.buildSettings.<KEY> raw -o - -` reads that JSON
  without a dependency.
- **Any in-place edit has to support both formats.** `scripts/lib/safari.mjs` replaces the one
  `PRODUCT_BUNDLE_IDENTIFIER` value as text, keyed on the wrong value rather than on the target,
  which serves both formats with one edit and reformats nothing else in a file Xcode owns. It is
  safe only because the two identifiers differ; the assertion is what makes it trustworthy.

Note also that `xcodebuild -showBuildSettings -json` **without** `-target` reports only the first
target, so each target is queried by name.

## Regenerating resets everything

The project is thrown away and rebuilt on every run, which resets the development team, the version,
the build number, the category and the `Info.plist` keys to the packager's defaults — `1.0`, build
`1`, no category. **Nothing that matters can live in the project.** It is all passed on the command
line instead, from one place:

```sh
$ scripts/safari-settings.sh 0.7.1
MARKETING_VERSION=0.7.1 CURRENT_PROJECT_VERSION=701 INFOPLIST_KEY_LSApplicationCategoryType=public.app-category.shopping INFOPLIST_KEY_ITSAppUsesNonExemptEncryption=NO
```

No value contains a space, which is what lets the caller use it unquoted. Keep it that way.

| Setting | Value | Why |
| --- | --- | --- |
| `MARKETING_VERSION` | the `manifest.json` version | One version number across all four stores. |
| `CURRENT_PROJECT_VERSION` | `major * 10000 + minor * 100 + patch` | See below. |
| `INFOPLIST_KEY_LSApplicationCategoryType` | `public.app-category.shopping` | Matches the category on AMO, Chrome and Edge. |
| `INFOPLIST_KEY_ITSAppUsesNonExemptEncryption` | `NO` | The extension uses HTTPS and nothing else, so the export-compliance questionnaire is answered in the build instead of per upload. It reads back from the built plist as `false`. |

`DEVELOPMENT_TEAM` is deliberately **not** in that list: an unsigned build does not need it, and a
signed one gets it from the archive step, where the certificate is.

The `INFOPLIST_KEY_*` overrides work because Xcode is **generating** the `Info.plist` and merges
them into it. `scripts/safari-project.sh` asserts `GENERATE_INFOPLIST_FILE = YES` on both targets
and fails if it is not, because the alternative is finding out in App Store validation. If a future
packager stops generating the plist, write the four values into the built one with PlistBuddy
instead — `/usr/libexec/PlistBuddy -c "Set :CFBundleVersion 701" "…/Info.plist"` — on both the
`.app` and the `.appex`.

### The build number

App Store Connect refuses a build whose number is not **greater than every build already uploaded
for the same version string**, and compares numerically. Packing the version into decimal fields
keeps the two in step with nothing to remember at release time:

```sh
$ npm run safari:build-number -- 0.7.1
701
$ npm run safari:build-number -- 1.2.3
10203
```

Two digits per field is a hard limit, not a convention: `0.100.0` would pack to `10000`, the same as
`1.0.0`, so the sequence would stop rising. `scripts/safari-build-number.mjs` refuses it rather than
wrapping, and `tests/safari.test.js` asserts the sequence rises across semver order.

## The app icon

The packager builds the macOS `AppIcon` asset set — the rounded plate with padding, which is
Apple's shape and not ours — from the **largest icon the manifest declares**. The committed manifest
declares nothing above 128px, because no browser would use a larger one and `scripts/check-zip.mjs`
refuses an icon the manifest does not reference.

So the 1024px icon lives **outside the extension**, at `safari/icon-1024.png`, written by
`node scripts/build-icons.mjs` alongside the three the extension ships. `safari/` is in
`web-ext-config.mjs`'s `ignoreFiles`, so the zip the other three stores get is unchanged, and
`scripts/safari-project.sh` copies the icon into `<out-dir>/ext/icons/` and declares it in **that
copy** of the manifest only.

Fed only the 128px icon, the packager still fills the `512x512@2x` slot — by upscaling it 8×.
With the 1024px source it has something to scale down instead:

```sh
$ sips -g pixelWidth -g pixelHeight \
    "build/safari-test/Worth It/Worth It/Assets.xcassets/AppIcon.appiconset/mac-icon-512@2x.png"
  pixelWidth: 1024
  pixelHeight: 1024
```

That file has an alpha channel, correctly — the plate's corners are transparent.
`safari/icon-1024.png` itself does not: the App Store rejects an app icon with one, so
`build-icons.mjs` writes it as opaque truecolour like the others, and `tests/safari.test.js`
asserts the colour type.

Both improve the same slot, so the difference is sharpness rather than presence: Apple's plate
compositor resamples either way, and the 1024px source buys a harder edge, not a transformation.
Feed it anyway — the 1024px asset is what the store shows.

## Xcode must not have the project open

The packager rewrites the project in place and Xcode holds its own idea of a project it has open, so
a regeneration under an open Xcode produces a build from what Xcode still has in memory. The script
deletes and recreates the output directory, and **warns** if Xcode is running:

```
safari-project: warning: Xcode is running. Close this project in Xcode before archiving
```

It is a warning rather than an error because an open Xcode is harmless for an unsigned command-line
build; it matters for the archive, which is done in Xcode.

## Packager warnings

Earlier Xcodes print a list of manifest keys they do not support — `browser_specific_settings`,
`minimum_chrome_version`, the `background.service_worker` half of the dual background key. **All of
them are expected and harmless**: they are the keys the other three browsers read, and Safari
ignoring them is the design working, exactly as with Chrome's and Firefox's warnings about each
other's background key (see [docs/chrome/README.md](../chrome/README.md)).

Xcode 27.2's packager printed none at all — five lines of stdout and an empty stderr — so their
absence is not a sign that something was skipped.

## Building it

The whole acceptance run, unsigned, from a release zip:

```sh
npm run chrome:zip
scripts/safari-project.sh web-ext-artifacts/worth_it_-0.7.1.zip build/safari-test

xcodebuild -project "build/safari-test/Worth It/Worth It.xcodeproj" \
  -scheme "Worth It" -configuration Release \
  -derivedDataPath build/safari-test/dd \
  CODE_SIGNING_ALLOWED=NO $(scripts/safari-settings.sh 0.7.1) build
```

Then read back what the two bundles actually carry, which is the only check that covers the
overrides, the merge into the generated plist and the identifier correction at once:

```sh
APP="build/safari-test/dd/Build/Products/Release/Worth It.app"
APPEX="$APP/Contents/PlugIns/Worth It Extension.appex"
for p in "$APP/Contents/Info.plist" "$APPEX/Contents/Info.plist"; do
  /usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' \
    -c 'Print :CFBundleShortVersionString' -c 'Print :CFBundleVersion' "$p"
done
/usr/libexec/PlistBuddy -c 'Print :LSApplicationCategoryType' \
  -c 'Print :ITSAppUsesNonExemptEncryption' "$APP/Contents/Info.plist"
```

For v0.7.1 that is `com.whogivadam.worthit` / `com.whogivadam.worthit.Extension`, `0.7.1` and `701`
on both, and `public.app-category.shopping` / `false` on the app.

To check it in Safari: build it, run the app once, then **Safari → Settings → Extensions** with
*Allow unsigned extensions* enabled in the Develop menu. The Safari popup has a layout bug of its
own, tracked in [#143](https://github.com/whogivadam/worthit/issues/143).

## Archiving and uploading by hand

CI does this for every release (see below), so this is the fallback. The first release had to be made
this way: an app has no App Store Connect record until a build has been uploaded against it.

Signing needs two certificates from the Apple Developer account — **Mac App Distribution** and
**Mac Installer Distribution** — and a provisioning profile for each of the two bundle identifiers.
In Xcode, automatic signing with the team selected creates them.

1. `scripts/safari-project.sh <release zip>` — the default output directory is `build/safari`.
2. Open `build/safari/Worth It/Worth It.xcodeproj`, select the team on **both** targets.
3. Set the version and build number on both targets to what `scripts/safari-settings.sh` prints —
   in Xcode they are fields, not overrides, and they must match on the app and the extension.
4. **Product → Archive**, with the scheme set to `Worth It` and the destination to *Any Mac*.
5. **Distribute App → App Store Connect → Upload**.

The command-line equivalent, which `scripts/safari-archive.sh` automates:

```sh
xcodebuild -project "build/safari/Worth It/Worth It.xcodeproj" -scheme "Worth It" \
  -configuration Release -destination 'generic/platform=macOS' \
  -archivePath build/safari/WorthIt.xcarchive \
  DEVELOPMENT_TEAM=<team> $(scripts/safari-settings.sh 0.7.1) archive
xcodebuild -exportArchive -archivePath build/safari/WorthIt.xcarchive \
  -exportOptionsPlist <plist> -exportPath build/safari/export
```

## Publishing from CI

Two jobs in `.github/workflows/release-please.yml`, run on every release and on *Run workflow* with
**safari** ticked:

| Job | Runner | Does |
| --- | --- | --- |
| `safari` | `xcode-27` | selects Xcode 27.2 or later, downloads the release zip, generates the project, signs, archives, uploads |
| `safari-submit` | Ubuntu | waits up to 45 minutes for Apple to process the build, then creates or reuses the version, fills in What's New, attaches the build and submits it for review |

Both are `continue-on-error`: a failure turns the job red, annotates the run and writes a summary, but
the release stays green. A retry skips the upload if the build is already in App Store Connect, which
refuses the same build number twice.

What's New comes from the changelog: features and fixes in a scope a user can notice, or "Bug fixes
and improvements." when there are none. It is English in every language of the listing.

An approved version goes live by itself (`AFTER_APPROVAL`).

### Secrets

| Secret | What it is |
| --- | --- |
| `APPLE_TEAM_ID` | the ten-character team ID |
| `ASC_KEY_ID` | ID of an App Store Connect **team** API key with the App Manager role |
| `ASC_ISSUER_ID` | the issuer ID shown above the list of keys |
| `ASC_KEY_P8_BASE64` | that key's `.p8` file, base64-encoded; Apple lets you download it once |
| `MAC_CERTS_P12_BASE64` | the Mac App Distribution **and** Mac Installer Distribution certificates with their private keys, in one `.p12`, base64-encoded |
| `MAC_CERTS_P12_PASSWORD` | the password it was exported with |
| `MAC_PROFILE_APP_BASE64` | the Mac App Store profile for `com.whogivadam.worthit`, base64-encoded |
| `MAC_PROFILE_EXT_BASE64` | the same for `com.whogivadam.worthit.Extension` |

The certificates and profiles expire yearly; `CONTRIBUTING.md` has the renewal steps.

### Submitting by hand

When a previous version is still in review the build is uploaded and nothing else is touched. Once
that review ends, either run the workflow again with only **safari** ticked, or at
<https://appstoreconnect.apple.com> add the macOS version, select the uploaded build, fill in What's
New, and choose **Add for Review** and then **Submit**.

### Why not a ready-made action

`rxliuli/safari-webext-publish-action@v2` was considered. By its author's description it covers the
same build and submit steps, but whether it works without WXT and for macOS alone was not verified,
and it would be handed the signing certificates and the API key. The scripts here have no
dependencies and reuse `safari-project.sh`, which already corrects what the packager gets wrong.

## App Store Connect

The app record is created once, at <https://appstoreconnect.apple.com>. macOS platform, bundle ID
`com.whogivadam.worthit`.

| Field | Answer |
| --- | --- |
| Primary category | **Shopping** — the same category as AMO, Chrome and Edge |
| Price | **Free** |
| Age rating | **4+** |
| App Privacy | **Data Not Collected** — no data types ticked at all |
| Privacy policy URL | <https://github.com/whogivadam/worthit/blob/main/PRIVACY.md> |
| Export compliance | answered in the build by `ITSAppUsesNonExemptEncryption`; no per-upload question |

**App Privacy is the claim a reviewer can check**, and it is the same claim `PRIVACY.md` makes and
the same one AMO and Chrome are given: everything lives in `browser.storage.local`, `storage.sync`
is never used, and the only network request is the rate table. Tick nothing.

The short description Safari shows comes from `_locales/*/messages.json` (`extensionDescription`),
in the zip, so it arrives with the build. **App Store validation rejects a build whose
`extensionDescription` is longer than 112 characters in any locale** — Chrome allows 132 — and
`tests/locales.test.js` enforces the lower limit on every locale
([#145](https://github.com/whogivadam/worthit/issues/145)).

### Review notes

Worth what the Chrome host-permission justification is worth: answer the question the reviewer is
actually going to ask. The extension does nothing visible until an income is entered, and a reviewer
who installs it and visits a shop sees no badges, which looks like a broken app. Say so:

> Worth It? converts prices into the hours of work they cost. It shows nothing until an income is
> entered, which is deliberate — there is no account and no sign-in anywhere in the app.
>
> To test it: open the app, click *Open Safari Settings* and enable the extension. Then open the
> extension's popup from the Safari toolbar, enter any monthly after-tax salary (for example 30000)
> and 40 hours per week, and visit any shop — prices get a badge reading how long they cost
> to earn.
>
> The content script matches all sites because prices appear on any shop in any country; it reads
> page text locally to find prices and sends nothing anywhere. The only network request is a public
> exchange-rate table (open.er-api.com, with api.frankfurter.app as a fallback), fetched on a
> 24-hour timer and carrying no cookies, no referrer and nothing about the user. No data is
> collected, as declared under App Privacy.

### Screenshots

macOS screenshots are **16:10**, with no alpha channel, in one of these sizes:

| Size | |
| --- | --- |
| 1280 × 800 | the smallest accepted |
| 1440 × 900 | |
| 2560 × 1600 | Retina 1280 × 800 |
| 2880 × 1800 | Retina 1440 × 900 |

Take them against the mock shops in `docs/amo/harness/` the way the AMO and Chrome sets are taken
(see `docs/amo/README.md`), and check each one before uploading:

```sh
sips -g pixelWidth -g pixelHeight -g hasAlpha <file>   # hasAlpha must be no
```

`screencapture -o` omits the window shadow, which is what keeps a window shot free of alpha.
