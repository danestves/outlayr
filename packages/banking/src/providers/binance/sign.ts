const ENCODER = new TextEncoder();

export type QueryParam = readonly [name: string, value: string | number];

const hex = (bytes: ArrayBuffer) =>
    Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

// Binance signs the exact query it receives, so params keep their order: recvWindow and timestamp last.
export const signQuery = async (secret: string, params: readonly QueryParam[]): Promise<string> => {
    const query = params.map(([name, value]) => `${name}=${value}`).join("&");
    const key = await crypto.subtle.importKey("raw", ENCODER.encode(secret), { hash: "SHA-256", name: "HMAC" }, false, [
        "sign",
    ]);
    const signature = await crypto.subtle.sign("HMAC", key, ENCODER.encode(query));
    return `${query}&signature=${hex(signature)}`;
};
