import { Host } from "@expo/ui/swift-ui";
import type { ReactElement } from "react";

// The wide form's sentence is RN views, so its SwiftUI note needs the Host that `FormScroll` supplies on the phone.
// Vertical only: an empty field has no width of its own, so matching both axes collapses it.
export function NoteHost({ children, width }: { children: ReactElement; width: number }) {
    return (
        <Host matchContents={{ vertical: true }} style={{ width }}>
            {children}
        </Host>
    );
}
