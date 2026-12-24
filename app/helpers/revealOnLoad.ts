// Photos fade in as they finish loading, instead of popping in on top of their placeholder.
// Use as <img ref={revealOnLoad} className="reveal-img …" />. One that has already loaded shows at once,
// and one that fails still shows (as the browser's broken image), so nothing is ever left invisible.
export function revealOnLoad(image: HTMLImageElement | null) {
  if (!image) return;
  const show = () => image.classList.add("is-loaded");
  if (image.complete) show();
  else {
    image.addEventListener("load", show, { once: true });
    image.addEventListener("error", show, { once: true });
  }
}
