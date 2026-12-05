import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Csv01Icon from "@hugeicons/core-free-icons/Csv01Icon";
import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
import FolderZipIcon from "@hugeicons/core-free-icons/FolderZipIcon";
import Share03Icon from "@hugeicons/core-free-icons/Share03Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { CSV_HEADER } from "@outlayr/money/transaction-csv";
import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import { AppSheet, Header, Mono, ScreenStage, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";
import { count } from "./timing";

export function ExportScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { play, ref } = useScreenPlay();
    const total = count(1284, locale);

    return (
        <AppScreen fit label={copy.export.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <Header back title={copy.export.title.value} />
                <div className="ld-fy-body" style={{ top: 116 }}>
                    <div className="ld-fy-export-hero ld-fy-rise" style={{ animationDelay: "0.1s" }}>
                        <Mono>{copy.export.ready.value}</Mono>
                        <span className="ld-fy-export-count">{total}</span>
                        <span className="ld-fy-export-note">{copy.export.transactions.value}</span>
                    </div>

                    <div className="ld-fy-primary ld-fy-rise" style={{ animationDelay: "0.3s" }}>
                        {copy.export.exportCsv.value}
                    </div>
                    <div className="ld-fy-hint ld-fy-rise" style={{ animationDelay: "0.4s" }}>
                        {copy.export.columnsHint.value}
                    </div>

                    <div className="ld-fy-section-row ld-fy-rise" style={{ animationDelay: "0.55s" }}>
                        <span className="ld-fy-section-row__title">{copy.export.fullArchive.value}</span>
                    </div>
                    <div className="ld-fy-setting-row ld-fy-rise" style={{ animationDelay: "0.62s" }}>
                        <span className="ld-fy-setting-row__tile">
                            <HugeiconsIcon icon={FolderZipIcon} size={19} strokeWidth={1.9} />
                        </span>
                        <span className="ld-fy-setting-row__title">
                            {copy.export.fullArchiveRow.value}
                            <span className="ld-fy-setting-row__note">{copy.export.fullArchiveNote.value}</span>
                        </span>
                    </div>

                    <div className="ld-fy-section-row ld-fy-rise" style={{ animationDelay: "0.78s" }}>
                        <span className="ld-fy-section-row__title">{copy.export.csvColumns.value}</span>
                    </div>
                    <div className="ld-fy-columns ld-fy-rise" style={{ animationDelay: "0.85s" }}>
                        {CSV_HEADER.map((column) => (
                            <span className="ld-fy-columns__item" key={column}>
                                {column}
                            </span>
                        ))}
                    </div>
                </div>

                <AppSheet delay="1.1s" title={copy.export.sheetTitle.value} top={350}>
                    <div className="ld-fy-file-card ld-fy-rise" style={{ animationDelay: "1.55s" }}>
                        <span className="ld-fy-file-card__icon">
                            <HugeiconsIcon icon={Csv01Icon} size={26} strokeWidth={1.8} />
                        </span>
                        <span className="ld-fy-file-card__text">
                            {copy.export.fileName.value}
                            <span className="ld-fy-file-card__note">{copy.export.fileMeta({ count: total })}</span>
                        </span>
                        <span className="ld-fy-file-card__size">184 KB</span>
                    </div>

                    <div className="ld-fy-share-actions ld-fy-rise" style={{ animationDelay: "1.7s" }}>
                        <div className="ld-fy-share-action">
                            <span className="ld-fy-share-action__icon">
                                <HugeiconsIcon icon={Download01Icon} size={19} strokeWidth={1.9} />
                            </span>
                            {copy.export.saveToFiles.value}
                        </div>
                        <div className="ld-fy-share-action">
                            <span className="ld-fy-share-action__icon">
                                <HugeiconsIcon icon={Share03Icon} size={19} strokeWidth={1.9} />
                            </span>
                            {copy.export.share.value}
                        </div>
                    </div>

                    <div className="ld-fy-sheet-note ld-fy-rise" style={{ animationDelay: "1.85s" }}>
                        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={15} strokeWidth={2} />
                        {copy.export.fileNote.value}
                    </div>
                </AppSheet>
            </ScreenStage>
        </AppScreen>
    );
}
