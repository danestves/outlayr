import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { CONTAINER } from "@/lib/layout";

import thinking from "./thinking.webp";

export function Cant({ children }: { children?: ReactNode }) {
    const { cant } = useIntlayer("open");
    return (
        <section className={`${CONTAINER} py-24`}>
            <div className="op-cant">
                <img alt="" height={359} loading="lazy" src={thinking} width={380} />
                <div>
                    <h2 className="op-h2" data-reveal>
                        {cant.title}
                    </h2>
                    <div className="op-cant-copy" data-reveal>
                        {cant.body.map((paragraph) => (
                            <p key={paragraph.value}>{paragraph}</p>
                        ))}
                    </div>
                </div>
            </div>
            {children}
        </section>
    );
}
