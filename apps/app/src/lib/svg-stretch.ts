// The client render writes preserveAspectRatio lowercased, which SVG ignores. Keep it in JSX for the
// server HTML and set it on the node as well.
export const stretch = (node: SVGSVGElement | null) => node?.setAttribute("preserveAspectRatio", "none");
