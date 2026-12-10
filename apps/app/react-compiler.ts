// Every client file in apps/app/src except the generated route tree. Shared packages stay out: they also serve
// apps/native and the server, which keep their own memoization.
export const COMPILED = /[\\/]apps[\\/]app[\\/]src[\\/](?!routeTree\.gen\.ts$)(?:[^\\/]+[\\/])*[^\\/]+\.tsx?$/;
