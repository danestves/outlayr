export function changeTone(change: number | null): string {
    if (change === null || change === 0) {
        return "text-foreground";
    }
    return change > 0 ? "text-danger" : "text-income";
}
