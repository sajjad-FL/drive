import { useCallback, useEffect, useState } from "react";
import { useNetworkState } from "expo-network";
import type { SessionUser } from "@drivekhom/shared";
import { restoreSession } from "@/auth/api";
import { getSessionUser, onSessionChange } from "@/auth/session";
import { CustomerHome, SignedIn } from "@/home";
import { t } from "@/i18n";
import { Login } from "@/login";
import { onSignInAsked, TabShell } from "@/tab-bar";
import { Notice } from "@/ui";

type Phase =
  | { kind: "loading" }
  | { kind: "offline" }
  | { kind: "error" }
  | { kind: "out" }
  | { kind: "login" }
  | { kind: "in"; user: SessionUser };

type Restored = Awaited<ReturnType<typeof restoreSession>>;

export default function HomeScreen() {
  const network = useNetworkState();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const offline = network.isConnected === false;

  const show = useCallback((result: Restored) => {
    if (result === "in") {
      const user = getSessionUser();
      setPhase(user ? { kind: "in", user } : { kind: "out" });
      return;
    }
    if (result === "offline") setPhase({ kind: "offline" });
    else if (result === "error") setPhase({ kind: "error" });
    else setPhase({ kind: "out" });
  }, []);

  const restore = useCallback(() => {
    void restoreSession(offline).then(show);
  }, [offline, show]);

  useEffect(() => {
    let cancelled = false;
    void restoreSession(offline).then((result) => {
      if (!cancelled) show(result);
    });
    return () => {
      cancelled = true;
    };
  }, [offline, show]);

  // Profile can sign out from another screen; follow it here.
  useEffect(
    () =>
      onSessionChange((user) => {
        if (!user) setPhase((now) => (now.kind === "in" ? { kind: "out" } : now));
      }),
    [],
  );

  // Bookings and Profile send signed-out people here to sign in.
  useEffect(
    () =>
      onSignInAsked(() =>
        setPhase((now) => (now.kind === "out" ? { kind: "login" } : now)),
      ),
    [],
  );

  if (phase.kind === "loading") return <Notice text={t("loading")} />;
  if (phase.kind === "offline") {
    return <Notice text={t("offline")} action={t("tryAgain")} onAction={restore} />;
  }
  if (phase.kind === "error") {
    return (
      <Notice text={t("somethingWrong")} action={t("tryAgain")} onAction={restore} />
    );
  }
  if (phase.kind === "login") {
    return (
      <Login
        onSignedIn={(user) => setPhase({ kind: "in", user })}
        onBack={() => setPhase({ kind: "out" })}
      />
    );
  }
  if (phase.kind === "out") {
    return (
      <TabShell active="home">
        <CustomerHome user={null} onSignIn={() => setPhase({ kind: "login" })} />
      </TabShell>
    );
  }
  if (phase.user.role === "customer") {
    return (
      <TabShell active="home">
        <CustomerHome user={phase.user} />
      </TabShell>
    );
  }
  return <SignedIn user={phase.user} onSignedOut={() => setPhase({ kind: "out" })} />;
}
