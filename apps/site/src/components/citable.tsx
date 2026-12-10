import { useCopy, useLocale } from "@/lib/copy";
import { usPrices } from "@/lib/pro-prices";

export function Citable({ className }: { className: string }) {
    const { citable } = useCopy("site");
    const { locale } = useLocale();
    return (
        <p className={className} data-reveal>
            {citable(usPrices(locale))}
        </p>
    );
}
