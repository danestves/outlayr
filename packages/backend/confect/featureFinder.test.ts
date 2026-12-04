import { describe, expect, it } from "vite-plus/test";

import { findKnownFeature } from "./featureFinder";
import type { KnownFeature } from "./featureFinder";

// Written in the shape of real survey answers (typos, two-part wish and reason), never copied from them.
const requests: [string, KnownFeature | null][] = [
    ["Aprender más", null],
    ["Cuando registro una deuda poder poner el dia en que tengo que pagarla", "debtDueDate"],
    ["Ver aparte el saldo de mis cuentas y lo que me deben para saber cuanto tengo de verdad", null],
    ["Agregr las compras a crédito y ver cuanto pagué y cuanto debo aún", "installments"],
    ["Poder agregar contactos a las deudas y mandarles la cuenta por WhatsApp", null],
    ["que se pueda usar usdt como moneda para los que manejan exchanges", null],
    ["Cuentas de inversión con interés fijo para ver cómo crecen", null],
    ["Cambiar la fecha de una compra, porque las anoto todas hoy cuando me recuerdo", "entryDate"],
    ["Poner el porcentaje de interés en las deudas, como un crédito hipotecario", "debtInterest"],
    ["let my agents manage budgets and categories over MCP", null],
    ["Escaneé un gasto en la cuenta equivocada y quiero pasarlo a la correcta sin borrarlo", "entryAccount"],
    ["Editar la hora de cada transacción para verlas en el orden en que las hice", "entryTime"],
];

const paraphrases: [string, KnownFeature][] = [
    ["change the time of my transactions", "entryTime"],
    ["edit the date and time of an expense", "entryTime"],
    ["log a purchase I made yesterday", "entryDate"],
    ["move an expense to a different account", "entryAccount"],
    ["add an interest rate to my loans", "debtInterest"],
    ["set a due date to pay back a debt", "debtDueDate"],
    ["pagar en cuotas y ver cuánto me falta", "installments"],
    ["buy things in installments and see what is left to pay", "installments"],
];

const nearMisses = [
    "remind me at a set time to log my expenses",
    "recordatorio para pagar la deuda antes de la fecha",
    "move money from one account to another",
    "transferir dinero entre cuentas sin que cuente como gasto",
    "change the currency of an account",
    "track credit card purchases",
    "show interest earned on my savings account",
    "pagar la deuda a plazos con fecha límite",
    "save time when adding expenses",
    "export my transactions to a spreadsheet",
    "login with my bank account",
    "tener en cuenta los gastos que cambian cada mes",
    "set financial goals and pay them over time",
    "Change the currency of an account for future expenses",
    "Avísame antes de la fecha de pago del préstamo",
    "warn me before the due date of a debt",
    "Pagar la deuda en tres cuotas",
    "remind me to pay my installments",
    "remind me to pay the interest on my loan",
    "track interest on a loan paid in installments",
];

describe("findKnownFeature", () => {
    it.each(requests)("answers %s", (text, expected) => {
        expect(findKnownFeature(text)).toBe(expected);
    });

    it.each(paraphrases)("recognizes %s", (text, expected) => {
        expect(findKnownFeature(text)).toBe(expected);
    });

    it.each(nearMisses)("stays quiet on %s", (text) => {
        expect(findKnownFeature(text)).toBeNull();
    });
});
