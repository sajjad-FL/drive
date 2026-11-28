import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useNetworkState } from "expo-network";
import { ApiError } from "@/auth/api";
import { t } from "@/i18n";
import { loadDesk, type ShopDesk } from "./api";

export function useDesk(): {
  desk: ShopDesk | null;
  error: string;
  loading: boolean;
  reload: () => void;
} {
  const network = useNetworkState();
  const offline = network.isConnected === false;
  const [desk, setDesk] = useState<ShopDesk | null>(null);
  const [error, setError] = useState("");
  const apply = useCallback((next: { desk: ShopDesk | null; error: string }) => {
    if (next.desk) setDesk(next.desk);
    setError(next.error);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void pull(offline).then((next) => {
        if (!cancelled) apply(next);
      });
      return () => {
        cancelled = true;
      };
    }, [apply, offline]),
  );

  const reload = useCallback(() => {
    void pull(offline).then(apply);
  }, [apply, offline]);

  return { desk, error, loading: !desk && error === "", reload };
}

async function pull(offline: boolean): Promise<{ desk: ShopDesk | null; error: string }> {
  if (offline) return { desk: null, error: t("offline") };
  try {
    return { desk: await loadDesk(), error: "" };
  } catch (error) {
    if (error instanceof ApiError && error.offline)
      return { desk: null, error: t("offline") };
    return {
      desk: null,
      error: error instanceof ApiError ? error.message : t("somethingWrong"),
    };
  }
}
