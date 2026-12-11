// Every file in apps/app/src but the generated route tree, including the `?tsr-split=` modules TanStack Router
// serves route components from. Server modules match too, but the preset only runs in the client build.
// Shared packages stay out: apps/native and the server use them with their own memoization.
export const COMPILED =
    /[\\/]apps[\\/]app[\\/]src[\\/](?!routeTree\.gen\.ts)(?:[^\\/]+[\\/])*[^\\/?]+\.tsx?(?:\?tsr-split=[^\\/]*)?$/;
