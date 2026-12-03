"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** A thin bar across the top, from a press on a link or a search until the new page is in. */
export function NavProgress() {
  const address = `${usePathname()}?${useSearchParams()}`;
  const [busy, setBusy] = useState(false);
  // A new address means the new page is in.
  const [seen, setSeen] = useState(address);
  if (seen !== address) {
    setSeen(address);
    setBusy(false);
  }

  useEffect(() => {
    const start = () => setBusy(true);
    const stop = () => setBusy(false);
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented && !(event.target as Element).closest?.("a")) return;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element).closest?.("a");
      if (!link?.href || link.target === "_blank" || link.hasAttribute("download"))
        return;
      const next = new URL(link.href);
      const here = new URL(window.location.href);
      if (next.origin !== here.origin) return;
      if (next.pathname === here.pathname && next.search === here.search) return;
      start();
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (!event.defaultPrevented && form.getAttribute("action") === "/search") start();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener(START, start);
    // Back from a full page load: the old page is shown again as it was left.
    window.addEventListener("pageshow", stop);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener(START, start);
      window.removeEventListener("pageshow", stop);
    };
  }, []);

  // A link that leads nowhere, or back here, must not leave the bar running.
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setBusy(false), 10_000);
    return () => clearTimeout(timer);
  }, [busy]);

  return busy ? (
    <div className="nav-progress" role="progressbar" aria-label="Loading">
      <span />
    </div>
  ) : null;
}

const START = "dwijo:navigate";

/** For navigation that does not come from a link, such as a slider. */
export function startProgress() {
  window.dispatchEvent(new Event(START));
}
