"use client";

import Link from "next/link";
import { useState } from "react";
import { markNotificationsRead, type Notice } from "../app/notifications/actions";

/** Header bell. The list is already loaded; opening it marks those updates read. */
export function NotificationBell({
  notices,
  error,
}: {
  notices: Notice[];
  error: string;
}) {
  const [unread, setUnread] = useState(notices.filter((notice) => !notice.read).length);

  return (
    <details
      className="group relative"
      onToggle={(event) => {
        const open = event.currentTarget.open;
        if (!open || unread === 0) return;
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
      <div
        role="region"
        aria-label="Notifications"
        className="absolute top-12 right-0 z-40 flex max-h-[min(24rem,70dvh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_16px_40px_rgba(15,23,42,0.12)]"
      >
        <p className="border-b border-line px-4 py-3 text-sm font-semibold text-navy">
          Updates
        </p>
        <div className="flex flex-col overflow-y-auto">
          {error ? (
            <p role="alert" className="px-4 py-6 text-sm leading-6 text-[#9f1239]">
              {error}
            </p>
          ) : notices.length === 0 ? (
            <p className="px-4 py-6 text-sm leading-6 text-muted">No updates yet.</p>
          ) : (
            <ul>
              {notices.map((notice) => (
                <li key={notice.id} className="border-b border-line last:border-b-0">
                  <NoticeRow notice={notice} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}

function NoticeRow({ notice }: { notice: Notice }) {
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
    <Link href={href} className="block px-4 py-3 hover:bg-mist">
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
