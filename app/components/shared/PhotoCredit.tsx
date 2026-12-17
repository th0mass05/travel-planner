import type { PhotoCreditData } from "../../types";

// Unsplash requires its photos to credit the photographer and link back
const REFERRAL = "utm_source=travel_journal&utm_medium=referral";

export default function PhotoCredit({ credit, className = "" }: { credit?: PhotoCreditData | null; className?: string }) {
  if (!credit) return null;
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline underline-offset-2 hover:no-underline">{text}</a>
  );
  return (
    <span className={`text-[10px] leading-tight ${className}`}>
      {credit.source === "unsplash"
        ? <>Photo by {link(`${credit.link}?${REFERRAL}`, credit.name)} on {link(`https://unsplash.com/?${REFERRAL}`, "Unsplash")}</>
        : <>Photo from {link(credit.link, credit.name)}</>}
    </span>
  );
}
