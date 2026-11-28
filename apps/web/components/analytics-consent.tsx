"use client";

import Link from "next/link";
import Script from "next/script";
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "drivekhom-analytics-consent";

type Choice = "granted" | "denied";

let memory: Choice | null | undefined;
const listeners = new Set<() => void>();

function storedChoice(): Choice | null {
  if (memory !== undefined) return memory;
  if (typeof window === "undefined") return null;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  memory = saved === "granted" || saved === "denied" ? saved : null;
  return memory;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: Choice): void {
  memory = next;
  window.localStorage.setItem(STORAGE_KEY, next);
  for (const listener of listeners) listener();
}

export function AnalyticsConsent({ measurementId }: { measurementId: string }) {
  const id = measurementId.trim();
  const enabled = /^G-[A-Za-z0-9]{4,}$/.test(id);
  const choice = useSyncExternalStore(subscribe, storedChoice, () => null);

  if (!enabled) return null;

  return (
    <>
      {choice === "granted" ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
            strategy="afterInteractive"
          />
          <Script id="drivekhom-ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(id)});`}
          </Script>
        </>
      ) : null}
      {choice === null ? (
        <div
          role="region"
          aria-label="Analytics"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-navy/10 bg-white"
        >
          <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 py-4">
            <p id="analytics-consent-copy" className="text-base leading-6 text-navy">
              This site can count visits with Google Analytics. The script stays off until
              you agree. Agreeing loads it and sets analytics cookies.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="inline-flex min-h-12 items-center rounded-[10px] bg-blue px-4 text-base font-semibold text-white"
                onClick={() => publish("granted")}
              >
                Agree
              </button>
              <button
                type="button"
                className="inline-flex min-h-12 items-center rounded-full border border-navy/20 px-4 text-base font-semibold text-navy"
                onClick={() => publish("denied")}
              >
                No thanks
              </button>
              <Link
                href="/privacy"
                className="inline-flex min-h-12 items-center text-base font-semibold text-blue"
              >
                Privacy
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
