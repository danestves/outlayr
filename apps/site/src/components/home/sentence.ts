export type TokenKind = "amount" | "key" | "mute";

export interface Token {
    kind?: TokenKind;
    text: string;
}

export interface ShownToken extends Token {
    on: boolean;
}

const PART = /\{([akm]):([^}]*)\}|([^{]+)/g;

function kindOf(mark: string | undefined): TokenKind {
    if (mark === "a") {
        return "amount";
    }
    return mark === "k" ? "key" : "mute";
}

// Content writes a sentence as "Spent {a:€23.47}{m: at }{k:Mercadona}" so each locale keeps its own word order.
export function tokensOf(sentence: string): Token[] {
    return Array.from(sentence.matchAll(PART), ([, mark, marked, plain]) =>
        plain === undefined ? { kind: kindOf(mark), text: marked ?? "" } : { text: plain }
    );
}

export function lengthOf(tokens: readonly Token[]) {
    return tokens.reduce((total, token) => total + token.text.length, 0);
}

export function reveal(tokens: readonly Token[], count: number, tagged: boolean): ShownToken[] {
    let left = count;
    return tokens.map((token) => {
        const text = token.text.slice(0, Math.max(0, Math.min(token.text.length, left)));
        left -= token.text.length;
        return { ...token, on: tagged && (token.kind === "key" || token.kind === "amount"), text };
    });
}
