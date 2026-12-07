import PlusSignIcon from "@hugeicons-pro/core-stroke-rounded/PlusSignIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { ScrollView } from "react-native";

import { AccountTile } from "@/components/account-tile";
import type { Account } from "@/data/accounts-core";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

import { StageOptionRow } from "./stage-options";
import type { StageOptionItem } from "./stage-options";

const MAX_LIST_HEIGHT = 220;

const TILE = 22;

const NEW_PERSON = "__new_person__";

interface StepPeopleProps {
    onNew: () => void;
    onToggle: (personId: string) => void;
    people: readonly Account[];
    selectedIds: readonly string[];
}

function optionFor(account: Account): StageOptionItem<string> {
    return {
        id: account.id,
        label: account.name,
        leading: <AccountTile account={account} radius={6} size={TILE} />,
    };
}

export function StepPeople({ onNew, onToggle, people, selectedIds }: StepPeopleProps) {
    const t = useTranslation();
    const colors = useColors();
    const largeText = useAccessibilityTextSize();
    const chosen = new Set(selectedIds);
    const ordered = [
        ...people.filter((person) => chosen.has(person.id)),
        ...people.filter((person) => !chosen.has(person.id)),
    ];
    const newPerson: StageOptionItem<string> = {
        id: NEW_PERSON,
        label: t("transaction.people.new"),
        leading: <HugeiconsIcon color={colors.muted} icon={PlusSignIcon} size={16} strokeWidth={2} />,
    };

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            // Android's edit form is a native sheet that claims every vertical drag unless the list opts in.
            nestedScrollEnabled
            scrollEnabled={!largeText}
            showsVerticalScrollIndicator={false}
            style={largeText ? undefined : { maxHeight: MAX_LIST_HEIGHT }}
            testID="stage-people"
        >
            <StageOptionRow
                onSelect={(id) => (id === NEW_PERSON ? onNew() : onToggle(id))}
                options={[...ordered.map(optionFor), newPerson]}
                selectedIds={selectedIds}
            />
        </ScrollView>
    );
}
