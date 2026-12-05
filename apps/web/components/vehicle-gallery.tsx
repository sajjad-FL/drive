"use client";

import Image from "next/image";
import { useState } from "react";
import type { Photo } from "../lib/listing";

/** Swipeable photos with a "1 / 8" counter. Falls back to the stock picture for the type. */
export function VehicleGallery({
  photos,
  type,
  name,
  badge,
  topBadge,
}: {
  photos: Photo[];
  type: string;
  name: string;
  /** Shown over the bottom-left corner of the photos, such as the dealer. */
  badge?: React.ReactNode;
  /** Shown over the top-left corner, such as the number plate. */
  topBadge?: React.ReactNode;
}) {
  const top = topBadge ? (
    <div className="pointer-events-none absolute top-3 left-3">{topBadge}</div>
  ) : null;
  const [index, setIndex] = useState(0);
  if (photos.length === 0) {
    const art =
      type === "car"
        ? { src: "/art/pack/car-white-suv.webp", width: 495, height: 330 }
        : type === "bike"
          ? { src: "/art/pack/bike-blue.webp", width: 375, height: 345 }
          : { src: "/art/pack/scooty-blue.webp", width: 330, height: 345 };
    return (
      <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-white md:rounded-2xl">
        <Image
          src={art.src}
          alt={name}
          width={art.width}
          height={art.height}
          priority
          sizes="(max-width: 48rem) 90vw, 36rem"
          className="h-4/5 w-auto object-contain mix-blend-multiply"
        />
        {top}
        {badge ? <div className="absolute bottom-3 left-3 max-w-[75%]">{badge}</div> : null}
      </div>
    );
  }
  return (
    <div className="relative">
      <div
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] md:rounded-2xl [&::-webkit-scrollbar]:hidden"
        onScroll={(event) => {
          const node = event.currentTarget;
          setIndex(Math.round(node.scrollLeft / Math.max(1, node.clientWidth)));
        }}
      >
        {photos.map((photo, at) => (
          <Image
            key={photo.url}
            src={photo.url}
            alt={at === 0 ? name : `${name}, photo ${at + 1}`}
            width={960}
            height={720}
            priority={at === 0}
            quality={60}
            sizes="(max-width: 48rem) 100vw, 48rem"
            className="aspect-[4/3] w-full shrink-0 snap-center object-cover"
          />
        ))}
      </div>
      {top}
      {badge ? <div className="absolute bottom-3 left-3 max-w-[70%]">{badge}</div> : null}
      {photos.length > 1 ? (
        <span className="absolute right-3 bottom-3 rounded-full bg-navy/80 px-3 py-1 text-sm font-semibold text-white">
          {Math.min(index + 1, photos.length)} / {photos.length}
        </span>
      ) : null}
    </div>
  );
}

/** Share sheet on phones; copies the link elsewhere. */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Link copied" : "Share"}
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) {
            await navigator.share({ title, url });
            return;
          }
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          // The person closed the share sheet.
        }
      }}
      className="inline-flex size-11 items-center justify-center rounded-xl text-navy hover:bg-mist"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
      </svg>
    </button>
  );
}
