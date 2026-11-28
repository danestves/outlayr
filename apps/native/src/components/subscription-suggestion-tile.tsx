import type { TransactionWithCategory } from "@/data/transactions";
import { resolveTransactionIdentity } from "@/domain/transaction-identity";

import { CategoryIconTile } from "./category-icon-tile";

interface SubscriptionSuggestionTileProps {
    radius?: number;
    row: TransactionWithCategory;
    size?: number;
}

export function SubscriptionSuggestionTile({ row, radius = 10, size = 32 }: SubscriptionSuggestionTileProps) {
    const identity = resolveTransactionIdentity(row);
    return (
        <CategoryIconTile
            color={identity.color}
            emoji={identity.emoji}
            icon={identity.icon}
            imageUri={row.imageUri}
            radius={radius}
            size={size}
            type="solid"
        />
    );
}
