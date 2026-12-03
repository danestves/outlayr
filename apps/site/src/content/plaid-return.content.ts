import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const plaidReturn = {
    content: {
        body: t({
            en: "A bank sign-in finishes in the Outlayr app. Open it to finish linking your bank.",
            es: "El inicio de sesión del banco termina en la app de Outlayr. Ábrela para terminar de vincular tu banco.",
        }),
        meta: {
            description: t({
                en: "Finish linking your bank in the Outlayr app.",
                es: "Termina de vincular tu banco en la app de Outlayr.",
            }),
            title: t({ en: "Back to Outlayr", es: "De vuelta a Outlayr" }),
        },
        title: t({ en: "Back to the Outlayr app", es: "Vuelve a la app de Outlayr" }),
    },
    key: "plaid-return",
} satisfies Dictionary;

export default plaidReturn;
