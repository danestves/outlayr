import { Fragment, createElement } from "react";
import type { ReactNode } from "react";

/** A dictionary's `insert()` entry: text in gives text out, and elements give elements. */
export interface Template<Field extends string = string> {
    (values: Readonly<Record<Field, string | number>>): string;
    (values: Readonly<Record<Field, ReactNode>>): ReactNode;
}

export type Templated<T> = T extends (values: infer Values) => string
    ? Template<Extract<keyof Values, string>>
    : T extends object
      ? { [Key in keyof T]: Templated<T[Key]> }
      : T;

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/u;

export function template(text: string): Template {
    // Every other part is a placeholder's name.
    const parts = text.split(PLACEHOLDER);
    function fill(values: Readonly<Record<string, string | number>>): string;
    function fill(values: Readonly<Record<string, ReactNode>>): ReactNode;
    function fill(values: Readonly<Record<string, ReactNode>>): ReactNode {
        const filled = parts.map((part, index) => (index % 2 === 0 ? part : values[part]));
        return filled.some((part) => part instanceof Object)
            ? createElement(Fragment, null, ...filled)
            : filled.join("");
    }
    return fill;
}
