import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { SessionUser } from "@drivekhom/shared";

const REFRESH_KEY = "drivekhom.refresh";

let accessToken: string | null = null;
let currentUser: SessionUser | null = null;
// ponytail: SecureStore is native-only. The web preview keeps the refresh token in memory.
let webRefresh: string | null = null;
const listeners = new Set<(user: SessionUser | null) => void>();

/** Called when someone signs in or out, so tab screens can follow the session. */
export function onSessionChange(
  listener: (user: SessionUser | null) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(): void {
  for (const listener of listeners) listener(currentUser);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getSessionUser(): SessionUser | null {
  return currentUser;
}

export async function saveMobileSession(session: {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}): Promise<void> {
  accessToken = session.accessToken;
  currentUser = session.user;
  await writeRefresh(session.refreshToken);
  emit();
}

export async function readRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return webRefresh;
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function clearMobileSession(): Promise<void> {
  accessToken = null;
  currentUser = null;
  webRefresh = null;
  emit();
  if (Platform.OS === "web") return;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

async function writeRefresh(token: string): Promise<void> {
  if (Platform.OS === "web") {
    webRefresh = token;
    return;
  }
  await SecureStore.setItemAsync(REFRESH_KEY, token);
}
