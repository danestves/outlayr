import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";

// Start's default client entry, plus hydration mismatches logged with their component stack,
// so the boot check, which fails on console errors, names the component.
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
