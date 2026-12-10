import { useCopy } from "@/lib/copy";

export function useNames() {
    const { names } = useCopy("demo");
    const byValue = new Map<string, string>(Object.entries(names));
    return (value: string) => byValue.get(value) ?? value;
}
