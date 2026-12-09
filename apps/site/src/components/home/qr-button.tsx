import { DownloadQr } from "@/components/qr-code";
import { useIntlayer } from "@/lib/intlayer";

export function QrButton({ placement }: { placement: string }) {
    const { getApp } = useIntlayer("site");
    return (
        <button
            aria-haspopup="dialog"
            className="ld-qr"
            data-fields
            data-opens="get-app"
            data-placement={placement}
            data-track="get_app_qr_opened"
            type="button"
        >
            <span className="ld-qr-tile">
                <DownloadQr />
            </span>
            {getApp.scan}
        </button>
    );
}
