import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const subscriptions = {
    content: {
        "subscriptions.failedBody": t({
            en: "Nothing was lost. Try again in a moment.",
            de: "Nichts ging verloren. Versuch es gleich noch einmal.",
            es: "No se perdió nada. Inténtalo de nuevo en un momento.",
            fr: "Rien n'est perdu. Réessayez dans un instant.",
            pt: "Nada se perdeu. Tente de novo em instantes.",
            "pt-PT": "Nada se perdeu. Tente novamente dentro de instantes.",
        }),
        "subscriptions.failedTitle": t({
            en: "Couldn't save that",
            de: "Speichern fehlgeschlagen",
            es: "No se pudo guardar",
            fr: "Impossible d'enregistrer",
            pt: "Não foi possível salvar",
            "pt-PT": "Não foi possível guardar",
        }),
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
