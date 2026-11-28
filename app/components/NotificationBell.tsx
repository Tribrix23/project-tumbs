"use client";

import { useState } from "react";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  unread: boolean;
}

export function NotificationBell({
  items,
}: {
  items: NotificationItem[];
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(items);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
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
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-2xl bg-white shadow-2xl border border-[#132337]/15 z-50 overflow-hidden">
          <div className="px-4 py-3 bg-[#132337] text-white flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Notifications ({unreadCount} unread)
            </span>
            <button
              type="button"
              onClick={markAllRead}
              className="text-[11px] text-[#d4a037] hover:underline font-semibold cursor-pointer"
            >
              Mark all read
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#132337]/10">
            {notifications.map((item) => (
              <div
                key={item.id}
                onClick={() =>
                  setNotifications((prev) =>
                    prev.map((n) =>
                      n.id === item.id ? { ...n, unread: false } : n
                    )
                  )
                }
                className={`p-3.5 text-xs transition-colors cursor-pointer ${
                  item.unread
                    ? "bg-[#f4f6f9] hover:bg-[#e9eef5]"
                    : "bg-white hover:bg-[#f9fafb]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[#132337]">{item.title}</p>
                  <span className="shrink-0 text-[10px] text-[#132337]/50">
                    {item.timeAgo}
                  </span>
                </div>
                <p className="mt-1 text-[#132337]/75 leading-relaxed">
                  {item.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
