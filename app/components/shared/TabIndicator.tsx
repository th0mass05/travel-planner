"use client";
import { useLayoutEffect, useRef } from "react";

// One underline that slides to the chosen tab, instead of each tab drawing its own and the line jumping.
// Put it inside the (position: relative) row of tabs, and mark each tab with data-tab={its id}.
// It only moves with transform, so it stays smooth; the first placement does not animate.
export default function TabIndicator({ active, className = "h-0.5 bg-stone-900" }: { active: string; className?: string }) {
  const line = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const indicator = line.current, row = indicator?.parentElement;
    if (!indicator || !row) return;
    const place = () => {
      const tab = row.querySelector<HTMLElement>(`[data-tab="${CSS.escape(active)}"]`);
      if (!tab) { indicator.style.opacity = "0"; return; }
      indicator.style.opacity = "1";
      indicator.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
    };
    place();
    // From now on it glides; tabs changing size (fonts arriving, bold labels) keep it lined up
    // (A data attribute, so React changing the class never takes it away)
    const glide = requestAnimationFrame(() => { indicator.dataset.ready = ""; });
    const resized = new ResizeObserver(place);
    row.querySelectorAll("[data-tab]").forEach(tab => resized.observe(tab));
    return () => { cancelAnimationFrame(glide); resized.disconnect(); };
  }, [active]);

  return <span ref={line} aria-hidden className={`tab-indicator pointer-events-none absolute bottom-0 left-0 w-px origin-left ${className}`} />;
}
