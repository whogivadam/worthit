# AMO listing assets

What goes in the addons.mozilla.org listing, and how to produce it again.

| File | What it is |
| --- | --- |
| `../../amo-metadata.json` | listing metadata passed to `web-ext sign --amo-metadata` |
| `../../icons/icon-48.png`, `icon-96.png` | shipped in the extension, referenced from `manifest.json` |
| `../../icons/icon-128.png` | the listing icon, and shipped in the zip since Chrome shows it in the browser too |
| `harness/*-shop.html` | mock shops for the screenshots, one per market |
| `01-*.png` … `05-*.png` | the five listing screenshots, 1280 × 800 |

Icons are generated, not hand-drawn: `node scripts/build-icons.mjs` rewrites all three byte for byte.

## The mock shops

`harness/` holds two fake storefronts. They are **fixtures, not a preview** — the real extension runs
against them, exactly as it would on a real shop. They exist so the screenshots are reproducible and
so the overlay has something honest to be photographed on.

Between them they cover every case the spec names:

- **`se-shop.html`** — `18 999 kr`, a struck-through `2 499 kr` beside `1 299 kr`, a price split
  across two elements (`<span>1 299</span><span>kr</span>`), `499:-`, `2 499:99`, the range
  `399-599 kr`, plus things that must **not** be badged: the date `2026-01-15`, the phone number
  `+46 70 123 45 67`, the order number `123-45-67`, `RTX 4090`, and `Spara 48%`.
- **`us-shop.html`** — `$89.99`, `US$199.95`, `$1,249.00`, the range `$19 - $34`, a date, a US phone
  number, `20%` and an `RTX 4090` model name.

Served from `localhost` there is no country TLD, so the Swedish page resolves `kr` to SEK through its
`<html lang="sv">` and `og:locale` — that is the page-locale step of the ambiguity ladder doing the
work, which is worth knowing if a screenshot ever looks wrong.

Expected result with the settings below: **9 badges on each page.** If a page produces a different
number, something has regressed; `tests/overlay.test.js` covers the same cases.

The AMO screenshots use those two. AMO shows one set of screenshots for every language, whereas Chrome
takes a set per language, so there is one more shop for each market the UI is translated for. Each
writes prices the way that market does, and its footer carries that market's date, phone and order
number formats, none of which may be badged:

| Page | Market | Prices written as |
| --- | --- | --- |
| `de-shop.html` | Germany, EUR | `1.899,00 €`, `UVP 249,99 €`, `9,99 € – 24,99 €` |
| `fr-shop.html` | France, EUR | `1 899,00 €` (narrow no-break space), `de 9,99 € à 24,99 €` |
| `es-shop.html` | Spain, EUR | `1.899,00 €`, `9,99 € - 24,99 €` |
| `br-shop.html` | Brazil, BRL | `R$ 12.999,00`, `R$` and `499,90` in two elements |
| `jp-shop.html` | Japan, JPY | `¥298,000`, `8,980円`, `5,000円以上`, `¥980〜¥2,480` |
| `cn-shop.html` | China, CNY | `¥12,999.00`, `￥89`, `299元`, `满99元包邮` |
| `tw-shop.html` | Taiwan, TWD | `NT$59,990`, `1,290元`, `滿990元免運` |

Every page also has 9 badges, and `tests/harness.test.js` holds each of them to that count and to
the currency each badge was read in. The Chrome screenshots for a language are taken on its own
market's shop, with that market's currency as the home currency; the US shop is the second,
converted page.

## Capturing the screenshots

### 1. Set up

```sh
npm install
npm run build          # optional; the temporary add-on loads from source
python3 -m http.server 8000
```

Load the extension: open `about:debugging#/runtime/this-firefox` in Firefox, choose **Load Temporary
Add-on**, and pick `manifest.json` in the repository root. Firefox may ask you to grant site access
before badges appear.

### 2. Use these settings, so the figures match the listing text

- income: **monthly, 25000**
- fixed monthly expenses: **empty**
- hours per week: **40**
- home currency: **SEK**
- badges: **on**

Use a round, obviously illustrative figure rather than your own income. The badges let anyone work
the hourly rate back out of any price on the page, so a real salary in these screenshots is a real
salary on a public listing page.

25000 over a 40-hour week is an hourly rate of 144.23, so `1 299 kr` is `9 h 0 min` and its badge
reads `1.1d`. Press **REFRESH** once in the popup and wait for the rate line to show the current
date, so the USD shop converts with live rates rather than the bundled snapshot.

### 3. Set the window to exactly 1280 × 800

Open devtools (F12), turn on **Responsive Design Mode** (⌘⌥M on macOS, Ctrl+Shift+M elsewhere), set
the size to **1280 × 800** and the DPR to **1**. Use the camera button in the Responsive Design Mode
toolbar to save; it writes a PNG at exactly that size.

### 4. The five shots

| File | Page | What must be visible |
| --- | --- | --- |
| `01-popup-result.png` | popup, over `se-shop.html` | a price entered, the large `3 h 46 min`, "of your life", the framing line (`Half your workday`), the eight-block workday bar part-filled, COPY, and history rows with the running total |
| `02-settings.png` | popup, SETTINGS | income mode, the monthly field filled in, the empty fixed-expenses field with its hint, hours per week, home currency, and the badges toggle |
| `03-overlay-se.png` | `harness/se-shop.html` | the product grid with red badges on `18 999 kr`, `1 299 kr`, the split price, `499:-` and `2 499:99` — and visibly none on `RTX 4090` or the date in the footer |
| `04-overlay-us.png` | `harness/us-shop.html` | the row list with badges on `$89.99`, `US$199.95`, `$1,249.00` and both ends of `$19 - $34`, showing USD converted into SEK |
| `05-rate-status.png` | popup, footer | `Rates updated <date> · ExchangeRate-API`, the "Rates by ExchangeRate-API" attribution link and the REFRESH button |

