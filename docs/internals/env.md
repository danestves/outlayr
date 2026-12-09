# Environment variables

## Traps

- The Babel and Vite plugins replace the expression `ENV.NAME` with the resolved literal. Destructuring `ENV`, indexing it by a string, or aliasing it leaves a runtime read of varlock's proxy, which is empty on a device. Always write `ENV.NAME`.
- Metro keys its transform cache on file content, not on env values. After changing a value, start Metro with `--clear` (`vp run dev` already does).
- Every native variable is `EXPO_PUBLIC_*`, so every one ships in the bundle. Do not mark one `@sensitive`: the plugin refuses to inline it and the read throws on a device.
- The web deploy image has no varlock CLI and no `node_modules` but the resvg binary the build copies in. A server dependency left out of the bundle crashes at runtime, and a changed value needs a redeploy.
