"use client";
import { Component, createElement, type HTMLAttributes, type ReactNode } from "react";

// A list whose items glide to their new places when the list changes, so you can see where things went.
// Mark each item with data-motion-key={id}, and pass `watch`: anything that changes when items are added,
// removed or reordered (the ids joined together is usual). Items already there slide from where they were;
// new ones fade up into place; removed ones fade out where they stood while the rest close the gap.
// Nothing happens on the first showing, and with reduced motion things only fade.

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  watch: string;
  children: ReactNode;
  as?: "div" | "ul" | "ol" | "section";
  // Set to false when only moves matter (for example a grid whose new items have their own entrance)
  fadeNew?: boolean;
};

type Seen = { element: HTMLElement; left: number; top: number; width: number; height: number };
type Snapshot = Map<string, Seen>;

const MOVE_MS = 260;
const ENTER_MS = 220;
const EXIT_MS = 150;
const EASE_MOVE = "cubic-bezier(0.77, 0, 0.175, 1)"; // --ease-in-out
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

const lessMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export default class MotionList extends Component<Props> {
  private root: HTMLElement | null = null;
  private setRoot = (element: HTMLElement | null) => { this.root = element; };

  // The items of this list, not of a list inside it
  private items() {
    const root = this.root;
    if (!root) return [];
    return [...root.querySelectorAll<HTMLElement>("[data-motion-key]")].filter(item => item.closest("[data-motion-list]") === root);
  }

  // Taken just before React changes the page, while everything is still where it was
  getSnapshotBeforeUpdate(previous: Props): Snapshot | null {
    if (previous.watch === this.props.watch || !this.root) return null;
    // Places on screen: nothing can scroll between this and the update just after it. (Not relative to the list,
    // which may itself move as it grows or shrinks, as a stack of messages pinned to the bottom does.)
    const seen: Snapshot = new Map();
    for (const element of this.items()) {
      const box = element.getBoundingClientRect(); // Includes any slide still under way, so a new one carries on from there
      seen.set(element.dataset.motionKey!, { element, left: box.left, top: box.top, width: box.width, height: box.height });
    }
    return seen;
  }

  componentDidUpdate(_previous: Props, _state: unknown, before: Snapshot | null) {
    const root = this.root;
    if (!before || !root) return;
    const calm = lessMotion();
    const now = new Set<string>();

    for (const element of this.items()) {
      const key = element.dataset.motionKey!;
      now.add(key);
      const was = before.get(key);
      element.getAnimations().forEach(animation => { if (animation.id === "motion-list") animation.cancel(); });
      if (!was) {
        if (this.props.fadeNew === false) continue;
        const enter = element.animate(
          calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
          { duration: ENTER_MS, easing: EASE_OUT, delay: before.size ? 60 : 0, fill: "backwards" },
        );
        enter.id = "motion-list";
        continue;
      }
      if (calm) continue;
      const box = element.getBoundingClientRect();
      const dx = was.left - box.left, dy = was.top - box.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const move = element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: MOVE_MS, easing: EASE_MOVE });
      move.id = "motion-list";
    }

    // Removed items: a still copy fades where the item stood, placed inside the list where it is now
    const origin = root.getBoundingClientRect();
    const offsetX = origin.left + root.clientLeft - root.scrollLeft, offsetY = origin.top + root.clientTop - root.scrollTop;
    for (const [key, was] of before) {
      if (now.has(key) || was.element.isConnected) continue;
      const copy = was.element.cloneNode(true) as HTMLElement;
      [copy, ...copy.querySelectorAll<HTMLElement>("*")].forEach(part => { part.removeAttribute("id"); part.removeAttribute("name"); });
      copy.removeAttribute("data-motion-key");
      copy.setAttribute("aria-hidden", "true");
      copy.setAttribute("inert", "");
      Object.assign(copy.style, {
        position: "absolute", left: `${was.left - offsetX}px`, top: `${was.top - offsetY}px`, width: `${was.width}px`, height: `${was.height}px`,
        margin: "0", pointerEvents: "none", zIndex: "0", animation: "none", // Not its own entrance again
      });
      root.appendChild(copy);
      const leave = copy.animate(
        calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.98)" }],
        { duration: EXIT_MS, easing: "ease", fill: "forwards" },
      );
      leave.onfinish = leave.oncancel = () => copy.remove();
    }
  }

  render() {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { as = "div", watch, fadeNew, style, children, ...rest } = this.props;
    return createElement(as, { ...rest, ref: this.setRoot, style: { position: "relative", ...style }, "data-motion-list": "" }, children);
  }
}
