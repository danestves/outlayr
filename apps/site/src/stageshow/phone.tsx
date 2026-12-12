import { useMirror } from '@outlayr/shared/lifecycle'
import { type CSSProperties, type HTMLAttributes, type ReactNode, useId, useRef, useState } from 'react'
import { useLook } from './looks'
import './phone.css'

// An iPhone drawn from the real geometry, the iPhone 18 Pro in points, as
// Apple's iOS 27 UI kit lays it out: screen 402 × 874, status bar 62 tall,
// Dynamic Island 95 × 37 sitting 14 from the top, home indicator 144 × 5
// sitting 8 from the bottom. The corner and the buttons are measured from
// Apple's iPhone 18 Pro Max product bezel and scaled to this width (the two
// phones share their proportions): the corner is a superellipse, within 0.2pt
// of Apple's curve all the way round.
//
// The screen is laid out at true points and scaled down as a whole, so type
// inside it renders at the size iOS uses (15pt, not 8px) and keeps the right
// letter shapes and spacing. Inside the screen, 1pt is 1px; `--pt` is kept
// at 1px there so calc(var(--pt) * n) still works.
const IPHONE = { w: 402, h: 874, r: 64 }
const CORNER = { a: 69.4, n: 2.5 }
// Each button's [top, height] from the screen's top. Camera Control sits flush, so it doesn't show from the front.
const BUTTONS = {
  reach: 2.5,
  left: [[156, 38.5], [222.5, 61.6], [301, 61.6]],
  right: [[243.7, 97.7]],
} as const
// soft: the illustrative phone marketing pages draw, measured from one (a
// 250 × 527 screen, 28 corners): a little squatter, tighter corners
const SOFT = { w: 393, h: 829, r: 42 }
// Pixel 8: 412 × 915dp, corners about 38, a 24dp punch-hole camera 14 from the top.
const PIXEL = { w: 412, h: 915, r: 38 }

/**
 * photo: an optional caller-provided product bezel; falls back to pro without one.
 * pro: titanium band and black glass, island, status bar. The default.
 * bezel: a plain black border, no band. Flatter, more illustrative.
 * soft: a frosted white frame with no island or status bar, for a lighter, illustrative phone.
 * bare: the screen alone, rounded, on a shadow.
 * silver: light titanium around black glass, for light pages where black reads heavy.
 * clay: a soft matte frame in one light color (--ss-phone-clay), lit like a rendered model.
 * outline: line art, a stroke around the screen. For blueprint and minimal looks.
 * android: a Pixel. Its own screen size, tighter corners, a punch-hole camera.
 */
export type PhoneFrame = 'pro' | 'photo' | 'bezel' | 'soft' | 'bare' | 'silver' | 'clay' | 'outline' | 'android'

const FRAMES: Record<PhoneFrame, { band: number; glass: number }> = {
  pro: { band: 3, glass: 10 },
  // Apple's photograph of the iPhone 18 Pro (its product bezel): the body runs
  // 16pt past the screen on every side; the image itself is drawn over it
  photo: { band: 0, glass: 16 },
  bezel: { band: 0, glass: 12 },
  soft: { band: 0, glass: 12.5 },
  bare: { band: 0, glass: 0 },
  silver: { band: 4, glass: 9 },
  clay: { band: 0, glass: 16 },
  outline: { band: 0, glass: 8 },
  android: { band: 2, glass: 9 },
}

// The iOS frames draw their bands as strokes of the screen's own outline,
// each centered on the screen's edge, widest first: every band then stays
// exactly parallel to the screen, corners included. Each is [reach from the
// screen's edge in points, paint]; a paint is a color or one of the
// gradients Phone defines (url(#…-band), url(#…-clay))
const BANDS: Partial<Record<PhoneFrame, [number, string][]>> = {
  pro: [[13, 'band'], [10, 'var(--ss-phone-rim)'], [9.25, 'var(--ss-phone-glass)']],
  silver: [[13, 'band'], [9, 'var(--ss-phone-glass)']],
  bezel: [[12, 'var(--ss-phone-glass)']],
  clay: [[16, 'clay'], [1, 'var(--ss-phone-seam)']],
}

/** A rounded rectangle with continuous (superellipse) corners, as an SVG
 * path: corners `a` across with exponent `n` (2 is a circle). */
