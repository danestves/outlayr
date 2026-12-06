export type CodeTokenKind = "fn" | "kw" | "str" | null;

export interface CodeToken {
    kind: CodeTokenKind;
    text: string;
}

const KEYWORDS = new Set([
    "async",
    "await",
    "const",
    "else",
    "export",
    "false",
    "from",
    "function",
    "if",
    "import",
    "let",
    "null",
    "return",
    "true",
    "undefined",
    "void",
]);

const TOKEN = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)/g;

// Deliberately small: it only has to colour the one file the home page shows.
export function tokenize(line: string): CodeToken[] {
    const tokens: CodeToken[] = [];
    let last = 0;
    const push = (kind: CodeTokenKind, text: string) => {
        const previous = tokens.at(-1);
        if (previous && previous.kind === kind) {
            previous.text += text;
            return;
        }
        tokens.push({ kind, text });
    };
    for (const match of line.matchAll(TOKEN)) {
        const [text, string, call, word] = match;
        push(null, line.slice(last, match.index));
        if (string) {
            push("str", text);
        } else if (call && !KEYWORDS.has(call)) {
            push("fn", text);
        } else {
            push(KEYWORDS.has(call ?? word ?? "") ? "kw" : null, text);
        }
        last = match.index + text.length;
    }
    push(null, line.slice(last));
    return tokens.filter((token) => token.text);
}
