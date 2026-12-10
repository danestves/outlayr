// The React Compiler skips a component that holds a try/finally, so an async handler hands its job here.
export const settleJob = async (job: () => Promise<void> | void, on: { done?: () => void; failed: () => void }) => {
    try {
        await job();
    } catch {
        on.failed();
    } finally {
        on.done?.();
    }
};
