import { createContext } from "react";

/** True only under the full shell; onboarding's `bare` layout renders the full-page error instead. */
export const ShellReady = createContext(false);
