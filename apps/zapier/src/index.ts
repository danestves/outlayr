import { defineApp, version } from "zapier-platform-core";

import authentication from "./authentication.js";
import { APP_VERSION } from "./constants.js";
import createEntry from "./creates/create-entry.js";
import recordTransfer from "./creates/record-transfer.js";
import { includeBearerToken } from "./middleware.js";
import findEntry from "./searches/find-entry.js";
import accountList from "./triggers/account-list.js";
import categoryList from "./triggers/category-list.js";
import newEntry from "./triggers/new-entry.js";

export default defineApp({
    authentication,
    beforeRequest: [includeBearerToken],
    creates: {
        create_entry: createEntry,
        record_transfer: recordTransfer,
    },
    flags: { cleanInputData: false },
    platformVersion: version,
    searches: {
        find_entry: findEntry,
    },
    triggers: {
        account_list: accountList,
        category_list: categoryList,
        new_entry: newEntry,
    },
    version: APP_VERSION,
});
