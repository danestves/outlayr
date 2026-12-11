# App Store Screenshots editor

A Next.js editor that composes and exports App Store and Google Play screenshots. The project is `app-store-screenshots.json`, autosaved to disk through `/api/project`.

## Quick start

This is a normal pnpm workspace member, so install from the repo root:

```bash
vp install                                          # from the repo root
vp run --filter app-store-screenshots dev        # http://127.0.0.1:3000
```

## Adding screenshots

Two ways:

1. **Drop a file in the inspector** — drag-and-drop or click Pick. The file is sent to `/api/upload`, hashed, and written to `public/screenshots/uploaded/<hash>.png`. The slide stores the resulting `/screenshots/uploaded/...` path, so commit those files alongside `app-store-screenshots.json` and the screenshots survive a `git clone`.
2. **Reference a static file** — put PNGs under `public/screenshots/{platform}/{device}/{locale}/` and reference them by path. Default sample slides expect:
   - `public/screenshots/apple/iphone/en/...`
   - `public/screenshots/apple/ipad/en/...`
   - `public/screenshots/apple/{tvos,watchos,carplay}/en/...` for Apple TV, Apple Watch and CarPlay decks
   - `public/screenshots/apple/mac/en/...`
   - `public/screenshots/android/phone/en/...`
   - `public/screenshots/android/tablet/en/...`

Update the matching `screenshot` fields in `app-store-screenshots.json` to point at whatever filenames you choose.

## Exporting

The toolbar dropdown lists every Apple/Google-required size for the current device. Click **Export bundle** to download a zip. In Connected mode, each PNG is clipped from the connected canvas, so an element that straddles two screens appears split exactly where you placed it. In Isolated mode, each screen clips its own elements and legacy offscreen content cannot leak into neighboring exports.

Exports lock the editor through preparation and bundling and render a fixed project snapshot. Referenced images that cannot be loaded stop the export with an error; empty screenshot fields still produce the existing placeholder warning.

Each screen is rendered once per locale at canvas resolution (`src/lib/export-render.ts`) and scaled to every size; slots whose aspect differs slightly are cover-scaled rather than stretched. Before saving, the exporter redraws until every visible screenshot has painted, because WebKit decodes images inside the html-to-image SVG asynchronously and a single draw can leave device screens blank. If a screenshot never appears, a toast names the screen. Files are written as opaque 24-bit RGB PNGs (`src/lib/png-rgb.ts`, encoded in a small worker pool) because Google Play rejects PNGs with an alpha channel and canvas can only produce RGBA.

CarPlay has no App Store Connect slot of its own: the CarPlay deck is a head-unit frame on a landscape iPhone canvas and exports landscape iPhone sizes for upload into the iPhone slot.

### iPad

The iOS device menu has one **iPad** entry; the **Orientation** menu switches it between a portrait deck (`ipad`) and a landscape deck (`ipad-landscape`, 2752 × 2064). Each orientation keeps its own deck in `slidesByDevice`.

Outlayr ships the landscape deck (six screens) in the iPhone deck's style; App Store Connect needs one orientation, so the portrait deck stays unfilled. The exported set lives in `exports/app-store-ipad/<locale>/`.

Captures come from the 13-inch iPad simulator in landscape at 2x (2752 × 2064) with a normalized status bar, after choosing **Full Screen Apps** in Settings > Multitasking & Gestures, which removes the window controls. Launch each locale with its `-AppleLanguages` and `-AppleLocale`, or amounts keep English separators, and save to `public/screenshots/apple/ipad-landscape/<locale>/`. The normalized status bar always writes its date and "AM" in English, so erase them from the other locales' captures.


### Android tablet

The **Android 10"** deck (`android-10`) in landscape is 2880 × 1620 and ships six screens in the iPad deck's style, with a light drawn tablet. Play's large-screen guidance asks for 16:9, so the canvas is 16:9 around the 16:10 tablet. One set fills both tablet slots: `play.ts listing` uploads `exports/play/<language>/tablet/` to the 7-inch and the 10-inch slots.

Captures come from the Pixel Tablet emulator in landscape (2560 × 1600), with the app language set per app in Android's App info and the ledger restored from a seeded archive. Save them to `public/screenshots/android/tablet/<locale>/` and paint over the status bar before exporting.

### iPhone Duo

The iOS device menu has **iPhone Duo outer** and **iPhone Duo inner**; the **Orientation** menu switches each between portrait and landscape. App Store Connect lists exactly one size per display and orientation, and each export is that size only:

| Target | Portrait | Landscape |
|--------|----------|-----------|
| Duo outer display | 1398 × 2034 | 2034 × 1398 |
| Duo inner display | 2007 × 2853 | 2853 × 2007 |

Each display *and* orientation is its own deck (`duo-outer`, `duo-outer-landscape`, `duo-inner`, `duo-inner-landscape` in `slidesByDevice`), so turning a deck never rewrites your placements: portrait and landscape keep independent compositions. ZIPs go to `ios/<target>/<WxH>/<locale>/`.

Duo decks have their own placements, based on the first published Duo sets and Apple's guidance.

