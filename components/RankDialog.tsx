"use client";

import { useEffect, useRef, useState } from "react";
import { positionBetween, rankGroup, rankGroupLabel, type Like } from "@/lib/types";
import { uncropped } from "@/lib/imageUrl";

const proxied = (src: string) => `/api/image?u=${encodeURIComponent(src)}`;

const QUESTION: Record<string, string> = {
  Places: "Which did you like more?",
  Books: "Which book did you like more?",
  "Film & TV": "Which did you enjoy more?",
  Pantry: "Which do you like more?",
};

/**
 * Beli-style ranking: a binary search through what's already ranked,
 * asking "this or that?" until the new thing has its place.
 */
export function RankDialog({
  subject,
  ranked,
  left,
  onPlace,
  onSkip,
  onClose,
}: {
  subject: Like;
  /** Already-ranked likes in the same category, best first, without the subject. */
  ranked: Like[];
  /** How many more are waiting after this one. */
  left: number;
  onPlace: (rankPos: number, index: number) => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [lo, setLo] = useState(0);
  const [hi, setHi] = useState(ranked.length);
  const [history, setHistory] = useState<[number, number][]>([]);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const mid = Math.floor((lo + hi) / 2);
  const other = ranked[mid];

  const place = (index: number) =>
    onPlace(positionBetween(ranked[index - 1]?.rankPos ?? null, ranked[index]?.rankPos ?? null), index);

  const answer = (choice: "subject" | "other" | "tie") => {
    // Too close to call: the same rank position as the one it's tied with, so they share a score.
    if (choice === "tie") return other.rankPos != null ? onPlace(other.rankPos, mid) : place(mid);
    const [nextLo, nextHi] = choice === "subject" ? [lo, mid] : [mid + 1, hi];
    if (nextLo >= nextHi) return place(nextLo);
    setHistory([...history, [lo, hi]]);
    setLo(nextLo);
    setHi(nextHi);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") answer("subject");
      else if (e.key === "ArrowRight") answer("other");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // Questions left at most: log2 of what's still in range.
  const remaining = Math.ceil(Math.log2(hi - lo + 1));

  return (
    <dialog ref={ref} className="dialog rank-dialog" onClose={onClose}>
      <div className="dialog-body">
        <p className="rank-kicker">
          {subject.rankPos != null ? "Re-ranking" : "Ranking"} {subject.category === "Film & TV" ? "films & TV" : rankGroupLabel(rankGroup(subject), subject.kind).toLowerCase()}
          {left > 0 ? ` · ${left} more after this` : ""}
        </p>
        <h2 className="dialog-title">{QUESTION[subject.category] ?? "Which do you love more?"}</h2>
        {other && (
          <div className="rank-pair">
            <RankOption like={subject} onPick={() => answer("subject")} />
            <span className="rank-or">or</span>
            <RankOption like={other} onPick={() => answer("other")} />
          </div>
        )}
        <p className="rank-hint">
          {remaining <= 1 ? "Last question" : `About ${remaining} questions left`} · you can use the ← → keys
        </p>
        <div className="dialog-actions">
          {history.length > 0 && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                const [l, h] = history[history.length - 1];
                setHistory(history.slice(0, -1));
                setLo(l);
                setHi(h);
              }}
            >
              Back
            </button>
          )}
          <button type="button" className="text-button" onClick={() => answer("tie")}>
            Too close to call
          </button>
          <span className="spacer" />
          <button type="button" className="text-button" onClick={onSkip}>
            {left > 0 ? "Skip this one" : "Not now"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function RankOption({ like, onPick }: { like: Like; onPick: () => void }) {
  const [source, setSource] = useState<"direct" | "proxy" | "none">(like.image ? "direct" : "none");
  return (
    <button type="button" className="rank-option" onClick={onPick}>
      <span className="rank-image">
        {like.image && source !== "none" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={source === "direct" ? uncropped(like.image)! : proxied(uncropped(like.image)!)}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setSource(source === "direct" ? "proxy" : "none")}
          />
        ) : (
          <span className="card-initial">{like.title.charAt(0)}</span>
        )}
      </span>
      <span className="rank-name">{like.title}</span>
      {(like.brand || like.location) && <span className="rank-sub">{like.brand ?? like.location}</span>}
    </button>
  );
}
