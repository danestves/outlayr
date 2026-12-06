import type { NoteHost as NoteHostBase } from "./note-host";

// Android's field is a React Native input, so it needs no SwiftUI host.
export const NoteHost: typeof NoteHostBase = ({ children }) => children;
