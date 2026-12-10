import { globSync, readFileSync } from "node:fs";

import { expect, it } from "vite-plus/test";

const COMPONENTS = "node_modules/panelui-web/dist/components";
const sourceLine = (name: string) => `panelui-web/dist/components/${name}/index.js`;

it("gives exactly the panelui-web components the app imports an @source line in index.css", () => {
    const css = readFileSync("src/index.css", "utf-8");
    const used = new Set(
        globSync("src/**/*.{ts,tsx}").flatMap((file) =>
            [...readFileSync(file, "utf-8").matchAll(/from ['"]panelui-web\/([\w-]+)['"]/g)].flatMap(
                (match) => match[1] ?? []
            )
        )
    );
    // Components import each other (exchange renders scroll-area), and Tailwind only scans the files listed.
    for (const name of used) {
        for (const file of globSync(`${COMPONENTS}/${name}/*.js`)) {
            for (const [, dependency] of readFileSync(file, "utf-8").matchAll(/from ['"]\.\.\/([\w-]+)\/[^'"]+['"]/g)) {
                if (dependency) {
                    used.add(dependency);
                }
            }
        }
    }
    const listed = [...css.matchAll(/panelui-web\/dist\/components\/([\w-]+)\/index\.js/g)].flatMap(
        (match) => match[1] ?? []
    );
    expect([...used].filter((name) => !css.includes(sourceLine(name)))).toEqual([]);
    expect(listed.filter((name) => !used.has(name))).toEqual([]);
});
