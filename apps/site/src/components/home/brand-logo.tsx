import LOGO_COLORS from "@/components/app-ui/logos.json";

import { withAlpha } from "../../../../native/src/theme/shade";

const COLORS = new Map<string, string | null>(Object.entries(LOGO_COLORS));
const NEUTRAL_RING = "#17150f";
const RING_ALPHA = 0.2;

interface BrandLogoProps {
    domain?: string;
    fallback?: string;
    radius?: number;
    size?: number;
    tint?: string;
}

// Same file and ring as the app replicas' CategoryIconTile, without needing the replica canvas context.
export function BrandLogo({ domain, fallback = "", radius = 10, size = 32, tint = "#e6e0d5" }: BrandLogoProps) {
    if (!domain) {
        return (
            <span className="ld-glyph" style={{ background: tint, borderRadius: radius, height: size, width: size }}>
                {fallback}
            </span>
        );
    }
    const ring = withAlpha(COLORS.get(domain) ?? NEUTRAL_RING, RING_ALPHA);
    return (
        <span className="ld-logo" style={{ borderRadius: radius, height: size, width: size }}>
            <img alt="" height={size} loading="lazy" src={`/media/logos/${domain}.webp`} width={size} />
            <span style={{ borderColor: ring, borderRadius: radius }} />
        </span>
    );
}
