import type { ReactNode } from "react";

import iphoneBlack from "@/assets/devices/iphone-black.webp";
import iphoneSilver from "@/assets/devices/iphone-silver.webp";
import watch from "@/assets/devices/watch-ultra-black.webp";

import "./device-frame.css";

const BEZELS = {
    dark: { iphone: iphoneBlack, watch },
    light: { iphone: iphoneSilver, watch },
};

type Device = "iphone" | "watch";

function Bezel({ className = "", device, theme }: { className?: string; device: Device; theme: "dark" | "light" }) {
    const { height, src, width } = BEZELS[theme][device];
    return (
        <img
            alt=""
            aria-hidden="true"
            className={`ld-device__bezel ${className}`}
            decoding="async"
            draggable={false}
            height={height}
            loading="lazy"
            src={src}
            width={width}
        />
    );
}

/** Follows the visitor's theme unless it is given one. */
export function DeviceFrame({
    children,
    className = "",
    device,
    theme,
}: {
    children: ReactNode;
    className?: string;
    device: Device;
    theme?: "dark" | "light";
}) {
    return (
        <div className={`ld-device ${className}`} data-device={device}>
            <div className="ld-device__screen">{children}</div>
            {theme ? (
                <Bezel device={device} theme={theme} />
            ) : (
                <>
                    <Bezel className="light-only" device={device} theme="light" />
                    <Bezel className="dark-only" device={device} theme="dark" />
                </>
            )}
        </div>
    );
}
