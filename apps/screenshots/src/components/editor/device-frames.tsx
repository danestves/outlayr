"use client";
import * as React from "react";
import { MAC_RATIO, MAC_TITLE_BAR, PHONE_SCREEN } from "@/lib/constants";
import { bezelGeometry, isDuoDevice, type DuoDevice } from "@/lib/frame-assets";
import type { Device } from "@/lib/types";
import { img, imgSize } from "@/lib/image-cache";

type FrameProps = {
  src: string;
  alt?: string;
  style?: React.CSSProperties;
  /** When true, hide EmptySlot placeholder (so it doesn't bake into exports). */
  hideEmpty?: boolean;
};

// iPhone — uses pre-measured mockup.png overlay
export function Phone({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "1022 / 2082", ...style }}>
      {/* The screen layer covers the bezel's centre, so the exporter checks the
          whole mockup (its visible bezel) rather than its hidden middle. */}
      <img
        src={img("/mockup.png")}
        alt=""
        data-export-check="full"
        style={{ display: "block", width: "100%", height: "100%" }}
        draggable={false}
      />
      <div
        style={{
          position: "absolute",
          zIndex: 10,
          overflow: "hidden",
          left: `${PHONE_SCREEN.L}%`,
          top: `${PHONE_SCREEN.T}%`,
          width: `${PHONE_SCREEN.W}%`,
          height: `${PHONE_SCREEN.H}%`,
          borderRadius: `${PHONE_SCREEN.RX}% / ${PHONE_SCREEN.RY}%`,
          background: "#111",
        }}
      >
        {resolved ? (
          <img
            src={resolved}
            alt={alt}
            style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
            draggable={false}
          />
        ) : hideEmpty ? null : (
          <EmptySlot />
        )}
      </div>
    </div>
  );
}

