"use client";

import { useEffect, useRef, useState } from "react";

/** Is this link just one of your own uploaded photos (no real web page behind it)? */
export const isOwnPhotoLink = (url: string) => /\/api\/photo\/[0-9a-f-]{36}/i.test(url);

/**
 * A photo shown large over the page, with a close button. Pinch (or double-tap) to zoom in and drag to look
 * around; the rest of the app doesn't zoom. Tap outside the photo, the ×, or press Esc to close.
 */
export function PhotoViewer({ src, title, onClose }: { src: string; title?: string; onClose: () => void }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ dist: number; scale: number; x: number; y: number; px: number; py: number } | null>(null);
  const lastTap = useRef(0);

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

  const clamp = (s: number) => Math.min(5, Math.max(1, s));
  const points = () => [...pointers.current.values()];

  function down(e: React.PointerEvent) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = points();
    const dist = p.length === 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    start.current = { dist, scale: view.scale, x: view.x, y: view.y, px: e.clientX, py: e.clientY };
    // Double-tap: zoom in to 2.5×, or back out.
    if (p.length === 1) {
      const now = Date.now();
      if (now - lastTap.current < 280) setView((v) => (v.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 }));
      lastTap.current = now;
    }
  }
  function move(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = points();
    const s = start.current;
    if (p.length === 2 && s.dist) {
      const scale = clamp((s.scale * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / s.dist);
      setView((v) => (scale === 1 ? { scale, x: 0, y: 0 } : { ...v, scale }));
    } else if (p.length === 1 && view.scale > 1) {
      setView((v) => ({ ...v, x: s.x + (e.clientX - s.px), y: s.y + (e.clientY - s.py) }));
    }
  }
  function up(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    const p = points();
    start.current = p.length ? { dist: 0, scale: view.scale, x: view.x, y: view.y, px: p[0].x, py: p[0].y } : null;
  }

  return (
    <div className="photo-viewer" role="dialog" aria-label={title ?? "Photo"} onClick={onClose}>
      <button type="button" className="photo-viewer-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="photo-viewer-stage" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={title ?? ""}
          draggable={false}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        />
      </div>
      {title && <p className="photo-viewer-title">{title}</p>}
    </div>
  );
}
