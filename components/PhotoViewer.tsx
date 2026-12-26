"use client";

import { useEffect } from "react";

/** Is this link just one of your own uploaded photos (no real web page behind it)? */
export const isOwnPhotoLink = (url: string) => /\/api\/photo\/[0-9a-f-]{36}/i.test(url);

/** A photo shown large over the page, with a close button: tap anywhere or press Esc to close. */
export function PhotoViewer({ src, title, onClose }: { src: string; title?: string; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = before;
    };
  }, [onClose]);
  return (
    <div className="photo-viewer" role="dialog" aria-label={title ?? "Photo"} onClick={onClose}>
      <button type="button" className="photo-viewer-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={title ?? ""} onClick={(e) => e.stopPropagation()} />
      {title && <p className="photo-viewer-title">{title}</p>}
    </div>
  );
}
