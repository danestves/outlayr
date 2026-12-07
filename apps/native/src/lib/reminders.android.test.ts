import * as Effect from "effect/Effect";
import type { NotificationRequestInput } from "expo-notifications";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Reminders } from "./reminders";

const requestReminderPermission = () => Effect.runPromise(Reminders.pipe(Effect.flatMap((r) => r.request())));

const mockCalls: string[] = [];
const mockSchedule = vi.fn<(request: NotificationRequestInput) => Promise<string>>(async () => "id");
const mockChannel = vi.fn<(id: string, channel: { name: string | null }) => Promise<null>>(async () => {
    mockCalls.push("channel");
    return null;
});
vi.mock("expo-notifications", () => ({
    AndroidImportance: { DEFAULT: 4 },
    requestPermissionsAsync: async () => {
        mockCalls.push("request");
        return { canAskAgain: true, granted: true };
    },
    SchedulableTriggerInputTypes: { DATE: "date" },
    scheduleNotificationAsync: (request: NotificationRequestInput) => mockSchedule(request),
    setNotificationChannelAsync: (id: string, channel: { name: string | null }) => mockChannel(id, channel),
}));

beforeEach(() => {
    mockCalls.length = 0;
    mockSchedule.mockClear();
    mockChannel.mockClear();
});

describe("reminders on Android", () => {
    it("creates the Reminders channel before asking, so Android 13 shows the prompt", async () => {
        await expect(requestReminderPermission()).resolves.toBe("granted");

        expect(mockCalls).toStrictEqual(["channel", "request"]);
        expect(mockChannel).toHaveBeenCalledWith("reminders", expect.objectContaining({ name: "Reminders" }));
    });
});
