import { isCloudAccount, subscribeCloudAuthenticated } from "./convex";

let held = false;

/**
 * Sign-out holds push registration from before its target clears until the session is gone: until then the leaving
 * account can still register, and its target would outlive the sign-out. Returns the release for a failed sign-out.
 */
export function holdPushRegistration(): () => void {
    held = true;
    const unsubscribe = subscribeCloudAuthenticated(() => {
        if (!isCloudAccount()) {
            release();
        }
    });
    function release() {
        held = false;
        unsubscribe();
    }
    return release;
}

export const pushRegistrationHeld = (): boolean => held;

/** A sign-out that began with no account session sees no session change, so it would never release on its own. */
export function releaseIfSignedOut(release: () => void): void {
    if (!isCloudAccount()) {
        release();
    }
}
