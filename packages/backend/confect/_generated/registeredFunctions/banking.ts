import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import tableNames from "../tableNames";
import groupLayer from "../../banking.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../banking.spec")["default"]>(tableNames, groupLayer);

/**
 * Registration tree consumed by the generated Convex entry point. Implement
 * handlers with `FunctionImpl.make` from `confect/_generated/server`. To invoke
 * a function, pass a leaf from `confect/_generated/refs` to a client or runner
 * rather than importing this tree.
 *
 * @internal
 */
export default {
["overview"]: RegisteredConvexFunction.register({ ...definitions["overview"], handler: forward(definitions["overview"].handler) }),
["overviewV2"]: RegisteredConvexFunction.register({ ...definitions["overviewV2"], handler: forward(definitions["overviewV2"].handler) }),
["cardPayments"]: RegisteredConvexFunction.register({ ...definitions["cardPayments"], handler: forward(definitions["cardPayments"].handler) }),
["confirmCardPayment"]: RegisteredConvexFunction.register({ ...definitions["confirmCardPayment"], handler: forward(definitions["confirmCardPayment"].handler) }),
["dismissCardPayment"]: RegisteredConvexFunction.register({ ...definitions["dismissCardPayment"], handler: forward(definitions["dismissCardPayment"].handler) }),
["refreshBalances"]: RegisteredConvexFunction.register({ ...definitions["refreshBalances"], handler: forward(definitions["refreshBalances"].handler) }),
["startLink"]: RegisteredConvexFunction.register({ ...definitions["startLink"], handler: forward(definitions["startLink"].handler) }),
["finishLink"]: RegisteredConvexFunction.register({ ...definitions["finishLink"], handler: forward(definitions["finishLink"].handler) }),
["searchInstitutions"]: RegisteredConvexFunction.register({ ...definitions["searchInstitutions"], handler: forward(definitions["searchInstitutions"].handler) }),
["unlink"]: RegisteredConvexFunction.register({ ...definitions["unlink"], handler: forward(definitions["unlink"].handler) }),
["setFilesInto"]: RegisteredConvexFunction.register({ ...definitions["setFilesInto"], handler: forward(definitions["setFilesInto"].handler) }),
["accessFor"]: RegisteredConvexFunction.register({ ...definitions["accessFor"], handler: forward(definitions["accessFor"].handler) }),
["holderFor"]: RegisteredConvexFunction.register({ ...definitions["holderFor"], handler: forward(definitions["holderFor"].handler) }),
["deleting"]: RegisteredConvexFunction.register({ ...definitions["deleting"], handler: forward(definitions["deleting"].handler) }),
["holdersOf"]: RegisteredConvexFunction.register({ ...definitions["holdersOf"], handler: forward(definitions["holdersOf"].handler) }),
["saveHolder"]: RegisteredConvexFunction.register({ ...definitions["saveHolder"], handler: forward(definitions["saveHolder"].handler) }),
["saveLinkIntent"]: RegisteredConvexFunction.register({ ...definitions["saveLinkIntent"], handler: forward(definitions["saveLinkIntent"].handler) }),
["linkIntentFor"]: RegisteredConvexFunction.register({ ...definitions["linkIntentFor"], handler: forward(definitions["linkIntentFor"].handler) }),
["dropHolders"]: RegisteredConvexFunction.register({ ...definitions["dropHolders"], handler: forward(definitions["dropHolders"].handler) }),
["saveAccounts"]: RegisteredConvexFunction.register({ ...definitions["saveAccounts"], handler: forward(definitions["saveAccounts"].handler) }),
["dropAccounts"]: RegisteredConvexFunction.register({ ...definitions["dropAccounts"], handler: forward(definitions["dropAccounts"].handler) }),
["accountsOf"]: RegisteredConvexFunction.register({ ...definitions["accountsOf"], handler: forward(definitions["accountsOf"].handler) }),
["pullTarget"]: RegisteredConvexFunction.register({ ...definitions["pullTarget"], handler: forward(definitions["pullTarget"].handler) }),
["claimPull"]: RegisteredConvexFunction.register({ ...definitions["claimPull"], handler: forward(definitions["claimPull"].handler) }),
["fileTransactions"]: RegisteredConvexFunction.register({ ...definitions["fileTransactions"], handler: forward(definitions["fileTransactions"].handler) }),
["releasePull"]: RegisteredConvexFunction.register({ ...definitions["releasePull"], handler: forward(definitions["releasePull"].handler) }),
["advanceCursor"]: RegisteredConvexFunction.register({ ...definitions["advanceCursor"], handler: forward(definitions["advanceCursor"].handler) }),
["setStatus"]: RegisteredConvexFunction.register({ ...definitions["setStatus"], handler: forward(definitions["setStatus"].handler) }),
["saveAccountState"]: RegisteredConvexFunction.register({ ...definitions["saveAccountState"], handler: forward(definitions["saveAccountState"].handler) }),
["onEvent"]: RegisteredConvexFunction.register({ ...definitions["onEvent"], handler: forward(definitions["onEvent"].handler) }),
["detachAccount"]: RegisteredConvexFunction.register({ ...definitions["detachAccount"], handler: forward(definitions["detachAccount"].handler) }),
["removeAccount"]: RegisteredConvexFunction.register({ ...definitions["removeAccount"], handler: forward(definitions["removeAccount"].handler) }),
["dropBankEntries"]: RegisteredConvexFunction.register({ ...definitions["dropBankEntries"], handler: forward(definitions["dropBankEntries"].handler) }),
["pull"]: RegisteredConvexFunction.register({ ...definitions["pull"], handler: forward(definitions["pull"].handler) }),
["refreshAccount"]: RegisteredConvexFunction.register({ ...definitions["refreshAccount"], handler: forward(definitions["refreshAccount"].handler) }),
["requestBalance"]: RegisteredConvexFunction.register({ ...definitions["requestBalance"], handler: forward(definitions["requestBalance"].handler) }),
["lapsed"]: RegisteredConvexFunction.register({ ...definitions["lapsed"], handler: forward(definitions["lapsed"].handler) }),
["sweep"]: RegisteredConvexFunction.register({ ...definitions["sweep"], handler: forward(definitions["sweep"].handler) }),
["linkedUsers"]: RegisteredConvexFunction.register({ ...definitions["linkedUsers"], handler: forward(definitions["linkedUsers"].handler) }),
["remirrorLinked"]: RegisteredConvexFunction.register({ ...definitions["remirrorLinked"], handler: forward(definitions["remirrorLinked"].handler) }),
["institutionFor"]: RegisteredConvexFunction.register({ ...definitions["institutionFor"], handler: forward(definitions["institutionFor"].handler) }),
["countInstitutionUse"]: RegisteredConvexFunction.register({ ...definitions["countInstitutionUse"], handler: forward(definitions["countInstitutionUse"].handler) }),
["beginInstitutionSync"]: RegisteredConvexFunction.register({ ...definitions["beginInstitutionSync"], handler: forward(definitions["beginInstitutionSync"].handler) }),
["saveInstitutions"]: RegisteredConvexFunction.register({ ...definitions["saveInstitutions"], handler: forward(definitions["saveInstitutions"].handler) }),
["retireInstitutions"]: RegisteredConvexFunction.register({ ...definitions["retireInstitutions"], handler: forward(definitions["retireInstitutions"].handler) }),
["institutionLogo"]: RegisteredConvexFunction.register({ ...definitions["institutionLogo"], handler: forward(definitions["institutionLogo"].handler) }),
["institutionLogoHashes"]: RegisteredConvexFunction.register({ ...definitions["institutionLogoHashes"], handler: forward(definitions["institutionLogoHashes"].handler) }),
["saveInstitutionLogos"]: RegisteredConvexFunction.register({ ...definitions["saveInstitutionLogos"], handler: forward(definitions["saveInstitutionLogos"].handler) }),
["syncInstitutions"]: RegisteredConvexFunction.register({ ...definitions["syncInstitutions"], handler: forward(definitions["syncInstitutions"].handler) }),
["queueInstitutionSync"]: RegisteredConvexFunction.register({ ...definitions["queueInstitutionSync"], handler: forward(definitions["queueInstitutionSync"].handler) }),
} as RegisteredFunctions.FromGroupSpec<typeof import("../../banking.spec")["default"]>;
