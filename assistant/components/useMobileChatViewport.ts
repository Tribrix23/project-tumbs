"use client";

import { useEffect, useSyncExternalStore, type RefObject } from "react";

const query = "(max-width: 600px)";
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};

export function useMobileChatViewport(open: boolean, root: RefObject<HTMLElement | null>) {
  const mobile = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);

  useEffect(() => {
    const element = root.current;
    if (!open || !mobile || !element) return;
    const viewport = window.visualViewport;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Track the visible area when browser chrome or the software keyboard changes.
        // Leave pinch-zoom behavior to the browser.
        if (viewport && viewport.scale !== 1) return;
        element.style.setProperty("--assistant-mobile-height", `${viewport?.height ?? window.innerHeight}px`);
        element.style.setProperty("--assistant-mobile-top", `${viewport?.offsetTop ?? 0}px`);
      });
    };
    const pageY = window.scrollY;
    const pageHash = window.location.hash;
    const body = document.body;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    body.style.position = "fixed";
    body.style.top = `-${pageY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    const background: Array<{ element: HTMLElement; inert: boolean }> = [];
    let branch = element;
    while (branch.parentElement) {
      const parent = branch.parentElement;
      for (const sibling of parent.children) {
        if (sibling instanceof HTMLElement && sibling !== branch && !["SCRIPT", "STYLE", "LINK"].includes(sibling.tagName)) {
          background.push({ element: sibling, inert: sibling.inert });
          sibling.setAttribute("inert", "");
        }
      }
      if (parent === body) break;
      branch = parent;
    }
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      element.style.removeProperty("--assistant-mobile-height");
      element.style.removeProperty("--assistant-mobile-top");
      for (const item of background) {
        if (item.inert) item.element.setAttribute("inert", "");
        else item.element.removeAttribute("inert");
      }
      Object.assign(body.style, previous);
      if (window.location.hash === pageHash) window.scrollTo({ top: pageY, behavior: "instant" });
      else document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ behavior: "instant" });
    };
  }, [open, mobile, root]);

  return mobile;
}
