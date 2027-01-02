"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Press and hold (about half a second) to do something instead of the tap: used to show what a book or film is about.
 * The tap that ends a hold is swallowed, and the phone's own long-press menu (save image…) stays away.
 */
export function useHold(onHold: () => void, enabled = true) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  if (!enabled) return {};
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      held.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      stop();
      timer.current = setTimeout(() => {
        held.current = true;
        navigator.vibrate?.(10);
        onHold();
      }, 480);
    },
    // Scrolling or swiping isn't holding.
    onPointerMove: (e: React.PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) stop();
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => {
      if (held.current) {
        e.preventDefault();
        e.stopPropagation();
        held.current = false;
      }
    },
  };
}

/** Books and films have something to say when held. */
export const hasSummary = (category: string) => category === "Books" || category === "Film & TV";

/** What a book, film or show is about: a sheet over the page, loaded when opened. */
export function SummarySheet({ likeId, title, onClose }: { likeId: string; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<{ by: string | null; summary: string | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    fetch(`/api/likes/${likeId}/summary`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
  }, [likeId]);
  return (
    <dialog ref={ref} className="dialog summary-sheet" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="dialog-body">
        <h2 className="summary-title">{title}</h2>
        {data?.by && <p className="summary-by">{data.by}</p>}
        {failed ? (
          <p className="summary-text muted">Couldn’t load a summary. Try again in a moment.</p>
        ) : !data ? (
          <p className="summary-text muted">Finding a summary…</p>
        ) : data.summary ? (
          data.summary.split(/\n{2,}/).map((p, i) => (
            <p key={i} className="summary-text">
              {p}
            </p>
          ))
        ) : (
          <p className="summary-text muted">No summary found for this one.</p>
        )}
        <button type="button" className="text-button" onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}
