"use client";
import { useEffect, useRef, type ReactNode } from "react";

// How the trip page opens out of the pin and closes back into it.
// Opening starts gently (the page is still being built in those first frames) and eases to a long, soft finish;
// the page also settles from slightly enlarged, so it feels like arriving rather than a flat wipe.
const OPENING = { duration: 820, easing: "cubic-bezier(0.5, 0, 0.12, 1)", from: 1.035 };
const CLOSING = { duration: 600, easing: "cubic-bezier(0.6, 0, 0.3, 1)", to: 0.97 };

export default function Reveal({ phase, onDone, children }: { phase?: "leaving" | "opening" | "closing"; onDone: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);
  useEffect(() => {
    const element = box.current;
    if (!element || (phase !== "opening" && phase !== "closing")) return;
    const top = element.getBoundingClientRect().top;
    const centre = `${innerWidth / 2}px ${innerHeight / 2 - top}px`;
    const shut = `circle(0px at ${centre})`, open = `circle(${Math.hypot(innerWidth, innerHeight) / 2 + 24}px at ${centre})`;
    element.style.transformOrigin = centre;
    const opening = phase === "opening";
    let animation: Animation | null = null;
    let frame = 0;

    const start = () => {
      animation = opening
        ? element.animate(
          { clipPath: [shut, open], transform: [`scale(${OPENING.from})`, "scale(1)"] },
          { duration: OPENING.duration, easing: OPENING.easing },
        )
        : element.animate(
          { clipPath: [open, shut], transform: ["scale(1)", `scale(${CLOSING.to})`] },
          { duration: CLOSING.duration, easing: CLOSING.easing, fill: "forwards" },
        );
      element.style.clipPath = "";
      animation.onfinish = () => done.current();
    };

    if (opening) {
      // Stay shut while the new page does its first layout and paint, then open smoothly
      element.style.clipPath = shut;
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(start); });
    } else {
      start();
    }
    return () => {
      cancelAnimationFrame(frame);
      animation?.cancel();
      element.style.clipPath = "";
      element.style.transformOrigin = "";
    };
  }, [phase]);
  return <div ref={box} className="relative z-[1]">{children}</div>;
}
