import Copy01Icon from "@hugeicons-pro/core-stroke-rounded/Copy01Icon";
import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { api } from "@outlayr/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { router, Stack } from "expo-router";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { Button } from "panelui-native/components/button";
import { use, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Clipboard, Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProviderSignInButtons } from "@/components/account/provider-sign-in-buttons";
import { CloseToolbar } from "@/components/close-toolbar";
import { LinkRow, SettingsSection } from "@/components/list/list-row";
import { RowShell } from "@/components/list/row-shell";
import { SegmentedControl } from "@/components/settings/segmented-control";
import { SheetHeader } from "@/components/sheet-header";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { assistantById, MCP_SERVER_URL } from "@/domain/assistants";
import type { Assistant, AssistantSurface, ConnectedApp, McpConnection } from "@/domain/assistants";
import { formatSentenceDate } from "@/domain/dates";
import { useMcpConnections } from "@/hooks/use-mcp-connections";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import { authClient } from "@/lib/auth-client";
import { useAuthSession } from "@/lib/auth-session";
import { useTimers } from "@/lib/lifecycle";
import { useProviderSignIn } from "@/lib/use-provider-sign-in";
import { useColors } from "@/theme/use-colors";

const COPIED_MS = 1500;

type AuthClient = NonNullable<typeof authClient>;

interface ConnectionRow {
    readonly app: ConnectedApp;
    readonly connection: McpConnection;
    readonly label: string;
}

function surfaceLabel(t: TranslateFn, surface: AssistantSurface): string {
    return surface.kind === "cli" && surface.labelKey !== undefined ? t(surface.labelKey) : surface.label;
}

function belongsTo(app: ConnectedApp, id: string): boolean {
    if (id === "others") {
        return app.assistant === null || app.assistant.id === "others";
    }
    return app.assistant?.id === id;
}

export function AssistantSheet({ id }: { id: string }) {
    const assistant = assistantById(id);
    return assistant === undefined ? null : <AssistantBody assistant={assistant} />;
}

function AssistantBody({ assistant }: { assistant: Assistant }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const insets = useSafeAreaInsets();
    const headerHeight = use(HeaderHeightContext) ?? 0;
    const android = Platform.OS === "android";
    const { accountId } = useAuthSession();
    const connections = useMcpConnections();
    const [surfaceIndex, setSurfaceIndex] = useState(0);
    const [stepsOpen, setStepsOpen] = useState(false);
    const [firstSurface] = assistant.surfaces;
    const apps = connections.kind === "ready" ? connections.apps : [];
    const rows: readonly ConnectionRow[] = apps
        .filter((app) => belongsTo(app, assistant.id))
        .flatMap((app) =>
            app.connections.map((connection) => ({
                app,
                connection,
                label: connection.name?.trim() || app.label || t("settings.hub.unnamedApp"),
            }))
        );
    const surface = assistant.surfaces[surfaceIndex] ?? firstSurface;

    if (surface === undefined) {
        return null;
    }

    const signedIn = accountId !== null;
    const connected = rows.length > 0;
    const title = assistant.nameKey === undefined ? assistant.name : t(assistant.nameKey);
    // Until the list answers, a connected assistant would flash its setup steps.
    const pending = signedIn && connections.kind === "loading";

    return (
        <View
            className="ios:bg-background flex-1"
            style={{ paddingBottom: insets.bottom + 16, paddingTop: android ? 0 : headerHeight }}
        >
            {android ? (
                <SheetHeader title={title} />
            ) : (
                <>
                    <Stack.Screen.Title>{title}</Stack.Screen.Title>
                    <CloseToolbar placement="right" />
                </>
            )}
            <ScrollView
                contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 20, paddingTop: 12 }}
                contentInsetAdjustmentBehavior="never"
                showsVerticalScrollIndicator={false}
                style={{ flex: 1 }}
            >
                <AccountSection />

                {connected ? (
                    <SettingsSection title={t("settings.assistants.connectedSection")}>
                        {rows.map((row) => (
                            <RowShell
                                detail={
                                    row.connection.lastUsedAt === undefined
                                        ? t("settings.hub.notUsedYet")
                                        : t("settings.hub.lastUsed", {
                                              when: formatSentenceDate(new Date(row.connection.lastUsedAt), language),
                                          })
                                }
                                key={row.connection.id}
                                title={row.label}
                            >
                                <DisconnectButton connectionId={row.connection.id} name={row.label} />
                            </RowShell>
                        ))}
                    </SettingsSection>
                ) : null}

                {connected ? (
                    <SettingsSection>
                        <LinkRow onPress={() => setStepsOpen(!stepsOpen)} title={t("settings.assistants.setupSteps")} />
                    </SettingsSection>
                ) : null}

                {pending || (connected && !stepsOpen) ? null : (
                    <View className="gap-4 pt-6">
                        {assistant.surfaces.length > 1 ? (
                            <SegmentedControl
                                onChange={(next) => setSurfaceIndex(next)}
                                options={assistant.surfaces.map((candidate, index) => ({
                                    label: surfaceLabel(t, candidate),
                                    value: index,
                                }))}
                                value={surfaceIndex}
                            />
                        ) : null}
                        <Steps signedIn={signedIn} surface={surface} />
                    </View>
                )}

                <Text className="text-muted text-subtitle pt-6 text-center">{t("settings.assistants.footer")}</Text>
            </ScrollView>
        </View>
    );
}

