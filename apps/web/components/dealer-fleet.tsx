"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";

const TypeContext = createContext("");

/** Type tabs filter already-loaded cards in the browser — no new API call. */
export function DealerFleet({
  tabs,
  freeCount,
  children,
}: {
  tabs: { id: string; label: string; count: number }[];
  freeCount: number | null;
  children: ReactNode;
}) {
  const [type, setType] = useState("");
  const selected = tabs.some((tab) => tab.id === type && tab.id !== "") ? type : "";

  return (
    <>
      <div className="-mb-1 flex items-end justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">Vehicles at this shop</h2>
        {freeCount != null ? (
          <span className="mb-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-1 text-xs font-bold text-ok">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
            {freeCount} free tomorrow
          </span>
        ) : null}
      </div>
      {tabs.length > 2 ? (
        <nav
          className="flex gap-1 rounded-2xl bg-[#e9eef6] p-1"
          aria-label="Vehicle type"
        >
          {tabs.map((tab) => {
            const current = selected === tab.id;
            return (
              <button
                key={tab.label}
                type="button"
                aria-pressed={current}
                onClick={() => setType(tab.id)}
                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm transition-colors ${
                  current
                    ? "bg-white font-extrabold text-navy shadow-[0_1px_2px_rgba(9,38,91,0.08),0_4px_12px_rgba(9,38,91,0.08)]"
                    : "font-semibold text-muted hover:bg-white/60 hover:text-navy"
                }`}
              >
                {tab.label}
                <span
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-px text-[11px] font-bold ${
                    current ? "bg-blue text-white" : "bg-white/80 text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      ) : null}
      <TypeContext.Provider value={selected}>
        <div className="grid gap-4">{children}</div>
      </TypeContext.Provider>
    </>
  );
}

/** Hides a card when another vehicle type tab is selected. */
export function DealerFleetItem({
  type,
  children,
}: {
  type: string;
  children: ReactNode;
}) {
  const selected = useContext(TypeContext);
  if (selected && selected !== type) return null;
  return children;
}
