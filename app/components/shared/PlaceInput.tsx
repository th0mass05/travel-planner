import { useEffect, useRef } from "react";
import type { Box } from "../../helpers/hotelStay";

const FIELDS = ["name", "formatted_address", "url", "geometry"];

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onType: (text: string) => void;
  onPick: (place: google.maps.places.PlaceResult) => void;
  ready: boolean; // Google has loaded. Until then this is an ordinary text box
  type?: "lodging"; // Only suggest places to stay
  near?: Box; // Suggest places here first, without ruling out others
};

// A text box with Google's place suggestions. Anything can be typed, as not every place is on Google.
export default function PlaceInput({ value, onType, onPick, ready, type, near, ...rest }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const widget = useRef<google.maps.places.Autocomplete | null>(null);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    if (!ready || !input.current || !window.google?.maps?.places) return;
    const before = new Set(document.querySelectorAll(".pac-container"));
    const autocomplete = new google.maps.places.Autocomplete(input.current, { types: type ? [type] : [], fields: FIELDS });
    widget.current = autocomplete;
    const listener = autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      if (place?.geometry) pick.current(place); // Without it, Enter was pressed on plain text
    });
    return () => {
      listener.remove();
      google.maps.event.clearInstanceListeners(autocomplete);
      widget.current = null;
      // Google leaves its empty suggestion list on the page
      document.querySelectorAll(".pac-container").forEach(list => { if (!before.has(list) && !list.childElementCount) list.remove(); });
    };
  }, [ready, type]);

  useEffect(() => {
    if (ready && near) widget.current?.setBounds(near);
  }, [ready, near]);

  return <input {...rest} ref={input} type="text" autoComplete="off" value={value} onChange={event => onType(event.target.value)} />;
}
