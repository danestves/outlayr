import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";

const index = readFileSync("docs/README.md", "utf-8");
const missing = globSync("docs/{internals,operations}/**/*.md").filter(
    (file) => !index.includes(`(./${file.slice("docs/".length)})`)
);
if (missing.length > 0) {
    console.error(`List these in docs/README.md:\n${missing.join("\n")}`);
    process.exitCode = 1;
}
const notMarkdown = globSync("docs/**/*", { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith(".md"))
    .map((entry) => `${entry.parentPath}/${entry.name}`);
if (notMarkdown.length > 0) {
    console.error(`docs/ is markdown only; put screenshots, data and proof in the PR:\n${notMarkdown.join("\n")}`);
    process.exitCode = 1;
}

const SECTION_REF =
    /((?:docs\/(?:[\w.-]+\/)*)?[\w-]+\.md)`? ?§ ?(\d+(?:\.\d+)*)|§ ?(\d+(?:\.\d+)*) of `?(docs\/[\w./-]+\.md)/gu;
const sections = (cited) => {
    const path = cited.startsWith("docs/")
        ? cited
        : ["internals", "operations"].map((dir) => `docs/${dir}/${cited}`).find((file) => existsSync(file));
    return path === undefined || !existsSync(path)
        ? null
        : new Set([...readFileSync(path, "utf-8").matchAll(/^#{2,} (\d+(?:\.\d+)*)[.\s]/gmu)].map((match) => match[1]));
};
let grep = "";
try {
    grep = execFileSync("git", ["grep", "-nE", "§ ?[0-9]", "--", ":!*.md"], { encoding: "utf-8" });
} catch (error) {
    // git grep exits 1 when nothing matches.
    if (error.status !== 1) {
        throw error;
    }
}
const dangling = grep.split("\n").flatMap((line) =>
    [...line.matchAll(SECTION_REF)]
        .map((match) => ({ doc: match[1] ?? match[4], section: match[2] ?? match[3] }))
        .filter(({ doc, section }) => !sections(doc)?.has(section))
        .map(({ doc, section }) => `${line.split(":").slice(0, 2).join(":")} cites ${doc} §${section}`)
);
if (dangling.length > 0) {
    console.error(
        `These cite a docs section that does not exist; point at the code or fix the number:\n${dangling.join("\n")}`
    );
    process.exitCode = 1;
}