// Mounted only beside a connection, which needs the cloud runtime, so local-only builds never reach this hook.
function DisconnectButton({ connectionId, name }: { connectionId: string; name: string }) {
    const t = useTranslation();
    const revoke = useMutation(api.mcp.revokeConnection);
    const confirm = () =>
        Alert.alert(t("settings.assistants.disconnectTitle", { name }), t("settings.assistants.disconnectBody"), [
            { style: "cancel", text: t("common.cancel") },
            {
                onPress: () => {
                    revoke({ id: connectionId }).catch(() => {
                        Alert.alert(t("settings.assistants.disconnectFailed"));
                    });
                },
                style: "destructive",
                text: t("settings.assistants.disconnect"),
            },
        ]);
    return (
        <Pressable accessibilityRole="button" className="active:opacity-60" onPress={confirm}>
            <Text className="text-body text-danger">{t("settings.assistants.disconnect")}</Text>
        </Pressable>
    );
}

function AccountSection() {
    const t = useTranslation();
    const { accountId, profile } = useAuthSession();

    if (accountId !== null) {
        return (
            <View className="pt-2">
                <RowShell detail={profile?.email} title={t("settings.assistants.account")}>
                    <Text className="text-body text-income">{t("settings.assistants.signedIn")}</Text>
                </RowShell>
            </View>
        );
    }

    return authClient === null ? null : <SignedOutSignIn client={authClient} />;
}

function SignedOutSignIn({ client }: { client: AuthClient }) {
    const t = useTranslation();
    const { busy, error, start } = useProviderSignIn(client);
    return (
        <View className="gap-3 pt-2">
            <Text className="text-muted text-subtitle leading-snug">{t("settings.assistants.signInBody")}</Text>
            {/* Pushed over this sheet, iOS shows the email step as a card with no way back but a swipe. */}
            <ProviderSignInButtons
                busy={busy}
                emailRoute="/settings/email"
                onEmail={() => router.back()}
                start={start}
            />
            {error ? <Text className="text-danger text-subtitle leading-snug">{error}</Text> : null}
        </View>
    );
}

function Steps({ surface, signedIn }: { surface: AssistantSurface; signedIn: boolean }) {
    return (
        <View className={cn(signedIn ? undefined : "opacity-50")}>
            {surface.kind === "chat" ? (
                <ChatSteps signedIn={signedIn} surface={surface} />
            ) : (
                <CliSteps signedIn={signedIn} surface={surface} />
            )}
        </View>
    );
}

