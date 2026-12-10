// The compiler rolls out one folder of src/components at a time, each measured against main before it ships.
export const COMPILED_FOLDERS = [
    "dashboard/accounts",
    "dashboard/budgets",
    "dashboard/home",
    "dashboard/insights",
    "dashboard/recurring",
    "dashboard/shell",
    "dashboard/transactions",
    "ledger",
    "ui",
];
const folders = COMPILED_FOLDERS.map((folder) => folder.replaceAll("/", String.raw`[\\/]`)).join("|");
export const COMPILED = new RegExp(
    String.raw`[\\/]src[\\/]components[\\/](?:${folders})[\\/](?:[^\\/]+[\\/])*[^\\/]+\.tsx?$`
);
