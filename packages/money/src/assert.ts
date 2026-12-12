import { MoneyValidationError } from "./errors";

// Convex's float64 accepts non-finite values, so every user-supplied number passes this before storage or math.
export function assertFiniteNumber(value: number, label: string): void {
    if (!Number.isFinite(value)) {
        throw new MoneyValidationError({ message: `${label} must be a finite number, got: ${value}` });
    }
}
