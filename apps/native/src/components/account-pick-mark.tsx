import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { View } from "react-native";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { useMerchantMark } from "@/hooks/use-merchant-mark";

/** A picked account's mark: the merchant logo when there is one, a wallet when the pick has no domain. */
export function AccountPickMark({ domain, muted, size = 28 }: { domain: string | null; muted: string; size?: number }) {
    const uri = useMerchantMark(null, domain);
    if (domain === null || uri === null) {
        return (
            <View className="items-center justify-center" style={{ height: size, width: size }}>
                <HugeiconsIcon color={muted} icon={Wallet01Icon} size={Math.round(size * 0.71)} />
            </View>
        );
    }
    return <CategoryIconTile color={muted} icon={null} imageUri={uri} radius={7} size={size} type="solid" />;
}
