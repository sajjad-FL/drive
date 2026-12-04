import Image from "next/image";
import type { ReactNode } from "react";

/**
 * The brand road photo: the whole scene on wider screens, and a crop of the SUV across the
 * top on phones. Children sit on top.
 */
export function PhotoBanner({
  children,
  className = "",
  priority = true,
  full = false,
  cover = false,
}: {
  children: ReactNode;
  className?: string;
  priority?: boolean;
  /** Edge to edge under the site header, for the first block on a page. */
  full?: boolean;
  /** Phones: the photo fills the whole banner behind the text, instead of a strip on top. */
  cover?: boolean;
}) {
  return (
    <section
      className={`relative isolate overflow-hidden bg-[#1d2935] md:bg-[#163821] ${
        full ? "left-1/2 -mt-6 w-screen -translate-x-1/2 sm:-mt-8" : "rounded-[28px]"
      } ${className}`}
    >
      <div
        className={`absolute inset-x-0 top-0 -z-10 md:hidden ${cover ? "bottom-0" : "h-[14.375rem]"}`}
      >
        <Image
          src="/art/pack/hero-road-sunset-phone.webp"
          alt=""
          fill
          priority={priority}
          sizes="100vw"
          className="object-cover object-[50%_55%]"
        />
        <div
          className={`absolute inset-0 bg-linear-to-b ${
            cover
              ? "from-[#0b1424]/35 via-[#0b1424]/65 to-[#0b1424]/95"
              : "from-transparent via-[#1d2935]/40 to-[#1d2935]"
          }`}
        />
      </div>
      <Image
        src="/art/pack/hero-road-sunset.webp"
        alt=""
        fill
        priority={priority}
        sizes="100vw"
        className="-z-20 hidden object-cover object-[75%_60%] md:block"
      />
      <div className="absolute inset-0 -z-10 hidden bg-linear-to-r from-[#0b2214]/85 via-[#0b2214]/45 to-transparent md:block" />
      {children}
    </section>
  );
}

/** Small glass badges under a banner title. */
export function BannerBadges({ items }: { items: { icon: ReactNode; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-2 sm:gap-3">
      {items.map((item) => (
        <li
          key={item.label}
          className="inline-flex items-center gap-2 rounded-xl bg-white/10 py-1.5 pr-3.5 pl-1.5 text-[max(0.8125rem,12px)] font-semibold text-white backdrop-blur sm:text-sm"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-white/15 text-[#7fdcff] sm:size-8">
            {item.icon}
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function BannerGlyph({
  name,
}: {
  name: "shield" | "bolt" | "rupee" | "pin" | "calendar";
}) {
  if (name === "bolt") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
        <path d="M13.5 2 4.5 13.5h6L9.5 22l9-11.5h-6Z" />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "shield" ? (
        <>
          <path d="M12 3 4.5 6v5.5c0 4.7 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.8 7.5-9.5V6Z" />
          <path d="m8.8 12 2.2 2.2 4.2-4.4" />
        </>
      ) : name === "rupee" ? (
        <path d="M6 4h12M6 9h12M9 4c5.5 0 5.5 10 0 10H6l8.5 7" />
      ) : name === "pin" ? (
        <>
          <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
          <circle cx="12" cy="10" r="2.2" />
        </>
      ) : (
        <>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </>
      )}
    </svg>
  );
}
