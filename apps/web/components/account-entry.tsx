import Link from "next/link";
import { cookies } from "next/headers";
import { Icon } from "./brand";

const headerClass =
  "ml-1 inline-flex min-h-10 items-center rounded-xl bg-blue px-4 text-sm font-semibold text-white";
const tabClass =
  "inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted";

async function hasSession(): Promise<boolean> {
  return Boolean((await cookies()).get("dk_access")?.value);
}

export function HeaderAccountFallback() {
  return (
    <Link href="/login" className={headerClass}>
      Sign in
    </Link>
  );
}

export async function HeaderAccountLink() {
  const signedIn = await hasSession();
  return (
    <Link href={signedIn ? "/account" : "/login"} className={headerClass}>
      {signedIn ? "Account" : "Sign in"}
    </Link>
  );
}

export function TabAccountFallback() {
  return (
    <Link href="/login" className={tabClass}>
      <Icon name="profile" />
      Sign in
    </Link>
  );
}

export async function TabAccountLink() {
  const signedIn = await hasSession();
  return (
    <Link href={signedIn ? "/account" : "/login"} className={tabClass}>
      <Icon name="profile" />
      {signedIn ? "Profile" : "Sign in"}
    </Link>
  );
}
