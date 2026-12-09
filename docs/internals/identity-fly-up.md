# Identity fly-up: why not Apple Zoom

`Link.AppleZoom` works across the `Host` to `List` to `RNHostView` boundary, but it zooms the whole destination page. It is a screen transition: the destination view controller scales out of the source rectangle, and `Link.AppleZoomTarget` only decides where the page lands. There is no icon-only morph, so the background and header grow out of the tile too.

Two more mismatches:

- Sheets are unsupported. Zoom and sheet presentation both own the transition, and our picker is a `formSheet` with detents `[0.5, 1]`.
- Swift keeps the icon as a floating hero above the sheet so you look at it while picking. Zoom turns a thumbnail into a screen.

Verdict: do not adopt it for the identity picker. It would cost the half-sheet, the blurred form behind it and Swift parity. It may fit a screen where a full-page zoom is the intent, such as a receipt photo opening full-screen.

## Traps

- `measureInWindow` returns 0 for RN views inside the `Host`, and for the form root. Anything derived from it silently collapses to 0. Use the SwiftUI `onGeometryChange` modifier, which reports real global points across the boundary.
- Hero taps looked flaky under automation: the first synthetic tap after the screen settles is swallowed. Unconfirmed with a real finger. If it reproduces, wrap the row in a SwiftUI `Button` and open the picker from the native side.
