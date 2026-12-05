import type { ReactNode } from "react";

import "./device-frame.css";

const DEVICES = {
    iphone: {
        finish: {
            black: "/media/devices/iphone-black.webp",
            silver: "/media/devices/iphone-silver.webp",
        },
        height: 1469,
        width: 720,
    },
    watch: {
        finish: {
            black: "/media/devices/watch-ultra-black.webp",
            natural: "/media/devices/watch-ultra-natural.webp",
        },
        height: 728,
        width: 480,
    },
} as const;

type DeviceKind = keyof typeof DEVICES;
type DeviceFinish = "black" | "silver" | "natural";

interface DeviceFrameProps {
    children: ReactNode;
    className?: string;
    device: DeviceKind;
    finish?: DeviceFinish;
}

export function DeviceFrame({ children, className, device, finish = "black" }: DeviceFrameProps) {
    const frame = DEVICES[device];
    const finishes: Partial<Record<DeviceFinish, string>> = frame.finish;
    const src = finishes[finish] ?? frame.finish.black;
    return (
        <div className={`ld-device${className ? ` ${className}` : ""}`} data-device={device}>
            <div className="ld-device__screen">{children}</div>
            <img
                alt=""
                aria-hidden="true"
                className="ld-device__bezel"
                decoding="async"
                draggable={false}
                height={frame.height}
                src={src}
                width={frame.width}
            />
        </div>
    );
}
