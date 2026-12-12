import { Stack, useRouter } from "expo-router";
import { useState } from "react";

import CategoryEditor from "@/components/category-editor";
import { categoryKindKey } from "@/components/category-editor/identity-seed";
import { CloseToolbar } from "@/components/close-toolbar";
import { toolbarIcon } from "@/components/toolbar-icons";
import { useDatabase } from "@/contexts/local-data-context";
import { getCategoryById } from "@/data/categories-core";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { countCategoryChildrenCommand } from "@/state/categories-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

export function CategoryEditScreen({ id }: { id: string }) {
    const router = useRouter();
    const db = useDatabase();
    const t = useTranslation();
    const colors = useColors();
    const haptics = useHaptics();
    const { requestDelete } = useDeferredDelete("category");

    // Read once on mount, like the editor does: a rename must not retitle the sheet mid-edit.
    const [edited] = useState(() => (id ? getCategoryById(db, id) : null));
    const title = t(categoryKindKey(edited));

    // No confirmation: the write is held for the undo window by a toast mounted at the app root, which outlives this
    // screen. The toast spells out the cascade, so the children are counted first.
    const countChildren = useAtomAction(countCategoryChildrenCommand, {
        onSuccess: ({ children, id: deleted }) => {
            haptics("warning");
            requestDelete(deleted, {
                body: t(children > 0 ? "categories.undo.bodyWithChildren" : "categories.undo.body"),
            });
            router.back();
        },
    });
    const deleteCategory = () => {
        if (!id) {
            return;
        }
        countChildren({ db, id });
    };

    return (
        <>
            <Stack.Screen.Title>{title}</Stack.Screen.Title>

            <CloseToolbar placement="left" />
            <Stack.Toolbar placement="right">
                <Stack.Toolbar.Button
                    accessibilityLabel={t("common.delete")}
                    onPress={deleteCategory}
                    tintColor={colors.danger}
                >
                    <Stack.Toolbar.Icon {...toolbarIcon("delete")} />
                </Stack.Toolbar.Button>
            </Stack.Toolbar>

            <CategoryEditor id={id} mode="edit" />
        </>
    );
}