export function AndroidPhone({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "9 / 19.5", ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "8% / 4%",
          background: "linear-gradient(160deg, #2a2a2e 0%, #18181b 100%)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08), 0 8px 40px rgba(0,0,0,0.55)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "1.5%",
            left: "50%",
            transform: "translateX(-50%)",
            width: "3%",
            height: "1.4%",
            borderRadius: "50%",
            background: "#0d0d0f",
            border: "1px solid rgba(255,255,255,0.06)",
            zIndex: 20,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "3.5%",
            top: "2%",
            width: "93%",
            height: "96%",
            borderRadius: "5.5% / 2.6%",
            overflow: "hidden",
            background: "#000",
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

export function AndroidTabletP({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "5 / 8", ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "4.5% / 2.8%",
          background: "linear-gradient(160deg, #2a2a2e 0%, #18181b 100%)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08), 0 8px 48px rgba(0,0,0,0.6)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "1.2%",
            left: "50%",
            transform: "translateX(-50%)",
            width: "1.4%",
            height: "0.88%",
            borderRadius: "50%",
            background: "#0d0d0f",
            zIndex: 20,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "3.5%",
            top: "2.2%",
            width: "93%",
            height: "95.6%",
            borderRadius: "2.5% / 1.6%",
            overflow: "hidden",
            background: "#000",
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

export function AndroidTabletL({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "8 / 5", ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "2.8% / 4.5%",
          background: "linear-gradient(160deg, #2a2a2e 0%, #18181b 100%)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08), 0 8px 48px rgba(0,0,0,0.6)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "1.2%",
            top: "50%",
            transform: "translateY(-50%)",
            width: "0.88%",
            height: "1.4%",
            borderRadius: "50%",
            background: "#0d0d0f",
            zIndex: 20,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "2.2%",
            top: "3.5%",
            width: "95.6%",
            height: "93%",
            borderRadius: "1.6% / 2.5%",
            overflow: "hidden",
            background: "#000",
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

const LIGHT_SCREEN = {
  iphone: 1320 / 2868,
  android: 1080 / 2400,
  "ipad-landscape": 2752 / 2064,
  "android-tablet-landscape": 2560 / 1600,
};

const LIGHT_PHONE = { bezel: 3, radius: 17, screenRadius: 14, edge: 0.46, rim: 1.84 };
const LIGHT_TABLET = { bezel: 2.3, radius: 4.4, screenRadius: 2.2, edge: 0.2, rim: 0.8 };

// Sized from the capture so the bezel never crops it.
export const LIGHT_ASPECT = {
  iphone: 1 / (0.94 / LIGHT_SCREEN.iphone + 0.06),
  android: 1 / (0.94 / LIGHT_SCREEN.android + 0.06),
  "ipad-landscape": 1 / (0.954 / LIGHT_SCREEN["ipad-landscape"] + 0.046),
  "android-tablet-landscape": 1 / (0.954 / LIGHT_SCREEN["android-tablet-landscape"] + 0.046),
};

function DrawnLightDevice({ src, alt = "", style, hideEmpty, device }: FrameProps & { device: keyof typeof LIGHT_ASPECT }) {
  const resolved = img(src);
  const screen = LIGHT_SCREEN[device];
  const aspect = LIGHT_ASPECT[device];
  const { bezel, radius, screenRadius, edge, rim } = device === "ipad-landscape" || device === "android-tablet-landscape" ? LIGHT_TABLET : LIGHT_PHONE;
  return (
    <div style={{ position: "relative", aspectRatio: `${aspect}`, containerType: "size", ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          padding: `${bezel}%`,
          borderRadius: `${radius}% / ${radius * aspect}%`,
          background: "#ece8df",
          boxShadow: `inset 0 0 0 ${edge}cqw #cfc8ba, inset 0 0 0 ${rim}cqw #f9f7f2`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            overflow: "hidden",
            background: "#000",
            borderRadius: `${screenRadius}% / ${screenRadius * screen}%`,
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

export function LightPhone(props: FrameProps) {
  return <DrawnLightDevice device="iphone" {...props} />;
}

export function LightAndroidPhone(props: FrameProps) {
  return <DrawnLightDevice device="android" {...props} />;
}

export function LightIPadLandscape(props: FrameProps) {
  return <DrawnLightDevice device="ipad-landscape" {...props} />;
}

export function LightAndroidTabletLandscape(props: FrameProps) {
  return <DrawnLightDevice device="android-tablet-landscape" {...props} />;
}

// Mac window: title bar + a content area that is exactly 16:10, the Mac App
// Store's own aspect, so a full-screen or 16:10 capture fills it uncropped.
export function MacWindow({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  const titleBar = `${(MAC_TITLE_BAR / (1 + MAC_TITLE_BAR)) * 100}%`;
  const light = (color: string) => (
    <span
      style={{
        width: "1.1%",
        aspectRatio: "1",
        borderRadius: "50%",
        background: color,
        boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.25)",
        flexShrink: 0,
      }}
    />
  );
  return (
    <div style={{ position: "relative", aspectRatio: `${MAC_RATIO}`, ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          // Circular corners: the vertical radius is scaled by the frame aspect.
          borderRadius: `1.1% / ${1.1 * MAC_RATIO}%`,
          background: "#1C1C1E",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12), 0 18px 60px rgba(0,0,0,0.40)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: titleBar,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: "0.75%",
            padding: "0 1.3%",
            background: "linear-gradient(180deg, #3D3D40 0%, #323235 100%)",
            boxShadow: "inset 0 -1px 0 rgba(0,0,0,0.35)",
            flexShrink: 0,
          }}
        >
          {light("#FF5F57")}
          {light("#FEBC2E")}
          {light("#28C840")}
        </div>
        <div style={{ flex: 1, overflow: "hidden", background: "#111", minHeight: 0 }}>
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

export function IPad({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "770 / 1000", ...style }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "5% / 3.6%",
          background: "linear-gradient(180deg, #2C2C2E 0%, #1C1C1E 100%)",
          position: "relative",
          overflow: "hidden",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1), 0 8px 40px rgba(0,0,0,0.6)",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "1.2%",
            left: "50%",
            transform: "translateX(-50%)",
            width: "0.9%",
            height: "0.65%",
            borderRadius: "50%",
            background: "#111113",
            zIndex: 20,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "4%",
            top: "2.8%",
            width: "92%",
            height: "94.4%",
            borderRadius: "2.2% / 1.6%",
            overflow: "hidden",
            background: "#000",
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- iPhone Duo ----------
// Geometry comes from Apple's bezel in public/frames/ (measured by
// /api/frames) or, without one, a drawn frame whose screen has the capture's
// exact aspect. The frame fits itself inside whatever box it is given, so a
// placement saved with a different bezel never stretches it.

// A capture whose aspect is off by more than this is letterboxed rather than
// cropped: cropping would cut real UI, which is worse than a visible bar.
// Loose enough for every size a device accepts: Apple Watch slots differ from
// the Ultra's 422 × 514 screen by up to 2.6 %.
const FIT_TOLERANCE = 0.03;
// The two iPhone Duo displays differ by only 2.35 % (1398 × 2034 against
// 2007 × 2853), so Duo captures must match far more closely to tell an outer
// capture from an inner one. Scaled-down captures of the right display pass.
export const DUO_FIT_TOLERANCE = 0.005;

export function captureFits(src: string, screenAspect: number, tolerance = FIT_TOLERANCE) {
  const size = imgSize(src);
  return !size || Math.abs(size.w / size.h / screenAspect - 1) <= tolerance;
}

// A device drawn under Apple's bezel (or, for iPhone Duo without one, a drawn
// stand-in). Mac captures are 16:10 but MacBook screens are a little taller, so
// a Mac capture fills the screen from the top and loses a sliver at the bottom,
// like the built-in Mac window; everything else is letterboxed if it doesn't fit.
function BezelFrame({ device, src, alt = "", style, hideEmpty }: FrameProps & { device: Device }) {
  const g = bezelGeometry(device);
  if (!g) return null;
  const resolved = img(src);
  const frameRadius = `${(g.radius.x * g.screen.W) / 100 + g.screen.L}% / ${(g.radius.y * g.screen.H) / 100 + g.screen.T}%`;
  return (
    <div
      style={{
        position: "relative",
        aspectRatio: `${g.aspect}`,
        ...style,
        containerType: "size",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ position: "relative", width: `min(100cqw, calc(100cqh * ${g.aspect}))`, aspectRatio: `${g.aspect}` }}>
        {!g.image && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: frameRadius,
              background: "linear-gradient(160deg, #3a3a3e 0%, #1b1b1e 45%, #2a2a2e 100%)",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14), inset 0 0 0 3px rgba(0,0,0,0.5), 0 10px 44px rgba(0,0,0,0.45)",
            }}
          />
        )}
        <div
          style={{
            position: "absolute",
            left: `${g.screen.L}%`,
            top: `${g.screen.T}%`,
            width: `${g.screen.W}%`,
            height: `${g.screen.H}%`,
            borderRadius: g.clip ?? `${g.radius.x}% / ${g.radius.y}%`,
            overflow: "hidden",
            background: "#000",
            containerType: "size",
          }}
        >
          {resolved ? (
            <img
              src={resolved}
              alt={alt}
              style={{
                display: "block",
                width: "100%",
                height: "100%",
                objectFit: device === "mac" || captureFits(src, g.screenAspect, isDuoDevice(device) ? DUO_FIT_TOLERANCE : undefined) ? "cover" : "contain",
                objectPosition: device === "mac" ? "top" : "center",
              }}
              draggable={false}
            />
          ) : hideEmpty ? null : (
            <EmptySlot />
          )}
          {!g.image && g.camera === "corner" && (
            // The outer display's front camera, where Apple's bezels put it: top
            // right in portrait, top left once the closed phone is turned.
            <div
              aria-hidden
              style={{
                position: "absolute",
                top: "3.4cqmin",
                ...(g.screenAspect > 1 ? { left: "3.4cqmin" } : { right: "3.4cqmin" }),
                width: "5.6cqmin",
                height: "5.6cqmin",
                background: "#050506",
                borderRadius: 999,
                pointerEvents: "none",
              }}
            />
          )}
        </div>
        {g.image && (
          // The real bezel sits over the screen; its transparent cutout shows it.
          <img
            src={img(g.image.src)}
            alt=""
            data-export-check="full"
            draggable={false}
            style={
              g.image.rotate
                ? {
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: `${100 / g.aspect}%`,
                    height: `${100 * g.aspect}%`,
                    transform: "translate(-50%, -50%) rotate(-90deg)",
                    pointerEvents: "none",
                  }
                : { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }
            }
          />
        )}
      </div>
    </div>
  );
}

type LightDuoDevice = Extract<DuoDevice, "duo-outer" | "duo-inner-landscape">;
type Box = { x: number; y: number; w: number; h: number };
// Top-left, top-right, bottom-right, bottom-left, like the CSS shorthand.
type Corners = [number, number, number, number];

// In the pixels of Apple's bezel for that display, cropped to the body.
const LIGHT_DUO: Record<
  LightDuoDevice,
  { w: number; h: number; spine?: Box; body: Box; bodyCorners: Corners; screen: Box; screenCorners: Corners; buttons: Box[]; marks: Box[]; camera?: Box }
> = {
  "duo-outer": {
    w: 1523,
    h: 2130,
    spine: { x: 0, y: 29, w: 90, h: 2072 },
    body: { x: 36, y: 0, w: 1487, h: 2130 },
    bodyCorners: [20, 262, 262, 20],
    screen: { x: 77, y: 48, w: 1398, h: 2034 },
    screenCorners: [28, 214, 214, 28],
    buttons: [
      { x: 705, y: -9, w: 197, h: 30 },
      { x: 948, y: -9, w: 197, h: 30 },
      { x: 1502, y: 607, w: 30, h: 338 },
    ],
    marks: [],
    camera: { x: 1278, y: 137, w: 109, h: 109 },
  },
  "duo-inner-landscape": {
    w: 2977,
    h: 2131,
    body: { x: 0, y: 0, w: 2977, h: 2131 },
    bodyCorners: [252, 252, 252, 252],
    screen: { x: 62, y: 62, w: 2853, h: 2007 },
    screenCorners: [190, 190, 190, 190],
    buttons: [
      { x: 2160, y: -9, w: 197, h: 30 },
      { x: 2403, y: -9, w: 197, h: 30 },
      { x: 2956, y: 608, w: 30, h: 337 },
    ],
    // Where the hinge parts the rim.
    marks: [
      { x: 1480, y: 0, w: 17, h: 62 },
      { x: 1480, y: 2069, w: 17, h: 62 },
    ],
  },
};

function DrawnLightDuo({ src, alt = "", style, hideEmpty, device }: FrameProps & { device: LightDuoDevice }) {
  const resolved = img(src);
  const { w, h, spine, body, bodyCorners, screen, screenCorners, buttons, marks, camera } = LIGHT_DUO[device];
  const u = (px: number) => `${(px / w) * 100}cqw`;
  const place = (box: Box): React.CSSProperties => ({ position: "absolute", left: u(box.x), top: u(box.y), width: u(box.w), height: u(box.h) });
  const corners = (radii: Corners) => radii.map(u).join(" ");
  return (
    <div style={{ position: "relative", aspectRatio: `${w / h}`, containerType: "size", ...style }}>
      {buttons.map((button) => (
        <div key={`${button.x}-${button.y}`} style={{ ...place(button), background: "#cfc8ba", borderRadius: u(8) }} />
      ))}
      {spine && (
        <div style={{ ...place(spine), background: "#ddd7ca", borderRadius: u(40), boxShadow: `inset 0 0 0 ${u(6)} #c3bbab` }} />
      )}
      <div
        style={{
          ...place(body),
          borderRadius: corners(bodyCorners),
          background: "#ece8df",
          boxShadow: `inset 0 0 0 ${u(7)} #cfc8ba, inset 0 0 0 ${u(28)} #f9f7f2`,
        }}
      />
      {marks.map((mark) => (
        <div key={`${mark.x}-${mark.y}`} style={{ ...place(mark), background: "#cfc8ba" }} />
      ))}
      <div style={{ ...place(screen), borderRadius: corners(screenCorners), overflow: "hidden", background: "#ece8df" }}>
        {resolved ? (
          <img
            src={resolved}
            alt={alt}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              objectFit: captureFits(src, screen.w / screen.h, DUO_FIT_TOLERANCE) ? "cover" : "contain",
            }}
            draggable={false}
          />
        ) : hideEmpty ? null : (
          <EmptySlot />
        )}
      </div>
      {camera && <div aria-hidden style={{ ...place(camera), background: "#050506", borderRadius: "50%", pointerEvents: "none" }} />}
    </div>
  );
}

export const LIGHT_DUO_FRAMES: Partial<Record<Device, { Comp: React.ComponentType<FrameProps>; aspect: number }>> = {
  "duo-outer": {
    Comp: (props) => <DrawnLightDuo device="duo-outer" {...props} />,
    aspect: LIGHT_DUO["duo-outer"].w / LIGHT_DUO["duo-outer"].h,
  },
  "duo-inner-landscape": {
    Comp: (props) => <DrawnLightDuo device="duo-inner-landscape" {...props} />,
    aspect: LIGHT_DUO["duo-inner-landscape"].w / LIGHT_DUO["duo-inner-landscape"].h,
  },
};

// One stable component per target, so switching decks doesn't remount frames.
export const DUO_FRAMES: Record<DuoDevice, React.ComponentType<FrameProps>> = {
  "duo-outer": (props) => <BezelFrame device="duo-outer" {...props} />,
  "duo-outer-landscape": (props) => <BezelFrame device="duo-outer-landscape" {...props} />,
  "duo-inner": (props) => <BezelFrame device="duo-inner" {...props} />,
  "duo-inner-landscape": (props) => <BezelFrame device="duo-inner-landscape" {...props} />,
};

const bezelFrames = new Map<Device, React.ComponentType<FrameProps>>();

/** The stable bezel frame component for a device (used once its bezel is measured). */
export function bezelFrameFor(device: Device): React.ComponentType<FrameProps> {
  let frame = bezelFrames.get(device);
  if (!frame) {
    const Component = (props: FrameProps) => <BezelFrame device={device} {...props} />;
    Component.displayName = `BezelFrame(${device})`;
    frame = Component;
    bezelFrames.set(device, frame);
  }
  return frame;
}

function EmptySlot() {
  // Sized off the slot's own width (container query units) so the hint stays
  // readable on a 4K TV canvas and still fits inside a 422 px watch face.
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        containerType: "inline-size",
        background: "linear-gradient(135deg, #1a1a1a 0%, #0a0a0a 100%)",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "rgba(255,255,255,0.4)",
          fontSize: "6cqw",
          textAlign: "center",
          padding: "8%",
          boxSizing: "border-box",
        }}
      >
        Drop a screenshot here
      </div>
    </div>
  );
}

// ---------- Apple TV ----------
// The screenshot IS the content, so there is no device UI to draw. A thin dark
// bezel reads as "TV" without competing with the capture. `bare` renders the
// capture edge-to-edge with no bezel at all.
export function AppleTV({ src, alt = "", style, hideEmpty, bare }: FrameProps & { bare?: boolean }) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "16 / 9", ...style }}>
      <div
        style={{
          width: "100%", height: "100%",
          borderRadius: bare ? "0.6% / 1.1%" : "1.1% / 2.0%",
          background: bare ? "transparent" : "#0A0A0C",
          padding: bare ? "0" : "0.9%",
          boxSizing: "border-box",
          boxShadow: bare
            ? "0 18px 60px rgba(0,0,0,0.28)"
            : "0 22px 70px rgba(0,0,0,0.40), inset 0 0 0 1px rgba(255,255,255,0.06)",
          overflow: "hidden",
        }}
      >
        <div style={{ width: "100%", height: "100%", overflow: "hidden", background: "#111",
                      borderRadius: bare ? "0.6% / 1.1%" : "0.5% / 0.9%" }}>
          {resolved ? (
            <img src={resolved} alt={alt} draggable={false}
                 style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }} />
          ) : hideEmpty ? null : (<EmptySlot />)}
        </div>
      </div>
    </div>
  );
}

