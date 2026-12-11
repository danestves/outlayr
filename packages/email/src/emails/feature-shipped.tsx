import type { Language } from "../language";
import { Note, renderEmail } from "../note";

interface FeatureShippedEmailProps {
    email: string;
    language: Language;
    note?: string;
    wish: string;
}

interface FeatureShippedCopy {
    after: string;
    asked: string;
    footer: (email: string) => string;
    lead: string;
    preview: string;
    subject: string;
}

const COPY = {
    en: {
        after: "Thanks for telling us. Reply to this email if it isn't what you had in mind.",
        asked: "You asked",
        footer: (email) =>
            `Sent to ${email} because you asked to hear when this shipped. Questions? Write to support@tryoutlayr.com.`,
        lead: "You asked for something in Outlayr, and it's out now. Update the app to try it.",
        preview: "It's in the latest version of the app.",
        subject: "What you asked for is in Outlayr",
    },
    de: {
        after: "Danke, dass du es uns gesagt hast. Antworte auf diese E-Mail, wenn es nicht das ist, was du dir vorgestellt hast.",
        asked: "Dein Wunsch",
        footer: (email) =>
            `Gesendet an ${email}, weil du benachrichtigt werden wolltest, sobald es da ist. Fragen? Schreib an support@tryoutlayr.com.`,
        lead: "Du hast dir etwas für Outlayr gewünscht, und jetzt ist es da. Aktualisiere die App, um es auszuprobieren.",
        preview: "Er ist in der neuesten Version der App.",
        subject: "Dein Wunsch ist jetzt in Outlayr",
    },
    es: {
        after: "Gracias por escribirnos. Responde a este correo si no es lo que tenías en mente.",
        asked: "Pediste",
        footer: (email) =>
            `Enviado a ${email} porque pediste que te avisáramos cuando saliera. ¿Dudas? Escribe a support@tryoutlayr.com.`,
        lead: "Nos pediste algo para Outlayr y ya está disponible. Actualiza la app para probarlo.",
        preview: "Está en la última versión de la app.",
        subject: "Lo que pediste ya está en Outlayr",
    },
    fr: {
        after: "Merci de nous l'avoir dit. Répondez à cet e-mail si ce n'est pas ce que vous aviez en tête.",
        asked: "Votre demande",
        footer: (email) =>
            `Envoyé à ${email} parce que vous avez demandé à être prévenu de sa sortie. Des questions\u00A0? Écrivez à support@tryoutlayr.com.`,
        lead: "Vous nous avez demandé quelque chose pour Outlayr, et c'est disponible. Mettez l'app à jour pour l'essayer.",
        preview: "C'est dans la dernière version de l'app.",
        subject: "Ce que vous avez demandé est dans Outlayr",
    },
    pt: {
        after: "Obrigado por nos contar. Responda este e-mail se não for o que você imaginava.",
        asked: "Seu pedido",
        footer: (email) =>
            `Enviado para ${email} porque você pediu para saber quando isso saísse. Dúvidas? Escreva para support@tryoutlayr.com.`,
        lead: "Você pediu algo para o Outlayr, e já está disponível. Atualize o app para experimentar.",
        preview: "Está na versão mais recente do app.",
        subject: "O que você pediu já está no Outlayr",
    },
} satisfies Record<Language, FeatureShippedCopy>;

export default function FeatureShippedEmail({ email, language, note, wish }: FeatureShippedEmailProps) {
    const copy = COPY[language];
    return (
        <Note
            after={copy.after}
            facts={[[copy.asked, wish]]}
            footer={copy.footer(email)}
            language={language}
            lead={note === undefined ? [copy.lead] : [copy.lead, note]}
            preview={copy.preview}
            sections={[]}
        />
    );
}

FeatureShippedEmail.PreviewProps = {
    email: "ana@example.com",
    language: "en",
    note: "Open an entry and choose Move to another account.",
    wish: "move an entry to another account",
} satisfies FeatureShippedEmailProps;

export const featureShippedEmail = (props: FeatureShippedEmailProps) =>
    renderEmail(COPY[props.language].subject, <FeatureShippedEmail {...props} />);
