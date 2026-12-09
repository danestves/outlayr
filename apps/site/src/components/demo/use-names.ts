import { useIntlayer } from "@/lib/intlayer";

export function useNames() {
    const { names } = useIntlayer("demo");
    const byValue = new Map<string, string>(Object.entries(names));
    return (value: string) => byValue.get(value) ?? value;
}