// ---------- Apple Watch ----------
// Cushion-shaped body with a very large corner radius, plus the digital crown and
// side button on the right. The bezel is proportionally much thicker than a phone's,
// which is what makes a watch read as a watch at small sizes.
export function AppleWatch({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "422 / 514", ...style }}>
      {/* crown + side button */}
      <div style={{ position: "absolute", right: "-2.6%", top: "27%", width: "3.4%", height: "12%",
                    background: "linear-gradient(180deg,#8E8E93,#5A5A5E)", borderRadius: "40%" }} />
      <div style={{ position: "absolute", right: "-1.8%", top: "45%", width: "2.4%", height: "14%",
                    background: "linear-gradient(180deg,#6E6E73,#48484A)", borderRadius: "40%" }} />
      <div
        style={{
          width: "100%", height: "100%",
          borderRadius: "26% / 21%",
          background: "#0A0A0C",
          padding: "6.5%",
          boxSizing: "border-box",
          boxShadow: "0 18px 50px rgba(0,0,0,0.42), inset 0 0 0 1px rgba(255,255,255,0.08)",
          overflow: "hidden",
        }}
      >
        <div style={{ width: "100%", height: "100%", overflow: "hidden", background: "#000",
                      borderRadius: "22% / 18%" }}>
          {resolved ? (
            <img src={resolved} alt={alt} draggable={false}
                 style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }} />
          ) : hideEmpty ? null : (<EmptySlot />)}
        </div>
      </div>
    </div>
  );
}

// ---------- CarPlay ----------
// A dashboard head unit: wide, squared-off, minimal bezel. Deliberately plainer than
// the TV frame because CarPlay screens are set into a fascia rather than being a
// product silhouette anyone recognises.
export function CarPlayScreen({ src, alt = "", style, hideEmpty }: FrameProps) {
  const resolved = img(src);
  return (
    <div style={{ position: "relative", aspectRatio: "800 / 480", ...style }}>
      <div
        style={{
          width: "100%", height: "100%",
          borderRadius: "2.2% / 3.6%",
          background: "#0B0B0D",
          padding: "1.6%",
          boxSizing: "border-box",
          boxShadow: "0 20px 60px rgba(0,0,0,0.40), inset 0 0 0 1px rgba(255,255,255,0.07)",
          overflow: "hidden",
        }}
      >
        <div style={{ width: "100%", height: "100%", overflow: "hidden", background: "#000",
                      borderRadius: "1.4% / 2.3%" }}>
          {resolved ? (
            <img src={resolved} alt={alt} draggable={false}
                 style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }} />
          ) : hideEmpty ? null : (<EmptySlot />)}
        </div>
      </div>
    </div>
  );
}
