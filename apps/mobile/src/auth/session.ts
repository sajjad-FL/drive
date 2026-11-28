import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { SessionUser } from "@drivekhom/shared";

const REFRESH_KEY = "drivekhom.refresh";

let accessToken: string | null = null;
let currentUser: SessionUser | null = null;
// ponytail: SecureStore is native-only. The web preview keeps the refresh token in memory.
let webRefresh: string | null = null;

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
}

export async function readRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return webRefresh;
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function clearMobileSession(): Promise<void> {
  accessToken = null;
  currentUser = null;
  webRefresh = null;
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
