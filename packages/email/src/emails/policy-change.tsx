import type { ReactNode } from "react";

import { formatDate } from "../language";
import type { Language } from "../language";
import { Note, renderEmail } from "../note";
import type { NoteItem, NoteSection } from "../note";

export type { NoteItem } from "../note";

export type LegalDocument = "privacy" | "terms";

export interface NoticeFraming {
    aside?: Omit<NoteSection, "link">;
    lead: readonly string[];
    optional?: boolean;
    preview: string;
    subject: string;
}

interface PolicyChangeEmailProps {
    documents: readonly { changes: readonly NoteItem[]; document: LegalDocument }[];
    effectiveAtMs: number;
    email: string;
    framing?: NoticeFraming;
    language: Language;
    timeZone?: string;
}

interface Announcement {
    subject: string;
}

interface DocumentAnnouncement extends Announcement {
    intro: string;
}

interface PolicyChangeCopy {
    after: string;
    both: Announcement;
    documents: Record<LegalDocument, DocumentAnnouncement>;
    footer: (email: string) => string;
    keepUsing: string;
    link: Record<LegalDocument, string>;
    preview: string;
    reply: string;
    takesEffect: (date: string) => ReactNode;
}

const COPY = {
    en: {
        after: "There's nothing you need to do. You can export your data or delete your account at any time in Settings.",
        both: {
            subject: "Updates to our Privacy Policy and Terms of Use",
        },
        documents: {
            privacy: {
                intro: "What changed in the Privacy Policy:",
                subject: "Updates to our Privacy Policy",
            },
            terms: {
                intro: "What changed in the Terms of Use:",
                subject: "Updates to our Terms of Use",
            },
        },
        footer: (email) => `A service notice sent to ${email} and every other Outlayr account.`,
        keepUsing:
            "If you keep using Outlayr from that day on, the changes apply to you. If you don't agree, cancel any subscription and delete your account.",
        link: { privacy: "Read the Privacy Policy", terms: "Read the Terms of Use" },
        preview: "What changed, and from when.",
        reply: "Questions? Reply to this email.",
        takesEffect: (date) => (
            <>
                These changes take effect on <strong>{date}</strong>.
            </>
        ),
    },
    de: {
        after: "Du musst nichts tun. Du kannst jederzeit in den Einstellungen deine Daten exportieren oder dein Konto löschen.",
        both: {
            subject: "Änderungen an unserer Datenschutzerklärung und unseren Nutzungsbedingungen",
        },
        documents: {
            privacy: {
                intro: "Was sich in der Datenschutzerklärung geändert hat:",
                subject: "Änderungen an unserer Datenschutzerklärung",
            },
            terms: {
                intro: "Was sich in den Nutzungsbedingungen geändert hat:",
                subject: "Änderungen an unseren Nutzungsbedingungen",
            },
        },
        footer: (email) => `Ein Servicehinweis, gesendet an ${email} und an alle anderen Outlayr-Konten.`,
        keepUsing:
            "Wenn du Outlayr ab diesem Tag weiter nutzt, gelten die Änderungen für dich. Wenn du nicht einverstanden bist, kündige jedes Abo und lösche dein Konto.",
        link: { privacy: "Datenschutzerklärung lesen", terms: "Nutzungsbedingungen lesen" },
        preview: "Was sich geändert hat und ab wann.",
        reply: "Fragen? Antworte auf diese E-Mail.",
        takesEffect: (date) => (
            <>
                Diese Änderungen gelten ab dem <strong>{date}</strong>.
            </>
        ),
    },
    es: {
        after: "No tienes que hacer nada. Puedes exportar tus datos o eliminar tu cuenta cuando quieras en Configuración.",
        both: {
            subject: "Cambios en nuestra Política de privacidad y nuestros Términos de uso",
        },
        documents: {
            privacy: {
                intro: "Qué cambió en la Política de privacidad:",
                subject: "Cambios en nuestra Política de privacidad",
            },
            terms: {
                intro: "Qué cambió en los Términos de uso:",
                subject: "Cambios en nuestros Términos de uso",
            },
        },
        footer: (email) => `Aviso de servicio enviado a ${email} y a todas las cuentas de Outlayr.`,
        keepUsing:
            "Si sigues usando Outlayr desde ese día, los cambios aplican para ti. Si no estás de acuerdo, cancela cualquier suscripción y elimina tu cuenta.",
        link: { privacy: "Leer la Política de privacidad", terms: "Leer los Términos de uso" },
        preview: "Qué cambió y desde cuándo.",
        reply: "¿Preguntas? Responde a este correo.",
        takesEffect: (date) => (
            <>
                Estos cambios entran en vigencia el <strong>{date}</strong>.
            </>
        ),
    },
    fr: {
        after: "Vous n'avez rien à faire. Vous pouvez exporter vos données ou supprimer votre compte à tout moment dans Réglages.",
        both: {
            subject: "Mise à jour de notre politique de confidentialité et de nos conditions d'utilisation",
        },
        documents: {
            privacy: {
                intro: "Ce qui a changé dans la politique de confidentialité :",
                subject: "Mise à jour de notre politique de confidentialité",
            },
            terms: {
                intro: "Ce qui a changé dans les conditions d'utilisation :",
                subject: "Mise à jour de nos conditions d'utilisation",
            },
        },
        footer: (email) => `Avis de service envoyé à ${email} et à tous les comptes Outlayr.`,
        keepUsing:
            "Si vous continuez à utiliser Outlayr à partir de ce jour, les changements s'appliquent à vous. Si vous ne les acceptez pas, résiliez tout abonnement et supprimez votre compte.",
        link: {
            privacy: "Lire la politique de confidentialité",
            terms: "Lire les conditions d'utilisation",
        },
        preview: "Ce qui a changé, et à partir de quand.",
        reply: "Des questions ? Répondez à cet e-mail.",
        takesEffect: (date) => (
            <>
                Ces changements prennent effet le <strong>{date}</strong>.
            </>
        ),
    },
    pt: {
        after: "Você não precisa fazer nada. Pode exportar seus dados ou apagar sua conta quando quiser em Ajustes.",
        both: {
            subject: "Mudanças na nossa Política de Privacidade e nos nossos Termos de Uso",
        },
        documents: {
            privacy: {
                intro: "O que mudou na Política de Privacidade:",
                subject: "Mudanças na nossa Política de Privacidade",
            },
            terms: {
                intro: "O que mudou nos Termos de Uso:",
                subject: "Mudanças nos nossos Termos de Uso",
            },
        },
        footer: (email) => `Aviso de serviço enviado para ${email} e todas as contas do Outlayr.`,
        keepUsing:
            "Se você continuar usando o Outlayr a partir desse dia, as mudanças valem para você. Se não concordar, cancele qualquer assinatura e apague sua conta.",
        link: { privacy: "Ler a Política de Privacidade", terms: "Ler os Termos de Uso" },
        preview: "O que mudou e a partir de quando.",
        reply: "Dúvidas? Responda a este e-mail.",
        takesEffect: (date) => (
            <>
                Essas mudanças entram em vigor em <strong>{date}</strong>.
            </>
        ),
    },
} satisfies Record<Language, PolicyChangeCopy>;

