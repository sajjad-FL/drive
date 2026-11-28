import Constants from "expo-constants";

type MobileExtra = {
  mapboxToken?: string;
  apiUrl?: string;
};

export function publicConfig(): { mapboxToken: string; apiUrl: string } {
  const extra = Constants.expoConfig?.extra as MobileExtra | undefined;
  return {
    mapboxToken: extra?.mapboxToken ?? "",
    apiUrl: extra?.apiUrl || "http://localhost:4000",
  };
}
