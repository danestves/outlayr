import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const dashboardRecapOffer = {
    content: {
        footer: {
            cta: t({
                en: "See Pro yearly",
                de: "Pro jährlich ansehen",
                es: "Ver Pro anual",
                fr: "Voir Pro annuel",
                pt: "Ver Pro anual",
                it: "Vedi Pro annuale",
                nl: "Bekijk Pro jaarlijks",
                ja: "Pro年額を見る",
                ko: "Pro 연간 보기",
            }),
            fallback: insert(
                t({
                    en: "You logged {{entries}} entries on {{days}} days. Pro is {{perMonth}} a month.",
                    de: "Du hast {{entries}} Einträge an {{days}} Tagen erfasst. Pro kostet {{perMonth}} pro Monat.",
                    es: "Hiciste {{entries}} registros en {{days}} días. Pro cuesta {{perMonth}} al mes.",
                    fr: "Vous avez saisi {{entries}} opérations sur {{days}} jours. Pro coûte {{perMonth}} par mois.",
                    pt: "Você fez {{entries}} lançamentos em {{days}} dias. O Pro custa {{perMonth}} por mês.",
                    it: "Hai registrato {{entries}} movimenti in {{days}} giorni. Pro costa {{perMonth}} al mese.",
                    nl: "Je hebt {{entries}} transacties op {{days}} dagen vastgelegd. Pro kost {{perMonth}} per maand.",
                    ja: "{{days}}日で{{entries}}件記録しました。Proは月{{perMonth}}です。",
                    ko: "{{days}}일 동안 {{entries}}건을 기록했어요. Pro는 월 {{perMonth}}예요.",
                })
            ),
            kept: insert(
                t({
                    en: "You kept {{kept}} in {{month}}. Pro is {{perMonth}} a month.",
                    de: "Du hast {{kept}} im {{month}} behalten. Pro kostet {{perMonth}} pro Monat.",
                    es: "Conservaste {{kept}} en {{month}}. Pro cuesta {{perMonth}} al mes.",
                    fr: "Vous avez gardé {{kept}} en {{month}}. Pro coûte {{perMonth}} par mois.",
                    pt: "Você guardou {{kept}} em {{month}}. O Pro custa {{perMonth}} por mês.",
                    it: "Hai conservato {{kept}} a {{month}}. Pro costa {{perMonth}} al mese.",
                    nl: "Je hield {{kept}} over in {{month}}. Pro kost {{perMonth}} per maand.",
                    ja: "{{month}}は{{kept}}残りました。Proは月{{perMonth}}です。",
                    ko: "{{month}}에 {{kept}}을 남겼어요. Pro는 월 {{perMonth}}예요.",
                })
            ),
            notNow: t({
                en: "Not now",
                de: "Nicht jetzt",
                es: "Ahora no",
                fr: "Pas maintenant",
                pt: "Agora não",
                it: "Non ora",
                nl: "Niet nu",
                ja: "今はしない",
                ko: "나중에",
            }),
            pitch: t({
                en: "Pro removes the free plan limits.",
                de: "Pro hebt die Grenzen des Gratis-Plans auf.",
                es: "Pro elimina los límites del plan gratis.",
                fr: "Pro lève les limites de la formule gratuite.",
                pt: "O Pro tira os limites do plano grátis.",
                it: "Pro elimina i limiti del piano gratuito.",
                nl: "Pro haalt de limieten van het gratis plan weg.",
                ja: "Proなら無料プランの制限がなくなります。",
                ko: "Pro에서는 무료 플랜의 제한이 없어져요.",
            }),
        },
        row: {
            dismiss: t({
                en: "Dismiss for this month",
                de: "Für diesen Monat ausblenden",
                es: "Ocultar por este mes",
                fr: "Masquer pour ce mois",
                pt: "Ocultar neste mês",
                it: "Nascondi per questo mese",
                nl: "Verbergen voor deze maand",
                ja: "今月は表示しない",
                ko: "이번 달에는 숨기기",
            }),
            see: t({
                en: "See recap",
                de: "Rückblick ansehen",
                es: "Ver resumen",
                fr: "Voir le récapitulatif",
                pt: "Ver resumo",
                it: "Vedi riepilogo",
                nl: "Bekijk terugblik",
                ja: "まとめを見る",
                ko: "요약 보기",
            }),
            summary: insert(
                t({
                    en: "{{spent}} spent, {{entries}} entries on {{days}} days",
                    de: "{{spent}} ausgegeben, {{entries}} Einträge an {{days}} Tagen",
                    es: "{{spent}} gastados, {{entries}} registros en {{days}} días",
                    fr: "{{spent}} dépensés, {{entries}} opérations sur {{days}} jours",
                    pt: "{{spent}} gastos, {{entries}} lançamentos em {{days}} dias",
                    it: "{{spent}} spesi, {{entries}} movimenti in {{days}} giorni",
                    nl: "{{spent}} uitgegeven, {{entries}} transacties op {{days}} dagen",
                    ja: "{{spent}}の支出、{{days}}日で{{entries}}件",
                    ko: "{{spent}} 지출, {{days}}일 동안 {{entries}}건",
                })
            ),
            title: insert(
                t({
                    en: "{{month}} recap is ready",
                    de: "Rückblick {{month}} ist bereit",
                    es: "El resumen de {{month}} está listo",
                    fr: "Le récapitulatif de {{month}} est prêt",
                    pt: "O resumo de {{month}} está pronto",
                    it: "Il riepilogo di {{month}} è pronto",
                    nl: "Terugblik op {{month}} staat klaar",
                    ja: "{{month}}のまとめができました",
                    ko: "{{month}} 요약이 준비됐어요",
                })
            ),
        },
    },
    key: "dashboard-recap-offer" as const,
} satisfies Dictionary;

export default dashboardRecapOffer;