const documentUrl = (document: LegalDocument, language: Language) =>
    `https://tryoutlayr.com${language === "en" ? "" : `/${language}`}/${document}`;

const announcement = (copy: PolicyChangeCopy, documents: PolicyChangeEmailProps["documents"]) =>
    documents.length === 1 && documents[0] ? copy.documents[documents[0].document] : copy.both;

export default function PolicyChangeEmail({
    documents,
    effectiveAtMs,
    email,
    framing,
    language,
    timeZone,
}: PolicyChangeEmailProps) {
    const copy = COPY[language];
    const date = formatDate(effectiveAtMs, language, timeZone);
    return (
        <Note
            after={[copy.after, ...(framing?.optional ? [] : [copy.keepUsing]), copy.reply].join(" ")}
            facts={[]}
            footer={copy.footer(email)}
            heading={framing?.subject ?? announcement(copy, documents).subject}
            language={language}
            lead={[...(framing?.lead ?? []), copy.takesEffect(date)]}
            preview={framing?.preview ?? copy.preview}
            sections={[
                ...(framing?.aside ? [framing.aside] : []),
                ...documents.map(({ changes, document }) => ({
                    intro: copy.documents[document].intro,
                    items: changes,
                    link: { href: documentUrl(document, language), label: copy.link[document] },
                })),
            ]}
        />
    );
}

PolicyChangeEmail.PreviewProps = {
    documents: [
        {
            changes: [
                {
                    detail: "A new service provider that helps our emails reach your inbox.",
                    label: "Postmastery",
                },
                { detail: "Send new entries to a URL you choose. Off unless you turn it on.", label: "Webhooks" },
            ],
            document: "privacy",
        },
        { changes: [{ detail: "Up to 12 a year, no cash value.", label: "Invites" }], document: "terms" },
    ],
    effectiveAtMs: Date.UTC(2026, 11, 16),
    email: "ana@example.com",
    language: "en",
} satisfies PolicyChangeEmailProps;

export const policyChangeEmail = (props: PolicyChangeEmailProps) =>
    renderEmail(
        props.framing?.subject ?? announcement(COPY[props.language], props.documents).subject,
        <PolicyChangeEmail {...props} />
    );
