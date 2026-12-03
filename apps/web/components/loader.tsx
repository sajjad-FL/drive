import type { ReactNode } from "react";

/** A page or a section on its way: the logo car inside a turning ring. */
export function Loader({ label, small = false }: { label: string; small?: boolean }) {
  return (
    <div
      role="status"
      className={`flex w-full flex-col items-center justify-center gap-4 text-center ${small ? "py-8" : "min-h-[50dvh] py-12"}`}
    >
      <span className="loader-ring" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M6.2 6.5A2 2 0 0 1 8 5.3h8a2 2 0 0 1 1.8 1.2L19.3 10H20a1 1 0 0 1 0 2h-.2l.2.8V17a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4.2l.2-.8H4a1 1 0 0 1 0-2h.7Zm1.4.8L6.6 10h10.8l-1-2.7a.6.6 0 0 0-.6-.4H8.2a.6.6 0 0 0-.6.4ZM7 12.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm10 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM9.5 13a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1Z" />
        </svg>
      </span>
      <span className="text-[0.9375rem] font-semibold text-muted">{label}</span>
    </div>
  );
}

/** Grey shapes where the content will be. The label is for screen readers. */
function Shapes({
  label,
  className,
  children,
}: {
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function Bone({ className }: { className: string }) {
  return <span aria-hidden="true" className={`bone block ${className}`} />;
}

/** The results page: trip bar, filters, and three vehicles. */
export function ResultsLoader() {
  return (
    <Shapes
      label="Loading vehicles…"
      className="mx-auto grid w-full max-w-7xl gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <Bone className="h-16 w-full rounded-[18px] lg:col-span-2 lg:rounded-full" />
      <Bone className="hidden h-[32rem] rounded-[22px] lg:block" />
      <span className="flex flex-col gap-4">
        <Bone className="h-9 w-56 rounded-xl" />
        <RowBones count={3} />
      </span>
    </Shapes>
  );
}

/** Rows of cards: bookings, desk lists. */
export function RowsLoader({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <Shapes label={label} className="flex w-full flex-col gap-4">
      <RowBones count={count} />
    </Shapes>
  );
}

function RowBones({ count }: { count: number }) {
  return Array.from({ length: count }, (_, at) => (
    <span
      key={at}
      className="flex gap-4 rounded-[20px] border border-line bg-white p-3.5"
      aria-hidden="true"
    >
      <Bone className="h-28 w-28 shrink-0 rounded-2xl md:h-36 md:w-44" />
      <span className="flex flex-1 flex-col justify-center gap-3">
        <Bone className="h-5 w-2/3 rounded-lg" />
        <Bone className="h-4 w-1/2 rounded-lg" />
        <Bone className="h-4 w-1/3 rounded-lg" />
      </span>
    </span>
  ));
}

/** Tiles side by side: vehicle types, dealers. */
export function TilesLoader({ label }: { label: string }) {
  return (
    <Shapes label={label} className="flex w-full flex-col gap-4">
      <Bone className="h-8 w-44 rounded-xl" />
      <span className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Bone className="h-44 rounded-[20px]" />
        <Bone className="h-44 rounded-[20px]" />
        <Bone className="h-44 rounded-[20px] max-sm:hidden" />
        <Bone className="h-44 rounded-[20px] max-lg:hidden" />
      </span>
    </Shapes>
  );
}

/** One vehicle: photo, then details beside it. */
export function VehicleLoader() {
  return (
    <Shapes
      label="Loading this vehicle…"
      className="mx-auto grid w-full max-w-5xl gap-5 md:grid-cols-2"
    >
      <Bone className="h-64 rounded-[22px] md:h-96" />
      <span className="flex flex-col gap-4">
        <Bone className="h-9 w-2/3 rounded-xl" />
        <Bone className="h-5 w-1/3 rounded-lg" />
        <Bone className="h-24 rounded-[20px]" />
        <Bone className="h-40 rounded-[20px]" />
      </span>
    </Shapes>
  );
}
