"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

interface NavigationContextValue {
  navigateTo: (href: string, label?: string) => void;
  isNavigating: boolean;
}

const NavigationContext = createContext<NavigationContextValue>({
  navigateTo: () => {},
  isNavigating: false,
});

export function useNavigationLoader() {
  return useContext(NavigationContext);
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [label, setLabel] = useState("Loading JDJS University...");

  const startTimeRef = useRef<number>(0);
  const targetPathRef = useRef<string | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  };

  const navigateTo = useCallback(
    (href: string, nextLabel = "Loading JDJS University...") => {
      clearTimers();
      setLabel(nextLabel);
      setFadingOut(false);
      setVisible(true);
      startTimeRef.current = Date.now();
      targetPathRef.current = href;
      router.push(href);
    },
    [router]
  );

  useEffect(() => {
    if (!visible || !targetPathRef.current) return;
    if (pathname === targetPathRef.current) {
      const elapsed = Date.now() - startTimeRef.current;
      const remaining = Math.max(0, 1500 - elapsed);

      fadeTimerRef.current = setTimeout(() => {
        setFadingOut(true);
        hideTimerRef.current = setTimeout(() => {
          setVisible(false);
          setFadingOut(false);
          targetPathRef.current = null;
        }, 500);
      }, remaining);
    }
  }, [pathname, visible]);

  useEffect(() => {
    const reset = () => {
      clearTimers();
      setVisible(false);
      setFadingOut(false);
      targetPathRef.current = null;
    };
    window.addEventListener("pageshow", reset);
    window.addEventListener("popstate", reset);
    return () => {
      clearTimers();
      window.removeEventListener("pageshow", reset);
      window.removeEventListener("popstate", reset);
    };
  }, []);

  return (
    <NavigationContext.Provider
      value={{ navigateTo, isNavigating: visible }}
    >
      {children}
      {visible && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1826] text-white transition-opacity duration-500 ${
            fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <div className="relative flex items-center justify-center">
            <div className="h-20 w-20 rounded-full border-2 border-[#d4a037]/30 border-t-[#d4a037] animate-spin" />
            <div className="absolute h-13 w-13 rounded-xl bg-[#162638] p-2 shadow-lg ring-1 ring-white/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University"
                width={40}
                height={40}
                className="h-full w-full object-contain"
                priority
              />
            </div>
          </div>
          <p className="mt-5 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold">
            {label}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Please wait a moment</p>
        </div>
      )}
    </NavigationContext.Provider>
  );
}
