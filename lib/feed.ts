import type { Like } from "./types";

/** One post in the feed: something someone added or ticked, or a batch of them. */
export interface FeedPost {
  key: string;
  user: { username: string; name: string; avatarV: number | null };
  /** "added", or the tick ("been", "read", "own"…) */
  action: "added" | "ticked";
  at: number;
  likes: (Like & { score: number | null; comments?: number })[];
}
