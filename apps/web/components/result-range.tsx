"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { KM_MAX } from "../lib/search-limits";

type Range = { km: number; setKm: (km: number) => void };

const RangeContext = createContext<Range>({ km: KM_MAX, setKm: () => {} });

/** The distance slider's value, shared with the list so it follows the handle. */
export function RangeProvider({ km, children }: { km: number; children: ReactNode }) {
  const [live, setLive] = useState(km);
  const [seen, setSeen] = useState(km);
  // The search itself changed, for example through Clear all.
  if (seen !== km) {
    setSeen(km);
    setLive(km);
  }
  return <RangeContext value={{ km: live, setKm: setLive }}>{children}</RangeContext>;
}

export function useRange(): Range {
  return useContext(RangeContext);
}

export function inRange(distance: number | undefined, km: number): boolean {
  return km >= KM_MAX || distance == null || distance <= km;
}

/** Shows its vehicle only while it is inside the chosen distance. */
export function InRange({
  distance,
  children,
}: {
  distance?: number;
  children: ReactNode;
}) {
  const { km } = useRange();
  return inRange(distance, km) ? children : null;
}

/** "3 vehicles in Guwahati", counted inside the chosen distance. */
export function RangeCount({
  distances,
  town,
  noun = "vehicle",
}: {
  distances: (number | undefined)[];
  town: string;
  noun?: "vehicle" | "dealer";
}) {
  const { km } = useRange();
  const count = distances.filter((distance) => inRange(distance, km)).length;
  return (
    <span aria-live="polite">
      {count} {count === 1 ? noun : `${noun}s`} in {town}
    </span>
  );
}

/** Below the list: a note when nothing is in range, or the date tip when the search found little. */
export function RangeNote({
  distances,
  few,
}: {
  distances: (number | undefined)[];
  few: ReactNode;
}) {
  const { km } = useRange();
  const count = distances.filter((distance) => inRange(distance, km)).length;
  if (count === 0) {
    const nearest = Math.min(...distances.map((distance) => distance ?? 0));
    return (
      <div className="flex flex-col items-center gap-1 rounded-[22px] border border-line bg-white px-6 py-10 text-center">
        <p className="text-lg font-extrabold">No vehicle within {km} km</p>
        <p className="text-[0.9375rem] text-muted">
          The nearest is {nearest} km away. Move the distance slider to see it.
        </p>
      </div>
    );
  }
  return distances.length < 3 ? few : null;
}
