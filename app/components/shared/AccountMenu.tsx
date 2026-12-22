"use client";
import { useEffect, useId, useRef, useState } from "react";
import { GearSixIcon, SignOutIcon, UserCircleIcon, UsersIcon } from "@phosphor-icons/react";

type Props = {
  name: string;
  email: string;
  photoUrl?: string;
  onFriends: () => void;
  onProfile: () => void;
  onSettings: () => void;
  onLogout: () => void;
};

// A round button in the corner that opens out into the account menu.
// The card grows out of the button itself, then the items settle in one after another.
export default function AccountMenu({ name, email, photoUrl, onFriends, onProfile, onSettings, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const label = name.trim() || email || "Your account";
  const initial = (name.trim() || email || "?").charAt(0).toUpperCase();

  // Close on a click outside, or on Escape (handing focus back to the button)
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const choose = (action: () => void) => () => { setOpen(false); action(); };
  const items = [
    { label: "Friends", icon: UsersIcon, action: onFriends },
    { label: "Profile", icon: UserCircleIcon, action: onProfile },
    { label: "Settings", icon: GearSixIcon, action: onSettings },
  ];

  return (
    <div ref={root} className="account-menu-anchor">
      <div className={`account-menu ${open ? "is-open" : ""}`}>
        <button
          ref={trigger} type="button" aria-expanded={open} aria-controls={listId} aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
          className="account-menu-trigger flex w-full items-center gap-3 text-left"
        >
          <span className="account-menu-avatar">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small saved photo, not worth resizing */}
            {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : initial}
          </span>
          <span className="account-menu-fade min-w-0 pr-4">
            <span className="block truncate font-serif text-base text-stone-900">{label}</span>
            {name.trim() && email && <span className="block truncate text-xs text-stone-400">{email}</span>}
          </span>
        </button>

        <nav id={listId} aria-label="Account" inert={!open} className="account-menu-items">
          {items.map(({ label: text, icon: Icon, action }, i) => (
            <button key={text} type="button" onClick={choose(action)} style={{ "--i": i } as React.CSSProperties} className="account-menu-item">
              <Icon size={18} className="text-stone-500" /> {text}
            </button>
          ))}
          <div className="account-menu-rule" style={{ "--i": items.length } as React.CSSProperties} />
          <button type="button" onClick={choose(onLogout)} style={{ "--i": items.length } as React.CSSProperties} className="account-menu-item text-stone-500">
            <SignOutIcon size={18} className="text-stone-400" /> Log out
          </button>
        </nav>
      </div>
    </div>
  );
}
