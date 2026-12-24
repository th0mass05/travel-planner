"use client";
import type { ReactNode } from "react";
import { CircleNotchIcon } from "@phosphor-icons/react";

// A button label that swaps to "Saving…" (with a small spinner) while it works, without the button changing size,
// so nothing next to it shifts just after you click. Both labels share one spot and crossfade.
export default function BusyLabel({ busy, busyText, children }: { busy: boolean; busyText: string; children: ReactNode }) {
  return (
    <span className="busy-label">
      <span className={busy ? "is-hidden" : undefined} aria-hidden={busy || undefined}>{children}</span>
      <span className={busy ? undefined : "is-hidden"} aria-hidden={!busy || undefined}>
        {/* Only spins while busy; otherwise a blank of the same size keeps the width */}
        {busy ? <CircleNotchIcon size={14} className="animate-spin" /> : <span className="size-3.5" />} {busyText}
      </span>
    </span>
  );
}
