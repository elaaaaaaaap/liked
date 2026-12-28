"use client";

import { useEffect, useRef, useState } from "react";

// The card's shape (4:5). A picture within about 15% of it fills the card (only a sliver is trimmed); anything squarer,
// wider or taller is shown whole, over a soft blurred copy of itself, so nothing important is cut off.
const CARD = 4 / 5;
const CLOSE = Math.log(1.15);

/**
 * A picture fitted to a card or feed slide without cropping anything that matters.
 * `whole` is for product shots: always whole, on the plain tile (white backgrounds blend in), never blurred.
 */
export function FitImage({
  src,
  whole,
  eager,
  className,
  onError,
}: {
  src: string;
  whole?: boolean;
  eager?: boolean;
  className?: string;
  onError?: () => void;
}) {
  const [fit, setFit] = useState<"fill" | "whole" | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const measure = (el: HTMLImageElement) => {
    const { naturalWidth: w, naturalHeight: h } = el;
    if (w && h) setFit(Math.abs(Math.log(w / h / CARD)) <= CLOSE ? "fill" : "whole");
  };
  // A picture that finished loading before the page came alive never fires onLoad: measure it now.
  useEffect(() => {
    if (img.current?.complete) measure(img.current);
  }, [src]);
  const showWhole = whole || fit === "whole";
  return (
    <span className={`fit ${className ?? ""}`}>
      {fit === "whole" && !whole && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" aria-hidden className="fit-blur" referrerPolicy="no-referrer" draggable={false} />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        alt=""
        loading={eager ? "eager" : "lazy"}
        referrerPolicy="no-referrer"
        draggable={false}
        className={showWhole ? (whole ? "is-whole" : "is-fit") : undefined}
        onLoad={(e) => measure(e.currentTarget)}
        onError={onError}
      />
    </span>
  );
}
