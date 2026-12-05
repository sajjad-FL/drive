"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { markNotificationsRead, type Notice } from "../app/notifications/actions";

/**
 * Header bell. The list is already loaded; opening it marks those updates read.
 * Wide screens: a dropdown under the bell. Phones: a full-width sheet over a dimmed page,
 * drawn on the body because the header's blur would trap a fixed panel inside it.
 */
export function NotificationBell({
  notices,
  error,
}: {
  notices: Notice[];
  error: string;
}) {
  const [unread, setUnread] = useState(notices.filter((notice) => !notice.read).length);
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  useEffect(() => {
    const query = window.matchMedia("(max-width: 47.99rem)");
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Escape closes it, and on a phone the page behind does not scroll while it is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const before = document.documentElement.style.overflow;
    if (phone) document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = before;
    };
  }, [open, phone]);

  const panel = (className: string) => (
    <div role="region" aria-label="Notifications" className={className}>
      <div className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-4">
        <p className="flex items-center gap-2 text-base font-extrabold text-navy">
          Updates
          {notices.length > 0 ? (
            <span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-bold text-blue">
              {notices.length}
            </span>
          ) : null}
        </p>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="flex! size-10 items-center justify-center rounded-full! border-0! bg-transparent! p-0! text-muted! hover:bg-mist! hover:text-navy!"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className="flex flex-col overflow-y-auto overscroll-contain">
        {error ? (
          <p role="alert" className="px-4 py-6 text-sm leading-6 text-[#9f1239]">
            {error}
          </p>
        ) : notices.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-sky text-blue">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </span>
            <p className="text-[0.9375rem] font-bold text-navy">You&apos;re all caught up</p>
            <p className="max-w-60 text-sm leading-6 text-muted">
              Booking updates and reminders show up here.
            </p>
          </div>
        ) : (
          <ul>
            {notices.map((notice) => (
              <li key={notice.id} className="border-b border-line last:border-b-0">
                <NoticeRow notice={notice} onOpen={close} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <details
      ref={ref}
      className="group relative"
      onToggle={(event) => {
        const isOpen = event.currentTarget.open;
        setOpen(isOpen);
        if (!isOpen || unread === 0) return;
        setUnread(0);
        void markNotificationsRead(
          notices.filter((notice) => !notice.read).map((notice) => notice.id),
        );
      }}
    >
      <summary
        aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
        className="relative flex size-11 cursor-pointer list-none items-center justify-center rounded-xl text-blue hover:bg-mist [&::-webkit-details-marker]:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-7 md:size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 ? (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </summary>
      {phone
        ? open
          ? createPortal(
              <>
                <button
                  type="button"
                  aria-label="Close notifications"
                  tabIndex={-1}
                  onClick={close}
                  className="fixed! inset-0! z-50 block! h-auto! w-auto! rounded-none! border-0! bg-[#0f172a]/35! p-0! backdrop-blur-[2px]"
                />
                {panel(
                  "fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 flex max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)]",
                )}
              </>,
              document.body,
            )
          : null
        : panel(
            "absolute top-12 right-0 z-40 flex max-h-[min(26rem,70dvh)] w-88 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_16px_40px_rgba(15,23,42,0.12)]",
          )}
    </details>
  );
}

function NoticeRow({ notice, onOpen }: { notice: Notice; onOpen: () => void }) {
  const href = webHref(notice.href);
  const body = (
    <>
      <span className="block text-sm font-semibold text-navy">{notice.title}</span>
      <span className="mt-1 block text-sm leading-6 text-muted">{notice.body}</span>
      {notice.createdAt ? (
        <span className="mt-1 block text-xs font-medium text-muted">
          {when(notice.createdAt)}
        </span>
      ) : null}
    </>
  );
  return href ? (
    <Link href={href} onClick={onOpen} className="block px-4 py-3 hover:bg-mist">
      {body}
    </Link>
  ) : (
    <div className="px-4 py-3">{body}</div>
  );
}

/** Mobile deep links become the website's pages. Anything else stays closed. */
function webHref(path: string): string {
  if (path.startsWith("/bookings/")) return `/account${path}`;
  if (path === "/account" || path.startsWith("/account/")) return path;
  if (path.startsWith("/partner")) return "/partner";
  if (path.startsWith("/admin")) return "/admin";
  return "";
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
