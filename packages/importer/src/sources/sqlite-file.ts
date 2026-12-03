const SQLITE_HEADER = [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00];

/** A plain SQLite 3 database, such as Bluecoins' `.fydb`, starts with this fixed 16-byte header. */
export function isSqliteFile(bytes: Uint8Array): boolean {
    if (bytes.length < SQLITE_HEADER.length) {
        return false;
    }
    for (let index = 0; index < SQLITE_HEADER.length; index += 1) {
        if (bytes[index] !== SQLITE_HEADER[index]) {
            return false;
        }
    }
    return true;
}
