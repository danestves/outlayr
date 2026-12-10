import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";

// Start's default client entry, plus hydration mismatches sent to console.error, which the boot check fails on.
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
