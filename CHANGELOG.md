# Changelog

## [0.8.0](https://github.com/whogivadam/worthit/compare/v0.7.1...v0.8.0) (2026-12-22)


### Features

* **safari:** generate the Safari Xcode project from a release zip ([#164](https://github.com/whogivadam/worthit/issues/164)) ([3abd394](https://github.com/whogivadam/worthit/commit/3abd39400616e290e971477b9682d5d581bdd8a6))


### Documentation

* **release:** say that Edge needs background.scripts stripped ([#154](https://github.com/whogivadam/worthit/issues/154)) ([968b0af](https://github.com/whogivadam/worthit/commit/968b0af871ba1f9a6b8b7045a2c9a14f1455d2a7))
* **repo:** add the Mac App Store (Safari) listing to the README ([#174](https://github.com/whogivadam/worthit/issues/174)) ([de54582](https://github.com/whogivadam/worthit/commit/de545821c0241590c821ec3af32ef29bf61039ad))
* **repo:** refine the README's Why line ([#176](https://github.com/whogivadam/worthit/issues/176)) ([7bd496b](https://github.com/whogivadam/worthit/commit/7bd496b6543a0b486d7a4b03a7c6484e95055fde))

## [0.7.1](https://github.com/whogivadam/worthit/compare/v0.7.0...v0.7.1) (2026-11-25)


### Bug Fixes

* **manifest:** keep extensionDescription within Safari's 112-char limit ([#147](https://github.com/whogivadam/worthit/issues/147)) ([619c1bd](https://github.com/whogivadam/worthit/commit/619c1bdc7f5c2b07ba3329a3698f766c9e4a2367)), closes [#145](https://github.com/whogivadam/worthit/issues/145)
* **overlay:** badge both ends of a range split across elements ([#135](https://github.com/whogivadam/worthit/issues/135)) ([705ab25](https://github.com/whogivadam/worthit/commit/705ab257fb3f11effacb4186b8f84dca09b22d36))
* **overlay:** refuse a price that cuts a neighbour's digits ([#134](https://github.com/whogivadam/worthit/issues/134)) ([3aeab80](https://github.com/whogivadam/worthit/commit/3aeab803b3b9ad0d876b4cfb8b39e73a6ade1641))


### Documentation

* **release:** record that Chrome is published by hand ([#131](https://github.com/whogivadam/worthit/issues/131)) ([cf9610a](https://github.com/whogivadam/worthit/commit/cf9610a4ff21a73639d0283e83cffe5f8c84a4e2))
* **repo:** add the Microsoft Edge Add-ons listing to the README ([#141](https://github.com/whogivadam/worthit/issues/141)) ([e96045e](https://github.com/whogivadam/worthit/commit/e96045eafdb524f053cdf6dd7f747f45c2e8e1a1))

## [0.7.0](https://github.com/whogivadam/worthit/compare/v0.6.1...v0.7.0) (2026-11-19)


### Features

* **calc:** show time past one work year as years + days (1y23d) ([#120](https://github.com/whogivadam/worthit/issues/120)) ([d5fc696](https://github.com/whogivadam/worthit/commit/d5fc696c27508b5d890e71680b5e9808490c19e5))


### Bug Fixes

* **overlay:** read a price split across hidden and visible spans ([#126](https://github.com/whogivadam/worthit/issues/126)) ([38a5674](https://github.com/whogivadam/worthit/commit/38a5674cee2bb49ab93ce434a5c5ff20211cbac4))
* **overlay:** stop a bare number borrowing a neighbour's currency ([#130](https://github.com/whogivadam/worthit/issues/130)) ([1b47daf](https://github.com/whogivadam/worthit/commit/1b47daf10f9194a02743c9e2712aa56b62cda481))
* **parser:** stop misreading prices on filmstaden.se ([#123](https://github.com/whogivadam/worthit/issues/123)) ([8ebd96b](https://github.com/whogivadam/worthit/commit/8ebd96bf93188302cc69cd6cec10aba6aaaf232e))

## [0.6.1](https://github.com/whogivadam/worthit/compare/v0.6.0...v0.6.1) (2026-11-08)


### Bug Fixes

* **overlay:** badge prices past ten million and stop stray badges ([#110](https://github.com/whogivadam/worthit/issues/110)) ([af86a4c](https://github.com/whogivadam/worthit/commit/af86a4ca555b8af86308d71a7637a40fd1e5ca9d))
* **parser:** read million and billion magnitudes beside a currency ([#111](https://github.com/whogivadam/worthit/issues/111)) ([e9a1c24](https://github.com/whogivadam/worthit/commit/e9a1c248e7d15b8d093d42e57c387db83ad6c037))
* **popup:** widen to 440px and budget the height per language ([#112](https://github.com/whogivadam/worthit/issues/112)) ([b0ea701](https://github.com/whogivadam/worthit/commit/b0ea7019f709d167b8698357466f10bc7ac3dd4f))

## [0.6.0](https://github.com/whogivadam/worthit/compare/v0.5.2...v0.6.0) (2026-11-05)


### Features

* **popup:** add seven UI languages and localised decimals ([#95](https://github.com/whogivadam/worthit/issues/95)) ([3df031a](https://github.com/whogivadam/worthit/commit/3df031a288a2eb1eff64e2c480dc9ccc19f289d4))


### Documentation

* **repo:** say in the README that foreign prices convert automatically ([#93](https://github.com/whogivadam/worthit/issues/93)) ([90dbd0d](https://github.com/whogivadam/worthit/commit/90dbd0dd3da1a651244686711c6ee3cc0b09b523)), closes [#92](https://github.com/whogivadam/worthit/issues/92)

## [0.5.2](https://github.com/whogivadam/worthit/compare/v0.5.1...v0.5.2) (2026-11-04)


### Documentation

* **release:** record that Chrome review now clears within an hour ([#91](https://github.com/whogivadam/worthit/issues/91)) ([aab5ac5](https://github.com/whogivadam/worthit/commit/aab5ac5459d71c9a4066e1b809b96b4c7edd8254))
* **repo:** bring the README up to date with the Chrome release ([#86](https://github.com/whogivadam/worthit/issues/86)) ([9b11bb1](https://github.com/whogivadam/worthit/commit/9b11bb180122c1801c3e0a53753a2d00bfe97a4c)), closes [#85](https://github.com/whogivadam/worthit/issues/85)
* **repo:** make the repo docs and templates browser-neutral ([#88](https://github.com/whogivadam/worthit/issues/88)) ([4890553](https://github.com/whogivadam/worthit/commit/4890553fae19257e2dc2dd14523eac3c58db0473)), closes [#87](https://github.com/whogivadam/worthit/issues/87)

## [0.5.1](https://github.com/whogivadam/worthit/compare/v0.5.0...v0.5.1) (2026-11-03)


### Bug Fixes

* **parser:** stop reading media timestamps as prices ([#82](https://github.com/whogivadam/worthit/issues/82)) ([f77c281](https://github.com/whogivadam/worthit/commit/f77c2819af66b19efe6b963ae166818dd245c23c))

## [0.5.0](https://github.com/whogivadam/worthit/compare/v0.4.1...v0.5.0) (2026-11-02)


### Features

* **popup:** show the extension version in the footer ([#79](https://github.com/whogivadam/worthit/issues/79)) ([fa3709d](https://github.com/whogivadam/worthit/commit/fa3709d67cd534e0aae679afb3ecbbef4bb4f228))


### Bug Fixes

* **overlay:** say what a badge means to a screen reader ([#78](https://github.com/whogivadam/worthit/issues/78)) ([4b51fb0](https://github.com/whogivadam/worthit/commit/4b51fb0f05bf342d9b7ed52ed1cf044bf1a9fba4))

## [0.4.1](https://github.com/whogivadam/worthit/compare/v0.4.0...v0.4.1) (2026-11-01)


### Bug Fixes

* **background:** keep the rate-retry backoff across a background restart ([#72](https://github.com/whogivadam/worthit/issues/72)) ([70909ca](https://github.com/whogivadam/worthit/commit/70909cac115f11a43107d635a33fb48602f3e6db))
* **overlay:** badge prices inside open shadow roots ([#73](https://github.com/whogivadam/worthit/issues/73)) ([1cd48ce](https://github.com/whogivadam/worthit/commit/1cd48ce4b27330dd0d4aee4a9b7a4b877b99f059))
* **overlay:** skip screen-reader-only text when badging ([#65](https://github.com/whogivadam/worthit/issues/65)) ([6ee226c](https://github.com/whogivadam/worthit/commit/6ee226c2c9d64ce39294bce22ec273f2c01dfa9b))
* **parser:** accept the Swedish '.-' price suffix ([#64](https://github.com/whogivadam/worthit/issues/64)) ([a8e9604](https://github.com/whogivadam/worthit/commit/a8e960436573df9b6e218ed89de050e90cc13ccd))
* **parser:** stop reading a currency token glued inside a number run ([#67](https://github.com/whogivadam/worthit/issues/67)) ([cd1f8cd](https://github.com/whogivadam/worthit/commit/cd1f8cdd7c15d003f41da94ef05f78628f1e18e0))
* **parser:** stop reading a hyphenated model number as a price ([#71](https://github.com/whogivadam/worthit/issues/71)) ([8d040e1](https://github.com/whogivadam/worthit/commit/8d040e1a0ed6638454fd39320d25c35fe198548e))


### Documentation

* **repo:** keep the privacy policy browser-neutral ([#60](https://github.com/whogivadam/worthit/issues/60)) ([588a9b8](https://github.com/whogivadam/worthit/commit/588a9b8e1e5e2a3f793467f41c745d02a2f275bb))

## [0.4.0](https://github.com/whogivadam/worthit/compare/v0.3.1...v0.4.0) (2026-10-27)


### Features

* **manifest:** run in Chrome and publish to the Chrome Web Store ([#56](https://github.com/whogivadam/worthit/issues/56)) ([ad79db7](https://github.com/whogivadam/worthit/commit/ad79db79bbc5e380ddbeb9a979bb7909892b2a3c))


### Documentation

* **release:** answer the broad-host-permission warning head-on ([#57](https://github.com/whogivadam/worthit/issues/57)) ([2cb7b93](https://github.com/whogivadam/worthit/commit/2cb7b93b96209874da81868c28112003cf206c02))
* **release:** make the store-review text say what a reviewer can check ([#58](https://github.com/whogivadam/worthit/issues/58)) ([161169e](https://github.com/whogivadam/worthit/commit/161169e33295e4ed9abc0e187d56878763537544))
* **release:** record how AMO handles listing metadata ([#52](https://github.com/whogivadam/worthit/issues/52)) ([d750cae](https://github.com/whogivadam/worthit/commit/d750cae6bcb0b199d47a77d6c8f1679af3d2026b))

## [0.3.1](https://github.com/whogivadam/worthit/compare/v0.3.0...v0.3.1) (2026-10-26)


### Bug Fixes

* **parser:** stop reading clock times as Swedish prices ([#51](https://github.com/whogivadam/worthit/issues/51)) ([543e6a3](https://github.com/whogivadam/worthit/commit/543e6a35a2e0248d6ca8940c42bdb84d07b64d63))


### Documentation

* **release:** translate the AMO listing into Swedish ([#48](https://github.com/whogivadam/worthit/issues/48)) ([5a54c69](https://github.com/whogivadam/worthit/commit/5a54c69f5cdb2c34c054fb8a3690a76273118826))

## [0.3.0](https://github.com/whogivadam/worthit/compare/v0.2.0...v0.3.0) (2026-10-25)


### Features

* **popup:** add a language setting and a Swedish translation ([#43](https://github.com/whogivadam/worthit/issues/43)) ([59f262b](https://github.com/whogivadam/worthit/commit/59f262b722ad4ba50f31cf382522fde77d68328e))
* **popup:** make the currency picker searchable by code or country ([#46](https://github.com/whogivadam/worthit/issues/46)) ([c17d644](https://github.com/whogivadam/worthit/commit/c17d644a728f23a60cdb7d605ba632e347a6b39e))


### Documentation

* **repo:** drop the pre-launch note from the install section ([#41](https://github.com/whogivadam/worthit/issues/41)) ([8c50112](https://github.com/whogivadam/worthit/commit/8c50112c80762c363fd2ee8e9079e77e09fa6465))

## [0.2.0](https://github.com/whogivadam/worthit/compare/v0.1.0...v0.2.0) (2026-10-25)


### Features

* **popup:** show a country flag beside every currency ([#40](https://github.com/whogivadam/worthit/issues/40)) ([1d63e63](https://github.com/whogivadam/worthit/commit/1d63e637daed7f581c2cfd6214499b69238d3d68))


### Bug Fixes

* **ci:** allow re-submitting a version to AMO ([#36](https://github.com/whogivadam/worthit/issues/36)) ([242e564](https://github.com/whogivadam/worthit/commit/242e56439106e33d0d4122d8dee76ccdb74cd356))

## 0.1.0 (2026-10-21)


### Features

* **calc:** add income and worktime conversion ([#28](https://github.com/whogivadam/worthit/issues/28)) ([da29101](https://github.com/whogivadam/worthit/commit/da291019adc7570ecadcc2c46bf88a2ed10d6dd8))
* **overlay:** add inline price badges with mutation observer ([#31](https://github.com/whogivadam/worthit/issues/31)) ([3cce2ab](https://github.com/whogivadam/worthit/commit/3cce2ab41fd94667c65a6a694745283b74b225ae))
* **parser:** add the currency table and price parser ([#26](https://github.com/whogivadam/worthit/issues/26)) ([270683c](https://github.com/whogivadam/worthit/commit/270683cef376fbc8b298fde1fc16e5d6da7dcb90))
* **popup:** add settings, manual check, history and share ([#30](https://github.com/whogivadam/worthit/issues/30)) ([a738320](https://github.com/whogivadam/worthit/commit/a738320686ebbe8bb7537f8782476cfbfa23f8a3))
* **rates:** add rate fetch, cache, fallbacks and background ([#29](https://github.com/whogivadam/worthit/issues/29)) ([4d8823b](https://github.com/whogivadam/worthit/commit/4d8823b0ccd3fb937c993e910cb29484c8156ff2))


### Bug Fixes

* **ci:** make the test script portable and update workflow pins ([#7](https://github.com/whogivadam/worthit/issues/7)) ([c4cf9b7](https://github.com/whogivadam/worthit/commit/c4cf9b7fd274558945876b95119aa9a560910835))


### Documentation

* **release:** add AMO metadata, icons and capture harness ([#32](https://github.com/whogivadam/worthit/issues/32)) ([92ec487](https://github.com/whogivadam/worthit/commit/92ec487b7dd89e0ca28dbe41530398cc8913142f))
* **release:** add the captured AMO screenshots ([#34](https://github.com/whogivadam/worthit/issues/34)) ([c99a875](https://github.com/whogivadam/worthit/commit/c99a875f7507401ea21e3f6dda9e82348c90950b))
