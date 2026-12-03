import * as Schema from "effect/Schema";

export const ImportApp = Schema.Literals(["moneyManager", "rial", "tuCaja"]);
export type ImportApp = typeof ImportApp.Type;
