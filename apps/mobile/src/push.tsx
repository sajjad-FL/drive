import { useEffect, useState } from "react";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { type Href, router } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";
import { t } from "@/i18n";
import { Button, colors } from "@/ui";

let deviceToken = "";

export function currentPushToken(): string {
  return deviceToken;
}

export function forgetPushToken(): void {
  deviceToken = "";
}

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

const BOOKING_PATH =
  /^\/$|^\/sos$|^\/(?:bookings|partner\/handover|partner\/return|vehicles)\/[A-Za-z0-9-]+$/;

export function useNotificationOpens(): void {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const open = (notification: Notifications.Notification) => {
      const url = notification.request.content.data?.url;
      if (typeof url !== "string" || !BOOKING_PATH.test(url)) return;
      router.push(url as Href);
      Notifications.clearLastNotificationResponse();
    };
    const last = Notifications.getLastNotificationResponse();
    if (last?.notification) open(last.notification);
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        open(response.notification);
      },
    );
    return () => subscription.remove();
  }, []);
}

type Phase = "ask" | "off" | "on" | "skip";

export function PushPrompt() {
  const [phase, setPhase] = useState<Phase>("skip");

  useEffect(() => {
    let gone = false;
    void pushPhase().then((next) => {
      if (!gone) setPhase(next);
    });
    return () => {
      gone = true;
    };
  }, []);

  if (phase === "off") return <Text style={styles.reason}>{t("pushOff")}</Text>;
  if (phase !== "ask") return null;
  return (
    <View style={styles.box}>
      <Text style={styles.reason}>{t("pushReason")}</Text>
      <Button
        label={t("pushAllow")}
        onPress={() => {
          void allowPush().then(setPhase);
        }}
      />
    </View>
  );
}

async function pushPhase(): Promise<Phase> {
  if (Platform.OS === "web") return "skip";
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") {
    const saved = await registerPushToken();
    return saved ? "on" : "ask";
  }
  if (status === "denied") return "off";
  return "ask";
}

async function allowPush(): Promise<Phase> {
  if (Platform.OS === "web") return "skip";
  await ensureChannel();
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return "off";
  const saved = await registerPushToken();
  return saved ? "on" : "ask";
}

async function registerPushToken(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  // ponytail: no EAS project id means no Expo push token. The permission still stands.
  if (!projectId) return true;
  try {
    await ensureChannel();
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    deviceToken = token;
    const { apiJson } = await import("@/auth/api");
    await apiJson("/notifications/push-token", {
      method: "POST",
      auth: true,
      body: { token },
    });
    return true;
  } catch {
    return false;
  }
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Bookings",
    // eslint-disable-next-line import/namespace -- AndroidImportance is exported; the rule cannot see it
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  reason: { color: colors.navy, fontSize: 16, lineHeight: 24 },
});
