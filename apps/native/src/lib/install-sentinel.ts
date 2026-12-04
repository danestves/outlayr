import { Directory, File, Paths } from "expo-file-system";

export const SQLITE_DIRECTORY = "SQLite";

const INSTALL_SENTINEL = ".outlayr-launched";

const installSentinel = () => new File(Paths.document, INSTALL_SENTINEL);

/**
 * No sentinel and no ledgers means a fresh install whose Keychain marker survived an uninstall or restore.
 * It only picks which failures block the marker; the sweep stays full, as an older build killed mid-erase looks alike.
 */
export function isFreshInstall(): boolean {
    if (installSentinel().exists) {
        return false;
    }
    try {
        const sqliteDirectory = new Directory(Paths.document, SQLITE_DIRECTORY);
        return !sqliteDirectory.exists || sqliteDirectory.list().length === 0;
    } catch {
        // Unreadable ledgers are not proof of a fresh install, so keep the full erase.
        return false;
    }
}

export function markInstallComplete(): void {
    const sentinel = installSentinel();
    if (!sentinel.exists) {
        sentinel.create({ intermediates: true });
    }
}
