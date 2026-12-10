// The compiler rolls out one screen at a time, each measured against main before it ships.
export const COMPILED_FOLDERS = ["home", "shell", "transactions"];
export const COMPILED = new RegExp(
    String.raw`[\\/]src[\\/]components[\\/]dashboard[\\/](?:${COMPILED_FOLDERS.join("|")})[\\/](?:[^\\/]+[\\/])*[^\\/]+\.tsx?$`
);
