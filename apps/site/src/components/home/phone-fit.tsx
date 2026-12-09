import type { ReactNode } from "react";

import { Phone } from "@/stageshow/phone";

import "@/stageshow/phone.css";

const PHONE_WIDTH = 428;

export function PhoneFit({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
    return (
        <div className="ld-phone-fit">
            <Phone dark={dark} frame="pro" island={false} width={PHONE_WIDTH}>
                {children}
            </Phone>
        </div>
    );
}
