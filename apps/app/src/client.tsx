import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";

// Start's default client entry, plus the one channel Redact reports hydration mismatches through.
// Without it a mismatch is silent, and the boot check fails on console errors.
startTransition(() => {
    hydrateRoot(
        document,
        <StrictMode>
            <StartClient />
        </StrictMode>,
        {
            onRecoverableError: (error, { componentStack }) => console.error(error, componentStack ?? ""),
        }
    );
});