function ChatSteps({ signedIn, surface }: { signedIn: boolean; surface: Extract<AssistantSurface, { kind: "chat" }> }) {
    const t = useTranslation();
    const { openUrl } = surface;
    return (
        <View className="gap-4">
            {openUrl === undefined ? null : (
                <Button
                    className="rounded-full"
                    disabled={!signedIn}
                    fullWidth
                    onPress={() => {
                        Linking.openURL(openUrl).catch(() => undefined);
                    }}
                    size="md"
                    variant="primary"
                >
                    {t("settings.assistants.open", { name: surface.label })}
                </Button>
            )}
            {surface.steps.map((step, position) => (
                <NumberedStep index={position + 1} key={step.text}>
                    <Text className="text-body text-foreground leading-snug">{t(step.text)}</Text>
                    {step.url ? <CopyField disabled={!signedIn} value={MCP_SERVER_URL} /> : null}
                </NumberedStep>
            ))}
        </View>
    );
}

function CliSteps({ signedIn, surface }: { signedIn: boolean; surface: Extract<AssistantSurface, { kind: "cli" }> }) {
    const t = useTranslation();
    const prompt = t("settings.assistants.prompt", { url: MCP_SERVER_URL });
    const { command } = surface;
    const [copied, copy] = useCopy();
    return (
        <View className="gap-4">
            <NumberedStep index={1}>
                <Text className="text-body text-foreground leading-snug">{t("settings.assistants.promptStep")}</Text>
                <Button
                    className="rounded-full"
                    disabled={!signedIn}
                    onPress={() => copy(prompt)}
                    size="md"
                    variant="primary"
                >
                    {t(copied ? "settings.assistants.copied" : "settings.assistants.copyPrompt")}
                </Button>
                <View className="bg-surface-secondary rounded-xl p-3">
                    <Text className="text-foreground text-subtitle font-mono" selectable>
                        {prompt}
                    </Text>
                </View>
            </NumberedStep>
            <NumberedStep index={2}>
                <Text className="text-body text-foreground leading-snug">
                    {surface.labelKey === undefined
                        ? t("settings.assistants.pastePrompt", { name: surface.label })
                        : t("settings.assistants.pasteAnywhere")}
                </Text>
            </NumberedStep>
            <NumberedStep index={3}>
                <Text className="text-body text-foreground leading-snug">{t(surface.signIn)}</Text>
            </NumberedStep>
            {command === undefined ? null : (
                <View className="gap-2">
                    <Text className="text-muted text-subtitle">{t("settings.assistants.orCommand")}</Text>
                    <CopyField disabled={!signedIn} value={command} />
                </View>
            )}
        </View>
    );
}

function NumberedStep({ index, children }: { index: number; children: ReactNode }) {
    return (
        <View className="flex-row gap-3">
            <Text className="text-muted text-body w-4 font-mono">{String(index)}</Text>
            <View className="flex-1 gap-2.5">{children}</View>
        </View>
    );
}

// A second tap restarts the moment instead of letting the first timer clear it early.
function useCopy() {
    const timers = useTimers();
    const [copied, setCopied] = useState(false);
    const reset = useRef<(() => void) | null>(null);
    const copy = (value: string) => {
        Clipboard.setString(value);
        reset.current?.();
        setCopied(true);
        reset.current = timers.after(COPIED_MS, () => setCopied(false));
    };
    return [copied, copy] as const;
}

function CopyField({ value, disabled = false }: { value: string; disabled?: boolean }) {
    const t = useTranslation();
    const colors = useColors();
    const [copied, copy] = useCopy();
    const copiedColor = copied ? colors.income : colors.tint;

    return (
        <View className="bg-surface-secondary flex-row items-center gap-2 rounded-xl px-3 py-2.5">
            <Text className="text-foreground text-subtitle flex-1 font-mono" selectable>
                {value}
            </Text>
            <Pressable
                accessibilityLabel={t("settings.assistants.copy")}
                accessibilityRole="button"
                className="active:opacity-60"
                disabled={disabled}
                onPress={() => copy(value)}
            >
                <HugeiconsIcon
                    color={disabled ? colors.subtle : copiedColor}
                    icon={copied ? Tick02Icon : Copy01Icon}
                    size={18}
                    strokeWidth={2.2}
                />
            </Pressable>
        </View>
    );
}
