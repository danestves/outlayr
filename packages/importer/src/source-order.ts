export function byPosition(
    left: { position: number; title: string },
    right: { position: number; title: string }
): number {
    if (left.position !== right.position) {
        return left.position - right.position;
    }
    if (left.title < right.title) {
        return -1;
    }
    if (left.title > right.title) {
        return 1;
    }
    return 0;
}
