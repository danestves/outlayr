import { useIntlayer } from "@/lib/intlayer";

import { Icon } from "./icon";
import { DownloadQr } from "./qr-code";
import { StoreBadges } from "./store-badges";

export function GetAppDialog() {
    const { getApp } = useIntlayer("site");
    return (
        <dialog
            aria-describedby="get-app-line"
            aria-labelledby="get-app-title"
            className="modal modal-box get-app"
            data-dialog="get-app"
        >
            <div className="get-app-qr">
                <DownloadQr label={getApp.qr} />
            </div>
            <h2 className="get-app-title" id="get-app-title">
                {getApp.title}
            </h2>
            <p className="get-app-line" id="get-app-line">
                {getApp.line}
            </p>
            <div className="mt-6 flex justify-center">
                <StoreBadges placement="dialog" size="sm" />
            </div>
            <button aria-label={getApp.close} className="get-app-close" data-close type="button">
                <Icon name="x" />
            </button>
        </dialog>
    );
}
