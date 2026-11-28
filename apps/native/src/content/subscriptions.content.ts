import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const subscriptions = {
    content: {
        "subscriptions.next": t({
            en: "next {date}",
            de: "nächstes Mal {date}",
            es: "próximo {date}",
            fr: "prochain {date}",
            pt: "próximo {date}",
            "pt-PT": "próximo {date}",
        }),
        "subscriptions.sheet.title": t({
            en: "Track these?",
            de: "Diese verfolgen?",
            es: "¿Seguir estos?",
            fr: "Suivre ceux-ci ?",
            pt: "Acompanhar estes?",
            "pt-PT": "Acompanhar estes?",
        }),
        "subscriptions.sheet.track": t({
            en: "Track {count}",
            de: "{count} verfolgen",
            es: "Seguir {count}",
            fr: "Suivre {count}",
            pt: "Acompanhar {count}",
            "pt-PT": "Acompanhar {count}",
        }),
        "subscriptions.upFrom": t({
            en: "up from {amount}",
            de: "vorher {amount}",
            es: "antes {amount}",
            fr: "au lieu de {amount}",
            pt: "antes {amount}",
            "pt-PT": "antes {amount}",
        }),
    },
    key: "subscriptions" as const,
} satisfies Dictionary;

export default subscriptions;
