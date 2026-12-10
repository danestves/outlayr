// The compiler rolls out one screen at a time, each measured against main before it ships.
const FOLDERS = ["home", "transactions"];
export const COMPILED = new RegExp(
    String.raw`[\\/]src[\\/]components[\\/]dashboard[\\/](?:${FOLDERS.join("|")})[\\/](?:[^\\/]+[\\/])*[^\\/]+\.tsx?$`
);
