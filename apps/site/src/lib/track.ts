// A static import would put Effect in the first script of every page that tracks a click.
export async function track(event: string, properties?: Readonly<Record<string, string | number | null | undefined>>) {
    const { capture } = await import("@outlayr/shared/analytics");
    capture(event, properties);
}
