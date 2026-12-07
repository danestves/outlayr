import * as Schema from "effect/Schema";

export const ImportApp = Schema.Literals(["moneyManager", "rial", "tuCaja", "bluecoins", "moneyPro"]);
export type ImportApp = typeof ImportApp.Type;
