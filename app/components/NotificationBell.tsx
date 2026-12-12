"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  imageUrl?: string;
  timeAgo: string;
  unread: boolean;
}

function UnreadNotificationBadge({ count }: { count: number }) {
  const badgeRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const badge = badgeRef.current;
    const ring = ringRef.current;
    if (!badge || !ring) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timing = { duration: 1500, iterations: Infinity };
    let animations: Animation[] = [];

    const updatePulse = () => {
      animations.forEach((animation) => animation.cancel());
      animations = [];
      if (reducedMotion.matches) return;

      animations = [
        badge.animate([
          { offset: 0, transform: "scale(1)", easing: "ease-out" },
          { offset: 0.18, transform: "scale(1.12)", easing: "ease-in-out" },
          { offset: 0.48, transform: "scale(1)" },
          { offset: 1, transform: "scale(1)" },
        ], timing),
        ring.animate([
          { offset: 0, transform: "scale(1)", opacity: 0.85, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
          { offset: 0.5, transform: "scale(1.95)", opacity: 0 },
          { offset: 1, transform: "scale(1.95)", opacity: 0 },
        ], timing),
      ];
    };

    updatePulse();
    reducedMotion.addEventListener("change", updatePulse);
    return () => {
      reducedMotion.removeEventListener("change", updatePulse);
      animations.forEach((animation) => animation.cancel());
    };
  }, []);

  return (
    <span ref={badgeRef} aria-hidden="true" className="absolute -top-1 -right-1 isolate h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
      <span ref={ringRef} className="notification-unread-ring pointer-events-none absolute inset-0 -z-10 rounded-full border-2 border-red-600/80 opacity-0" />
      {count}
    </span>
  );
}

export function NotificationBell({
  items,
  loading = false,
  onMarkRead,
  onMarkAllRead,
}: {
  items: NotificationItem[];
  loading?: boolean;
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, boolean>
  >({});
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(
    null
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        open &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const notifications = items.map((n) => ({
    ...n,
    unread: n.id in localOverrides ? localOverrides[n.id] : n.unread,
  }));

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    const next: Record<string, boolean> = {};
    for (const n of notifications) {
      next[n.id] = false;
    }
    setLocalOverrides(next);
    onMarkAllRead?.();
  };

  const handleOpenNotification = (item: NotificationItem) => {
    setLocalOverrides((prev) => ({ ...prev, [item.id]: false }));
    onMarkRead?.(item.id);
    setOpen(false);
    setSelectedNotif({ ...item, unread: false });
  };

  return (
    <div ref={containerRef} className="shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="relative inline-flex items-center justify-center h-9 w-9 rounded-full border border-[#132337]/15 bg-white text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.9}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unreadCount > 0 && <UnreadNotificationBadge count={unreadCount} />}
      </button>

      {open && (
        // Both dashboard headers are positioned and provide the panel's containing block.
        <div id={panelId} className="absolute inset-x-3 top-full z-50 mt-2 flex max-h-[calc(100dvh-5.25rem)] flex-col overflow-hidden rounded-2xl border border-[#132337]/15 bg-white shadow-2xl sm:left-auto sm:right-8 sm:w-96">
          <div className="flex shrink-0 items-center justify-between gap-3 bg-[#132337] px-4 py-3 text-white">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Notifications ({unreadCount} unread)
            </span>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="shrink-0 cursor-pointer text-[11px] font-semibold text-[#d4a037] hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="min-h-0 max-h-72 divide-y divide-[#132337]/10 overflow-y-auto overscroll-contain">
            {loading ? (
              <div className="p-4 space-y-2.5 animate-pulse">
                <div className="h-3 w-40 rounded bg-[#132337]/10" />
                <div className="h-2.5 w-full rounded bg-[#132337]/10" />
                <div className="h-2.5 w-2/3 rounded bg-[#132337]/10" />
              </div>
            ) : notifications.length > 0 ? (
              notifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleOpenNotification(item)}
                  className={`p-3.5 text-xs transition-colors cursor-pointer ${
                    item.unread
                      ? "bg-[#f4f6f9] hover:bg-[#e9eef5]"
                      : "bg-white hover:bg-[#f9fafb]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 font-semibold text-[#132337]">
                      {item.unread && (
                        <span className="h-2 w-2 rounded-full bg-[#d4a037] shrink-0" />
                      )}
                      <span className="min-w-0 wrap-anywhere">{item.title}</span>
                    </p>
                    <span className="shrink-0 text-[10px] text-[#132337]/50">
                      {item.timeAgo}
                    </span>
                  </div>
                  <p className="mt-1 text-[#132337]/75 leading-relaxed line-clamp-2">
                    {item.message}
                  </p>
                </div>
              ))
            ) : (
              <p className="p-6 text-xs text-center text-[#132337]/55">
                No notifications to show.
              </p>
            )}
          </div>
        </div>
      )}

      {selectedNotif && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setSelectedNotif(null)}
        >
          <div
            className="w-full max-w-2xl sm:max-w-3xl rounded-2xl bg-white shadow-2xl border border-[#132337]/15 overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedNotif.imageUrl ? (
              <div className="relative h-64 sm:h-80 w-full bg-[#132337] shrink-0">
                <Image
                  src={
                    imgFailed
                      ? "/ChatGPT Image Nov 27, 2026, 05_24_50 PM.png"
                      : selectedNotif.imageUrl
                  }
                  alt={selectedNotif.title}
                  fill
                  onError={() => setImgFailed(true)}
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#132337]/85 via-[#132337]/20 to-transparent" />
                <button
                  type="button"
                  onClick={() => setSelectedNotif(null)}
                  aria-label="Close notification"
                  className="absolute top-4 right-4 h-9 w-9 rounded-full bg-black/55 text-white hover:bg-black/80 flex items-center justify-center text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
                <div className="absolute bottom-4 left-6 right-6">
                  <span className="inline-block rounded-full bg-[#d4a037] text-[#0c1826] px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                    JDJS University Notice &bull; {selectedNotif.timeAgo}
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-6 py-4 bg-[#132337] text-white flex items-center justify-between shrink-0">
                <span className="inline-block rounded-full bg-[#d4a037] text-[#0c1826] px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                  JDJS University Notice &bull; {selectedNotif.timeAgo}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedNotif(null)}
                  aria-label="Close notification"
                  className="h-8 w-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-4 overflow-y-auto">
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
                {selectedNotif.title}
              </h3>
              <p className="text-sm sm:text-base text-[#132337]/80 leading-relaxed whitespace-pre-line">
                {selectedNotif.message}
              </p>
              <div className="pt-4 flex justify-end border-t border-[#132337]/10">
                <button
                  type="button"
                  onClick={() => setSelectedNotif(null)}
                  className="rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white px-6 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