For `05`, hover a badge on one of the shop pages first if you would rather show the tooltip — original
price, converted price, hours, the rate used and the rate date — but the rate line in the popup footer
is the one the listing needs.

Save all five into this directory, 1280 x 800 each. Responsive Design Mode on a HiDPI screen writes
them at 2560 x 1602 even with DPR 1; scale and crop with
`sips -Z 1280 shot.png && sips -c 800 1280 shot.png`. Nothing here ships in the extension: `docs/` is excluded by
`web-ext-config.mjs`, and `npm run check-zip` fails if that ever stops being true.

## Putting them on the listing

`web-ext sign --amo-metadata` carries the text fields in `amo-metadata.json` and nothing else. The
images are not part of that API, so the screenshots and the listing icon have to be uploaded by hand,
once, at
[addons.mozilla.org/developers/addon/worth-it/edit](https://addons.mozilla.org/en-US/developers/addon/worth-it/edit):

- **Listing icon** — `../../icons/icon-128.png`. Without it the listing shows Mozilla's grey
  placeholder, even though `manifest.json` references all three icons and all three ship in the zip.
- **Screenshots** — `01-*.png` … `05-*.png`, in that order; the order on the page is the order they
  are shown in.
- **Privacy policy** — optional. The description already carries the privacy section and the manifest
  declares no data collection, so the field being empty is not a review problem.

None of this is version-specific: it survives every later release, and a new version does not reset
or re-require it.

## Languages

`amo-metadata.json` carries `summary` and `description` once per locale, and
`web-ext sign --amo-metadata` sends the whole file on every submission, so a
translation reaches the store with the next release and needs no visit to the
Developer Hub.

**AMO, the extension and `_locales/` spell some languages differently**, and
none of them is a typo:

| Language | UI code (`I18n.LANGUAGES`, stored setting) | `_locales/` | AMO listing locale |
| --- | --- | --- | --- |
| English | `en` | `en` | `en-US` |
| Swedish | `sv` | `sv` | `sv-SE` |
| French | `fr` | `fr` | `fr` |
| German | `de` | `de` | `de` |
| Spanish | `es` | `es` | `es-ES` |
| Portuguese (Brazil) | `pt-BR` | `pt_BR` | `pt-BR` |
| Japanese | `ja` | `ja` | `ja` |
| Chinese, Simplified | `zh-CN` | `zh_CN` | `zh-CN` |
| Chinese, Traditional | `zh-TW` | `zh_TW` | `zh-TW` |

AMO will not accept `sv` or `es` as a listing locale, browsers want an underscore
in `_locales/`, and the UI code has to be a BCP 47 tag because it goes into
`<html lang>` and `Intl.DisplayNames`. Do not "correct" any column into line with
another. `amo-metadata.json` is strict JSON with nowhere to write that down, so
the map lives in `scripts/chrome-listing.js` and the tests read it from there.

The French, German, Spanish, Portuguese, Japanese and Chinese listings are machine
translations, like the UI strings they describe, pending review by native
speakers. Where a listing quotes a badge, it writes the number the way that
language's badge does: `2.5d` in English, `2,5d` in Swedish.

Only prose is translated. `name` stays `en-US` only, because *Worth It?* is the
product name and is left untranslated in `_locales/sv/messages.json` too, and
`homepage`, `support_url` and `support_email` are URLs and an address.

Two things the tests enforce, both easy to get wrong by hand:

- **AMO caps `summary` at 250 characters.** Swedish and the Romance languages run
  longer than English -- 206 and 237 (Spanish) against 186 for the same sentence --
  so the margin is smaller than it looks.
- **Every UI language must have a listing locale.** Adding a language fails
  `npm test` until the listing is translated too, rather than quietly leaving a
  store page in English.

The privacy section is over half the description and states facts that
`npm run check-privacy` and the manifest enforce. A translation that softened or
dropped one of them would be an inaccurate claim on a public page, so each claim
is pinned to a phrase that has to survive translation.

## Checking the listing afterwards

Two things about how AMO behaves, both established by watching `v0.3.1` go out on
2026-10-26, and both easy to misread.

**Metadata applies the moment it is submitted, not when the version is approved.**
The Swedish listing was live while `0.3.1` was still sitting in the review queue
and `0.3.0` was still the public version. Only the extension code waits for a
reviewer; `name`, `summary` and `description` do not. So a mistake in the listing
text is public immediately and cannot be caught by a reviewer on its way through.

**AMO merges localised fields; it does not replace them.** Submitting a
`summary` carrying `en-US` and `sv-SE` left both in place, and submitting one
locale does not blank the others. That was worth confirming, because the opposite
would have meant a partial `amo-metadata.json` silently wiping the English.

**Query without `?lang=`**, or the answer will mislead you:

```sh
curl -s "https://addons.mozilla.org/api/v5/addons/addon/worth-it/" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['summary'])"
```

With `?lang=sv-SE` the API returns *only* that locale and reports every other as
`null`, which reads exactly like the English having been destroyed. It has not
been; the request simply asked for one language. Without the parameter, every
locale that is really set comes back.
