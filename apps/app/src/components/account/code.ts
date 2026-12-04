export const CODE_LENGTH = 6;

const NON_DIGITS = /\D/gu;

export const normalizeCode = (input: string) => input.replaceAll(NON_DIGITS, "").slice(0, CODE_LENGTH);
