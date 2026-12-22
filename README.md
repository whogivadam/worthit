# Worth It?

A browser extension for Firefox, Chrome, Edge and Safari that turns any price into the time it costs
you: the hours of work needed to pay for it, based on your own after-tax income.

Prices on a page get a small red badge — `3h45m`, `2.5d` once it passes a working day, or `1y23d`
once it passes a work year (`hours_per_week * 52` hours) — and the popup lets you check any amount
by hand, in your currency or another one.

```
1 299 kr  [3h12m]        €89,90  [1h47m]        $1,599  [2.1d]
```

## Why

A price is just a number until you see what it costs you. An amount of money is easy to shrug off; hours of your working life are not.

## Install

- **Firefox** — install from addons.mozilla.org:
  <https://addons.mozilla.org/firefox/addon/worth-it/>

- **Chrome** — install from the Chrome Web Store:
  <https://chromewebstore.google.com/detail/worth-it/ihfcggecmcnhkblcnjcgpecobbfpbngm>

- **Edge** — install from Microsoft Edge Add-ons:
  <https://microsoftedge.microsoft.com/addons/detail/worth-it/mmjliacccebkkafagabhdjopffiocoma>

- **Safari** — install from the Mac App Store:
  <https://apps.apple.com/app/worth-it-prices-in-hours/id6838958669>
  It installs as a small macOS app that holds the extension. Open the app once, then turn on
  **Worth It?** in Safari → **Settings** → **Extensions**.

- **Development** — load it from source, no build step needed:
  - *Firefox*: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and
    pick `manifest.json` in the repository root. It is removed when Firefox restarts, and Firefox may
    ask you to grant site access before the price badges appear.
  - *Chrome*: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and
    pick the repository root. The background runs as a service worker and is reported *inactive*
    whenever it is idle, which is normal.
  - *Edge*: open `edge://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick
    the repository root. It runs the same service worker as Chrome.

Requires Firefox 140 or newer, Firefox for Android 142 or newer, Chrome 148 or newer, Edge 148 or
newer, or Safari on macOS 27.2 or newer. One build serves every browser: `manifest.json` declares a
background event page for Firefox and Safari and a service worker for Chrome and Edge, so there is
no second manifest. How each store is published: [docs/chrome/README.md](docs/chrome/README.md) for
Chrome, [docs/edge/README.md](docs/edge/README.md) for Edge,
[docs/safari/README.md](docs/safari/README.md) for Safari.

## Using it

On first run the popup asks for your income once, and never asks again:

- a monthly after-tax salary, or an hourly after-tax rate
- hours worked per week (40 by default)
- fixed monthly expenses — optional: rent, loans and bills, as one number in your home currency
- your home currency, pre-filled from your browser locale
- the interface language, pre-filled from your browser language: English, Swedish, French, German,
  Spanish, Brazilian Portuguese, Japanese, or Chinese (Simplified or Traditional)

The hourly rate is `monthly / (hours_per_week * 52 / 12)`. Fixed monthly expenses, when you enter
them, come off the month before that division, so a price is weighed against what is actually left
to spend rather than against the whole salary: `(monthly - expenses) / (hours_per_week * 52 / 12)`.
An hourly rate is taken up to a month the same way, so both income modes agree. Left empty, nothing
changes.

Changing the language takes effect at once, in the popup and in the badges already on the page, and
is saved as you pick it rather than on **SAVE**. Numbers follow the language's decimal separator:
`2.5d` in English, `2,5d` in Swedish, French, German, Spanish and Portuguese. The French, German,
Spanish, Portuguese, Japanese and Chinese translations are machine translations for now;
corrections from native speakers are welcome.

Prices in other currencies are converted for you, with nothing to switch. Worth It? works out each
price's currency from its symbol or code, the page's own price metadata, its language and its
domain, converts it to your home currency at the latest exchange rate, and shows the hours for that.
Hover a badge to see the converted amount and the rate source and date. A price in a currency with
no available rate gets a `?` badge rather than a guess.

From the popup you can also turn the page overlay off, disable the extension on the site you are
looking at, or force a particular currency on that site when its prices are ambiguous.

## Development

```sh
npm install           # also installs the git hooks
npm test              # Node's built-in test runner, no browser needed
npm run lint          # eslint
npx web-ext lint      # extension-specific linting
npm run build         # writes web-ext-artifacts/*.zip
npm run check-zip     # asserts the zip holds only runtime files
npm run check-privacy # asserts no new network calls or remote code
```

`npm test` must pass before a build. There is no bundler, minifier or transpiler — the extension
ships its source exactly as written.

## Privacy

No data is collected, and nothing you enter or look at leaves your browser. Your income, your fixed
monthly expenses if you enter them, your settings
and check history live only in `browser.storage.local` on your own machine; `storage.sync` is never
used. The one outbound request the extension makes is for public exchange rates, with a fixed query
that is identical for every user and contains no information about you.

Full detail in [PRIVACY.md](PRIVACY.md).

## Exchange rates

Rates by [ExchangeRate-API](https://www.exchangerate-api.com), with the European Central Bank feed
from [Frankfurter](https://frankfurter.dev) as a fallback and a bundled offline snapshot as a last
resort. The popup always shows which source and date are in use, and warns when the data is more
than seven days old.

## Contributing

Issues and pull requests are welcome — please read [CONTRIBUTING.md](CONTRIBUTING.md) first, since
commits, branches, issues and pull requests all follow a fixed convention here.

Security reports: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Magnus Jeppsson