function superellipsePath(w: number, h: number, a: number, n: number) {
  const steps = 32
  const e = 2 / n
  const pts: string[] = []
  const corners: [number, number, number, number][] = [
    [w - a, a, 1, -1],
    [w - a, h - a, 1, 1],
    [a, h - a, -1, 1],
    [a, a, -1, -1],
  ]
  corners.forEach(([cx, cy, sx, sy], c) => {
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * (Math.PI / 2)
      // Clockwise: top-right runs top to right, bottom-right right to bottom, and so on
      const u = c % 2 === 0 ? Math.sin(t) : Math.cos(t)
      const v = c % 2 === 0 ? Math.cos(t) : Math.sin(t)
      pts.push(`${(cx + sx * a * Math.pow(u, e)).toFixed(2)} ${(cy + sy * a * Math.pow(v, e)).toFixed(2)}`)
    }
  })
  return `M${pts.join('L')}Z`
}

export interface PhoneProps extends HTMLAttributes<HTMLDivElement> {
  /** Outer width in px. Height follows the real proportions. */
  width: number
  frame?: PhoneFrame
  /** Status bar time. */
  time?: string
  /** The Dynamic Island. On by default for pro, silver, bezel and android. */
  island?: boolean
  /** The status bar (time, signal, battery). On by default for pro, silver, bezel and android. With it off, content still starts below a 44pt safe area. */
  status?: boolean
  /** Light content (white status bar, home indicator) for dark screens and wallpapers. */
  dark?: boolean
  /** Any CSS background for the screen: a color, gradient or image. The screen is white by default, black with `dark`. */
  wallpaper?: string
  children?: ReactNode
}

