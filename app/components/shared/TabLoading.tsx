// Soft grey shapes in the layout a tab is about to show, while its things load.
// They only appear if loading takes more than a moment (see .loading-shapes), so quick loads never flash.

type Variant = "timeline" | "cards" | "photos" | "list" | "page";

const Shape = ({ className }: { className: string }) => <div className={`loading-shape ${className}`} />;

export default function TabLoading({ variant }: { variant: Variant }) {
  return (
    <div className="loading-shapes space-y-8" role="status" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="flex items-end justify-between gap-4 border-b border-stone-100 pb-5">
        <div className="space-y-3">
          <Shape className="h-8 w-56" />
          <Shape className="h-4 w-72 max-w-[60vw]" />
        </div>
        <Shape className="hidden h-11 w-32 sm:block" />
      </div>

      {variant === "timeline" && (
        <>
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 7 }, (_, i) => <Shape key={i} className="h-16 w-16 shrink-0" />)}
          </div>
          <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
            <div className="space-y-4">{Array.from({ length: 3 }, (_, i) => <Shape key={i} className="h-28" />)}</div>
            <Shape className="hidden h-80 lg:block" />
          </div>
        </>
      )}
      {variant === "cards" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <Shape key={i} className="h-72" />)}
        </div>
      )}
      {variant === "photos" && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <Shape key={i} className="aspect-square" />)}
        </div>
      )}
      {variant === "list" && (
        <>
          <div className="flex flex-wrap gap-2">{Array.from({ length: 5 }, (_, i) => <Shape key={i} className="h-9 w-24 rounded-full" />)}</div>
          <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Shape key={i} className="h-20" />)}</div>
        </>
      )}
      {variant === "page" && <Shape className="h-[70vh]" />}
    </div>
  );
}