- **Landscape decks** put the caption across the top and make the device the hero, wide enough that a two-pane capture reads. In **Hero** the device bleeds off the bottom.
- **Portrait decks** use phone placements sized from the frame's own aspect.

On a Duo deck, **Two devices** is called **Folded + open**:

- The second device is the same phone in its other state, drawn in that display's frame. The pairs are outer portrait with inner landscape, and outer landscape with inner portrait.
- The outer portrait / inner landscape pair is drawn to physical scale: the closed phone is as tall as the open one and half as wide.
- The second device takes a capture from the other display and never falls back to the front capture. Without one it stays empty, and export warns.

Duo frames ignore the scene's **Tilt**, because Apple's guidelines ask for straight-on product images. The drawn frame shows the outer display's corner camera and no crease, since captures have none. Outlayr ships `duo-inner-landscape` (six screens) and `duo-outer` (four) in the iPhone deck's style; App Store Connect needs one orientation per display, so the portrait inner and landscape outer decks stay unfilled. The exported sets live in `exports/app-store-duo-inner/<locale>/` and `exports/app-store-duo-outer/<locale>/`.

Use real captures from each display. A capture whose aspect doesn't match the display (an iPhone screenshot on the inner display, a portrait capture in landscape) is **letterboxed, never cropped or stretched**, and both the inspector and the export warning name it.

Captures come from the iPhone Duo simulator at 3x with a normalized status bar: `agent-device fold open` for the inner display (2853 × 2007) and `fold close` for the outer (1398 × 2034). Each locale starts from a fresh install launched with that locale's `-AppleLanguages` and `-AppleLocale` and onboarded with the region's currency, since a localized ledger can't be localized back. Then seed it with `scripts/seed-sim-ledger.mjs <UDID> --subscriptions --region <region>` and `scripts/localize-sim-data.mjs <UDID> <lang>`, and save to `public/screenshots/apple/duo-inner-landscape/<locale>/` and `duo-outer/<locale>/`. agent-device can't turn the simulator yet, so there are no turned captures.

On a real capture the outer display's status and controls sit on a rail below the camera, so Apple's bezel covers nothing. Turned captures, when they exist, are taken with the phone turned left, matching Apple's landscape bezel.

**Real bezels.** The template ships Apple's product bezels from [Apple Design Resources](https://developer.apple.com/design/resources/) (Product Bezels) in `public/frames/`. Apple licenses them for making mock-ups of apps for Apple platforms, so never use them for other platforms. To change a finish or model, download Apple's pack and replace the file under the same name:

Any finish or band works as a replacement. Each file has a screen cutout exactly the size of that deck's capture, except the Mac. No MacBook screen is 16:10, so a 2880 × 1800 Mac capture fills the MacBook Air 15" screen from the top and loses about 3% at the bottom. A capture taken on that MacBook fits exactly.

`/api/frames` measures each file's transparent screen cutout, and the editor draws the capture under the bezel. Cameras, corners and cutouts therefore come from Apple's artwork, and devices are placed using the bezel's real aspect ratio.

- Reload the editor after adding or replacing a file.
- A file whose centre isn't transparent is reported in a toast and skipped.
- Like fastlane frameit's frames, the bezels are bundled so every project gets real frames out of the box.
- Without a file, iPhone Duo uses a drawn frame whose screen has the exact capture aspect, and every other device keeps its built-in frame.
- CarPlay and Android always use built-in frames: Apple publishes no head-unit bezel, and the licence doesn't cover other platforms.

### App Store creative assets

Three iOS targets make the optional App Store creative assets shown on the product page header and in search results:

| Target | Export | Notes |
|--------|--------|-------|
| **Creative: universal** | 5244 × 2950 | One asset for both header and search results. |
| **Creative: header** | 3840 × 1646 | Header only. |
| **Creative: search** | 3840 × 2560, 1920 × 1280 | Search results only; any 3:2 size in that range is accepted. |

They use the same theme, font, scene, layouts, text and image overlays as screenshots. They aren't the fixed icon + name + tagline Play Store feature graphic. Each target's default layout sits inside the **art safe area** of Apple's own template for that placement, measured from Apple's Photoshop templates (universal: x 1921–3323, y 660–1622). The backdrop fills the rest of the asset. On the canvas, a green outline marks the safe area. For the universal asset, dashed outlines show estimated header and search crops, and **Header** and **Search** previews at the bottom left show the active asset through those crops. Guides and previews are never exported. Apple doesn't publish how it crops the universal asset, so the crops are centred estimates; check the final asset with App Store Connect's Preview tool. Write a short brand line for each creative rather than reusing a long screenshot headline. Creative assets go through App Store Connect's own review, separate from screenshots.

Mac is its own platform tab because App Store Connect lists macOS separately from the iOS app. The Mac deck designs at 2880×1800 and exports the four 16:10 Mac App Store sizes (2880×1800, 2560×1600, 1440×900, 1280×800) to `macos/mac/<WxH>/<locale>/`. The Mac window's content area is exactly 16:10, so a full-screen 16:10 capture fills it uncropped.
