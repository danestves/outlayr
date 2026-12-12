import { useIntlayer } from "react-intlayer";

import { Sampled, useSample } from "@/components/dashboard/shell/sampled";

import { TransactionsScreen } from "./screen";

const NO_SEARCH = {};
const STAY = () => undefined;

export function TransactionsPending() {
    const { loadingLabel } = useIntlayer("dashboard");
    const sample = useSample();
    return (
        <Sampled label={loadingLabel.value} sample={sample}>
            <TransactionsScreen search={NO_SEARCH} setSearch={STAY} />
        </Sampled>
    );
}
