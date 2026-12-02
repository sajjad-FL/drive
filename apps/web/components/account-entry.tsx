import Link from "next/link";
import { cookies } from "next/headers";
import { Icon } from "./brand";

const headerClass =
  "ml-2 inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white";

function UserBadge() {
  return (
    <span className="flex size-7 items-center justify-center rounded-full border-2 border-white/90">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
        <circle cx="12" cy="8.5" r="4" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0Z" />
      </svg>
    </span>
  );
}
const tabClass =
  "inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted";

async function hasSession(): Promise<boolean> {
  return Boolean((await cookies()).get("dk_access")?.value);
}

export function HeaderAccountFallback() {
  return (
    <Link href="/login" className={headerClass}>
      <UserBadge />
      Sign In
    </Link>
  );
}

export async function HeaderAccountLink() {
  const signedIn = await hasSession();
  return (
    <Link href={signedIn ? "/account" : "/login"} className={headerClass}>
      <UserBadge />
      {signedIn ? "Account" : "Sign In"}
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
