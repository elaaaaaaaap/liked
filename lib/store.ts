"use client";

import { useCallback, useEffect, useState } from "react";
import type { Like } from "./types";

const KEY = "liked.v1";

function read(): Like[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Like[]) : [];
  } catch {
    return [];
  }
}

/** Likes are kept in this browser for now; swap for a database when accounts arrive. */
export function useLikes() {
  const [likes, setLikes] = useState<Like[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLikes(read());
    setReady(true);
  }, []);

  const save = useCallback((update: (prev: Like[]) => Like[]) => {
    setLikes((prev) => {
      const next = update(prev);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked; keep in memory */
      }
      return next;
    });
  }, []);

  return {
    likes,
    ready,
    add: (like: Like) => save((prev) => [like, ...prev.filter((l) => l.url !== like.url)]),
    update: (id: string, patch: Partial<Like>) => save((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l))),
    remove: (id: string) => save((prev) => prev.filter((l) => l.id !== id)),
  };
}
