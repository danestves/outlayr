const pages = new Map<string, Promise<string>>();

async function read(url: string) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
    }
    return response.text();
}

export const siteTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** The HTML of one phone screen, from pages/[...locale]/fragments. */
export function phoneHtml(id: string, theme = siteTheme()): Promise<string> {
    const url = `${location.pathname.replace(/\/$/u, "")}/fragments/${theme}/${id.toLowerCase()}`;
    const page = pages.get(url) ?? read(url);
    pages.set(url, page);
    page.catch(() => pages.delete(url));
    return page;
}

/** Parses a phone; `part` picks the children of one element in it. */
export function phoneNodes(html: string, part?: string): NodeListOf<ChildNode> {
    const template = document.createElement("template");
    template.innerHTML = html;
    return (part ? template.content.querySelector(part) : template.content)?.childNodes ?? template.content.childNodes;
}
