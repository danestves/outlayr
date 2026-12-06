import { Host } from "@expo/ui/swift-ui";
import type { ReactElement } from "react";

// The wide form's sentence is RN views, so its SwiftUI note needs the Host that `FormScroll` supplies on the phone.
export function NoteHost({ children, width }: { children: ReactElement; width: number }) {
    return (
        <Host matchContents style={{ width }}>
            {children}
        </Host>
    );
}
