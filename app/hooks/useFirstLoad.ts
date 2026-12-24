import { useCallback, useEffect, useRef, useState } from "react";

// Whether a tab's things have arrived for the first time, so it can show loading shapes instead of
// an empty "nothing here yet" while it waits. Name the parts that must all arrive, and call done(part) as each does.
// If something never arrives (a lost connection, say), it stops waiting after a while and shows what it has.
export default function useFirstLoad(parts: string[] = ["all"], giveUpAfterMs = 8000) {
  const [waiting, setWaiting] = useState(() => new Set(parts));
  const first = useRef(parts[0]);

  useEffect(() => {
    const timer = setTimeout(() => setWaiting(new Set()), giveUpAfterMs);
    return () => clearTimeout(timer);
  }, [giveUpAfterMs]);

  const done = useCallback((part: string = first.current) => {
    setWaiting(previous => {
      if (!previous.has(part)) return previous;
      const next = new Set(previous);
      next.delete(part);
      return next;
    });
  }, []);

  return { loaded: waiting.size === 0, done };
}
