"use client";
import { useState, type ReactNode } from "react";

// A number that briefly glows when it changes, so you notice which total moved after adding something.
// It never counts up or holds you back from reading it: the new value is there at once and the tint fades.
export default function ChangeFlash({ value, children }: { value: string | number; children: ReactNode }) {
  const [first] = useState(value);
  const changed = value !== first;
  // A new key each time the value changes starts the glow again
  return <span key={String(value)} className={changed ? "value-changed" : undefined}>{children}</span>;
}
