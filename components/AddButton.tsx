"use client";

import { useEffect, useRef, useState } from "react";

/** React won't render javascript: links, so the bookmarklet is set on the element directly. */
export function AddButton({ href }: { href: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    ref.current?.setAttribute("href", href);
  }, [href]);
  return (
    <div className="addbutton-wrap">
      <a
        ref={ref}
        className="addbutton"
        draggable
        onClick={(e) => {
          e.preventDefault();
          setNudge(true);
        }}
      >
        ＋ Liked
      </a>
      <span className={`addbutton-hint ${nudge ? "is-nudged" : ""}`}>
        {nudge ? "Drag it onto your bookmarks bar instead of clicking it here." : "← drag this to your bookmarks bar"}
      </span>
    </div>
  );
}