export function Phone({ width, frame: asked = 'pro', time = '9:41', island, status, dark, wallpaper, className, style, children, ...rest }: PhoneProps) {
  // The photo frame uses a caller-provided bezel. Without a configured image,
  // or if it fails to load, the phone draws the pro frame
  // instead of standing as an empty shell
  const photoRef = useRef<HTMLSpanElement>(null)
  const [photoOk, setPhotoOk] = useState(true)
  useMirror([asked, dark], () => {
    if (asked !== 'photo' || !photoRef.current) return
    const bg = getComputedStyle(photoRef.current).backgroundImage
    const url = bg.match(/url\(["']?([^"')]+)["']?\)/)?.[1]
    if (!url) return void setPhotoOk(false)
    let live = true
    const img = new Image()
    img.onerror = () => live && setPhotoOk(false)
    img.src = url
    return () => {
      live = false
    }
  })
  const frame: PhoneFrame = asked === 'photo' && !photoOk ? 'pro' : asked
  const { band, glass } = FRAMES[frame]
  const { fidelity } = useLook()
  const SCREEN = frame === 'android' ? PIXEL : frame === 'soft' ? SOFT : IPHONE
  const edge = band + glass
  const s = width / (SCREEN.w + edge * 2)
  const pt = (n: number) => n * s
  const id = useId().replace(/:/g, '')
  const ios = frame !== 'android' && frame !== 'soft'
  const outline = ios ? superellipsePath(pt(SCREEN.w), pt(SCREEN.h), pt(CORNER.a), CORNER.n) : null
  const bands = BANDS[frame]
  const edgeId = `ss-edge-${frame}-${width}`
  const chrome = frame === 'pro' || frame === 'photo' || frame === 'bezel' || frame === 'silver' || frame === 'android'
  // The photo has its own island, lens and all
  const showIsland = island ?? (chrome && frame !== 'photo')
  const showStatus = status ?? chrome
  return (
    <div
      {...rest}
      className={`ss-phone${className ? ` ${className}` : ''}`}
      data-frame={frame}
      data-dark={dark || undefined}
      style={{
        width,
        height: pt(SCREEN.h + edge * 2),
        padding: pt(band),
        // Only the shadow shows it: a circle that stays inside the outline, or the shadow leaves a gap beside the band
        borderRadius: pt((ios ? CORNER.a : SCREEN.r) + edge),
        ['--ps' as string]: `${s}px`,
        ...style,
      }}
    >
      {(bands || frame === 'outline') && outline && (
        <svg className="ss-phone__bands" width="100%" height="100%" aria-hidden>
          <defs>
            {/* Bands share one 1.7 KB outline. Its id names the shape, so phones of one size repeat it on purpose and any copy resolves right */}
            <path id={edgeId} d={outline} />
            <linearGradient id={`${id}-band`} x1="0.2" y1="0" x2="0.8" y2="1">
              {[0, 0.22, 0.48, 0.74, 1].map((o, i) => (
                <stop key={o} offset={o} style={{ stopColor: `var(--ss-phone-band-${i + 1})` }} />
              ))}
            </linearGradient>
            {band > 0 && (
              <linearGradient id={`${id}-button`}>
                {[2, 1, 4].map((shade, i) => (
                  <stop key={shade} offset={i * 0.25} style={{ stopColor: `var(--ss-phone-band-${shade})` }} />
                ))}
              </linearGradient>
            )}
            <linearGradient id={`${id}-clay`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--ss-phone-clay-top)' }} />
              <stop offset="1" style={{ stopColor: 'var(--ss-phone-clay-bottom)' }} />
            </linearGradient>
            {frame === 'outline' && (
              // Line art: a ring between 7 and 8pt out, cut from a mask so it is one hairline
              <mask id={`${id}-ring`} maskUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
                <path d={outline} fill="none" stroke="#fff" strokeWidth={pt(16)} />
                <path d={outline} fill="none" stroke="#000" strokeWidth={pt(16) - 2} />
              </mask>
            )}
          </defs>
          <g transform={`translate(${pt(edge)} ${pt(edge)})`} strokeLinejoin="round">
            {band > 0 &&
              (['left', 'right'] as const).map((side) => (
                <g key={side} fill={`url(#${id}-button)`} transform={side === 'right' ? `translate(${pt(SCREEN.w)}) scale(-1 1)` : undefined}>
                  {BUTTONS[side].map(([top, height]) => (
                    <rect key={top} x={-pt(edge + BUTTONS.reach)} y={pt(top)} width={pt(BUTTONS.reach * 2)} height={pt(height)} rx={pt(1)} />
                  ))}
                </g>
              ))}
            {frame === 'outline' ? (
              <>
                <rect x={-pt(9)} y={-pt(9)} width={pt(SCREEN.w + 18)} height={pt(SCREEN.h + 18)} mask={`url(#${id}-ring)`} style={{ fill: 'var(--ss-phone-line)' }} />
                <path d={outline} fill="none" strokeWidth="2" style={{ stroke: 'var(--ss-line, rgba(0, 0, 0, 0.06))' }} />
              </>
            ) : (
              bands!.map(([d, paint]) => (
                <use
                  key={d}
                  href={`#${edgeId}`}
                  fill="none"
                  strokeWidth={pt(d * 2)}
                  stroke={paint === 'band' || paint === 'clay' ? `url(#${id}-${paint})` : undefined}
                  style={paint === 'band' || paint === 'clay' ? undefined : { stroke: paint }}
                />
              ))
            )}
          </g>
        </svg>
      )}
      <div className="ss-phone__glass" style={{ padding: pt(glass), borderRadius: pt(SCREEN.r + glass) }}>
        <div
          className="ss-phone__window"
          style={{
            width: pt(SCREEN.w),
            height: pt(SCREEN.h),
            borderRadius: outline ? undefined : pt(SCREEN.r),
            clipPath: outline ? `path('${outline}')` : undefined,
          }}
        >
          <div
            className="ss-phone__screen"
            style={{ width: SCREEN.w, height: SCREEN.h, transform: `scale(${s})`, ['--ss-screen-r' as string]: `${SCREEN.r}px`, ...(wallpaper ? ({ background: wallpaper } as CSSProperties) : null) }}
          >
            {showStatus && <StatusBar time={time} ios={ios} minimal={fidelity === 'minimal'} />}
            {showIsland && <span className="ss-phone__island" />}
            <div className="ss-phone__content" data-status={showStatus || undefined}>
              {children}
            </div>
            {chrome && <span className="ss-phone__home" />}
          </div>
        </div>
      </div>
      {frame === 'photo' && (
        // The bezel image is 450 × 920pt with the screen at (24, 23): laid over
        // the body so its cut-out frames the screen exactly
        <span ref={photoRef} className="ss-phone__photo" style={{ left: pt(-8), top: pt(-7), width: pt(450), height: pt(920) }} />
      )}
    </div>
  )
}

// The status bar glyphs, taken from Apple's iOS 27 UI kit for Figma
// (Status bar, iPhone); phone.css holds their exact paths and sizes

export interface StatusBarProps {
  time?: string
  ios?: boolean
  minimal?: boolean
}

export function StatusBar({ time = '9:41', ios = true, minimal = false }: StatusBarProps) {
  return (
    <div className="ss-phone__status" data-ios={ios || undefined}>
      <span className="ss-phone__time">{minimal ? <span className="ss-phone__time-bar" /> : time}</span>
      <span className="ss-phone__glyphs">
        <Signal />
        <Wifi />
        <Battery />
      </span>
    </div>
  )
}

// CSS masks, not inline paths: those cost 2.6 KB per phone, and the home page draws 19
function Signal() {
  return <i aria-hidden className="ss-phone__glyph ss-phone__signal" />
}

function Wifi() {
  return <i aria-hidden className="ss-phone__glyph ss-phone__wifi" />
}

function Battery() {
  return <i aria-hidden className="ss-phone__glyph ss-phone__battery" />
}
