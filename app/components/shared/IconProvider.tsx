"use client";

import { IconContext } from "@phosphor-icons/react";

// Sets the look of every icon in the app. A weight or size prop on an icon still overrides it.
const iconDefaults = { color: "currentColor", size: 24, weight: "duotone", mirrored: false } as const;

export default function IconProvider({ children }: { children: React.ReactNode }) {
  return <IconContext.Provider value={iconDefaults}>{children}</IconContext.Provider>;
}
