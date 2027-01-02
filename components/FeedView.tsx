"use client";

import { FitImage } from "./FitImage";
import { hasSummary, SummarySheet, useHold } from "./Summary";
import Link from "next/link";
import { useRef, useState } from "react";
import type { FeedPost } from "@/lib/feed";
import { uncropped } from "@/lib/imageUrl";
import { DONE_LABEL, hasTick, type Like } from "@/lib/types";
import { Avatar } from "./Avatar";
import { InstagramMark, isInstagram } from "./InstagramMark";
import { PostComposer } from "./PostComposer";
import { CommentsDialog, CommentsPreview } from "./CommentsDialog";
import { isOwnPhotoLink, PhotoViewer } from "./PhotoViewer";
import { CommentIcon } from "./CommentIcon";
import { useEvery } from "@/lib/useEvery";

const proxied = (src: string) => `/api/image?u=${encodeURIComponent(src)}`;

function ago(at: number): string {
  const s = Math.max(1, Math.round((Date.now() - at) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const NOUN: Record<string, [string, string]> = {
  Books: ["book", "books"],
  "Film & TV": ["film or show", "films and shows"],
  Audio: ["thing to listen to", "things to listen to"],
  Places: ["place", "places"],
  Dining: ["place to eat or drink", "places to eat and drink"],
  Art: ["artwork", "artworks"],
  Pantry: ["pantry find", "pantry finds"],
  Recipes: ["recipe", "recipes"],
};

/** "@ela" as a link to them, or "you" when it's you. */
function Credit({ username, me, possessive }: { username: string; me: string; possessive?: boolean }) {
  if (username === me) return <>{possessive ? "your" : "you"}</>;
  return (
    <>
      <Link href={`/${username}`} className="post-credit">
        @{username}
      </Link>
      {possessive ? "’s" : ""}
    </>
  );
}

/** One thing liked from someone else: "liked @ela’s Noble Rot". Everything else reads as before. */
function Headline({ post, me }: { post: FeedPost; me: string }) {
  const first = post.likes[0];
  if (post.likes.length === 1 && post.action !== "ticked" && first.savedFrom)
    return (
      <>
        liked <Credit username={first.savedFrom} me={me} possessive /> {first.title}
      </>
    );
  return <>{headline(post)}</>;
}

function headline(p: FeedPost): string {
  const first = p.likes[0];
  // A post shows up to 10 things, and says so: "went to 10 places", never the bigger total.
  const n = Math.min(p.likes.length, 10);
  const mixed = p.likes.slice(0, 10).some((l) => l.category !== first.category);
  const [one, many] = (!mixed && NOUN[first.category]) || ["thing", "things"];
  if (mixed) return p.action === "ticked" ? `ticked off ${n} things` : `liked ${n} things`;
  if (p.action === "ticked" && hasTick(first.category)) {
    const word = DONE_LABEL[first.category].label.toLowerCase(); // been, read, own…
    const verb = word === "own" ? "got" : word === "been" ? "went to" : word === "tried" ? "tried" : word;
    if (n === 1) return `${verb} ${first.title}${first.score != null ? ` · ${first.score.toFixed(1)}` : ""}`;
    return `${verb} ${n} ${many}`;
  }
  return n === 1 ? `liked ${first.title}` : `liked ${n} ${many === "things" ? "things" : many}`;
}

export function FeedView({ initial, me, savedUrls }: { initial: { posts: FeedPost[]; next: number | null }; me: string; savedUrls: string[] }) {
  const [posts, setPosts] = useState(initial.posts);
  const [next, setNext] = useState(initial.next);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(() => new Set(savedUrls));

  async function more() {
    if (!next || loading) return;
    setLoading(true);
    const res = await fetch(`/api/feed?before=${next}`).catch(() => null);
    if (res?.ok) {
      const data = (await res.json()) as { posts: FeedPost[]; next: number | null };
      setPosts((p) => [...p, ...data.posts.filter((x) => !p.some((y) => y.key === x.key))]);
      setNext(data.next);
    }
    setLoading(false);
  }

  async function save(id: string, url: string) {
    // Liked already: tapping again un-likes it.
    if (saved.has(url)) {
      setSaved((s) => {
        const n = new Set(s);
        n.delete(url);
        return n;
      });
      await fetch("/api/likes/save-from", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) }).catch(() => null);
      return;
    }
    setSaved((s) => new Set(s).add(url));
    const res = await fetch("/api/likes/save-from", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!res?.ok)
      setSaved((s) => {
        const n = new Set(s);
        n.delete(url);
        return n;
      });
  }

  // New posts waiting while you're scrolled down the feed.
  const [waiting, setWaiting] = useState<{ posts: FeedPost[]; next: number | null } | null>(null);

  // After posting, fetch the newest posts so yours shows at the top.
  async function refresh() {
    const res = await fetch("/api/feed", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { posts: FeedPost[]; next: number | null };
    setPosts(data.posts);
    setNext(data.next);
    setWaiting(null);
  }

  // Every half minute (and when you come back to the app), look for new posts.
  // At the top of the feed they just appear; further down, a button says there are new ones.
  useEvery(20_000, async () => {
    const res = await fetch("/api/feed", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { posts: FeedPost[]; next: number | null };
    // Anything deleted (or made private) since: take it off the feed straight away, wherever you are.
    if (data.posts.length) {
      const fresh = new Set(data.posts.flatMap((p) => p.likes.map((l) => l.id)));
      const since = Math.min(...data.posts.map((p) => p.at));
      const pruned = posts
        .map((p) => (p.at >= since ? { ...p, likes: p.likes.filter((l) => fresh.has(l.id)) } : p))
        .filter((p) => p.likes.length > 0);
      const removed = pruned.reduce((n, p) => n + p.likes.length, 0) !== posts.reduce((n, p) => n + p.likes.length, 0);
      if (removed) setPosts(pruned);
    } else if (posts.length) setPosts([]);
    const changed = data.posts[0]?.key !== posts[0]?.key || data.posts[0]?.likes.length !== posts[0]?.likes.length;
    if (!changed) return;
    if (window.scrollY < 300) {
      setPosts(data.posts);
      setNext(data.next);
      setWaiting(null);
    } else setWaiting(data);
  });

  return (
    <div className="feed">
      <PostComposer onPosted={refresh} />
      {waiting && (
        <button
          className="feed-new"
          onClick={() => {
            setPosts(waiting.posts);
            setNext(waiting.next);
            setWaiting(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          ↑ New posts
        </button>
      )}
      <header className="view-head">
        <h1 className="view-title">Feed</h1>
      </header>
      {posts.length === 0 && (
        <div className="empty">
          <p className="empty-title">Nothing here yet.</p>
          <p className="empty-text">
            When the people you follow like something, it shows up here. <Link href="/people">Find people to follow</Link>.
          </p>
        </div>
      )}
      {posts.map((p) => (
        <Post key={p.key} post={p} me={me} mine={p.user.username === me} saved={saved} onSave={save} />
      ))}
      {next && (
        <button className="text-button feed-more" onClick={more} disabled={loading}>
          {loading ? "Loading…" : "Show older"}
        </button>
      )}
    </div>
  );
}

function Post({ post, me, mine, saved, onSave }: { post: FeedPost; me: string; mine: boolean; saved: Set<string>; onSave: (id: string, url: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const shown = post.likes.slice(0, 10);
  const [commenting, setCommenting] = useState(false);
  const [viewing, setViewing] = useState<Like | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(post.likes.map((l) => [l.id, l.comments ?? 0])));
  const current = shown[Math.min(at, shown.length - 1)];
  // Hold a book or film (the slide showing) to see what it's about.
  const [summaryOf, setSummaryOf] = useState<Like | null>(null);
  const hold = useHold(() => hasSummary(current.category) && setSummaryOf(current), shown.some((l) => hasSummary(l.category)));
  const go = (step: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(shown.length - 1, at + step)) * el.clientWidth, behavior: "smooth" });
  };
  // The line under the title: price first (when it has one), then brand, type and place.
  const sub = [current.price, current.brand, current.kind, current.location].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" · ");
  return (
    <article className="post">
      {viewing && (
        <PhotoViewer src={viewing.photos?.length ? `/api/photo/${viewing.photos[0]}` : viewing.url} title={viewing.title} onClose={() => setViewing(null)} />
      )}
      {summaryOf && <SummarySheet likeId={summaryOf.id} title={summaryOf.title} onClose={() => setSummaryOf(null)} />}
      <header className="post-head">
        <div className="post-who">
          <Link href={mine ? "/" : `/${post.user.username}`} aria-hidden tabIndex={-1}>
            <Avatar username={post.user.username} name={post.user.name} v={post.user.avatarV} size={34} />
          </Link>
          <span>
            <Link href={mine ? "/" : `/${post.user.username}`} className="post-name">
              <strong>{mine ? "You" : post.user.name}</strong>
            </Link>{" "}
            <Headline post={post} me={me} />
          </span>
        </div>
        <time className="post-time" dateTime={new Date(post.at).toISOString()}>
          {ago(post.at)}
        </time>
      </header>

      <div className="post-media">
        <div
          ref={track}
          {...hold}
          className={`post-track ${shown.some((l) => hasSummary(l.category)) ? "holdable" : ""}`}
          onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        >
          {shown.map((l) => (
            <a
              key={l.id}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="post-slide"
              onClick={(e) => {
                if (!isOwnPhotoLink(l.url)) return;
                e.preventDefault();
                setViewing(l);
              }}
            >
              <PostImage src={l.photos?.length ? `/api/photo/${l.photos[0]}` : l.image} title={l.title} whole={!l.photos?.length && !["Places", "Dining", "People", "Photos"].includes(l.category)} />
            </a>
          ))}
        </div>
        {shown.length > 1 && (
          <>
            {at > 0 && (
              <button className="slide-arrow is-prev" aria-label="Previous" onClick={() => go(-1)}>
                ‹
              </button>
            )}
            {at < shown.length - 1 && (
              <button className="slide-arrow is-next" aria-label="Next" onClick={() => go(1)}>
                ›
              </button>
            )}
            <span className="post-count">
              {at + 1} / {shown.length}
            </span>
          </>
        )}
        {current.score != null &&
          (mine ? (
            <a className="card-score post-score" href={`/?item=${current.id}&rerank=1`} title="Re-rank" aria-label={`Score ${current.score.toFixed(1)}. Re-rank`}>
              {current.score.toFixed(1)}
            </a>
          ) : (
            <span className="card-score post-score">{current.score.toFixed(1)}</span>
          ))}
        {isInstagram(current.url) && <InstagramMark />}
        {current.doneAt && hasTick(current.category) && (
          <span className="post-done" style={{ background: DONE_LABEL[current.category]?.color }}>
            ✓ {DONE_LABEL[current.category]?.label}
          </span>
        )}
      </div>

      <div className="post-body">
        <div className="post-line">
          <div>
            <a
              href={current.url}
              target="_blank"
              rel="noopener noreferrer"
              className="post-title"
              onClick={(e) => {
                if (!isOwnPhotoLink(current.url)) return;
                e.preventDefault();
                setViewing(current);
              }}
            >
              {current.title}
            </a>
            {sub && <p className="post-sub">{sub}</p>}
            {/* In a post of several things (or a ticked one), each saved-from thing says who found it. */}
            {current.savedFrom && (post.likes.length > 1 || post.action === "ticked") && (
              <p className="post-sub post-from">
                from <Credit username={current.savedFrom} me={me} />
              </p>
            )}
          </div>
          {!mine && (
            <button
              className={`post-save ${saved.has(current.url) ? "is-saved" : ""}`}
              onClick={() => onSave(current.id, current.url)}
              aria-pressed={saved.has(current.url)}
            >
              {saved.has(current.url) ? "♥ Liked" : "♡ Like"}
            </button>
          )}
        </div>
        {current.note && (
          <p className="post-note">
            <strong>{mine ? "You" : post.user.name}</strong> {current.note}
          </p>
        )}
        {counts[current.id] > 0 && <CommentsPreview key={`${current.id}-${counts[current.id]}`} likeId={current.id} onOpen={() => setCommenting(true)} />}
        {(counts[current.id] > 0 || !mine) && (
          <button type="button" className="post-comments" onClick={() => setCommenting(true)}>
            <CommentIcon />
            {counts[current.id] > 2 ? `View all ${counts[current.id]} comments` : counts[current.id] > 0 ? (mine ? "Reply" : "Add a comment") : "Add a comment"}
          </button>
        )}
        {commenting && (
          <CommentsDialog
            likeId={current.id}
            title={current.title}
            onClose={() => setCommenting(false)}
            onCount={(n) => setCounts((c) => ({ ...c, [current.id]: n }))}
          />
        )}
      </div>
    </article>
  );
}

function PostImage({ src, title, whole }: { src: string | null | undefined; title: string; whole?: boolean }) {
  const [source, setSource] = useState<"direct" | "proxy" | "none">(src ? "direct" : "none");
  const clean = uncropped(src);
  if (!clean || source === "none") return <span className="card-initial">{title.charAt(0)}</span>;
  return (
    <FitImage
      key={source}
      src={source === "direct" || clean.startsWith("/") ? clean : proxied(clean)}
      whole={whole}
      onError={() => setSource(source === "direct" && !clean.startsWith("/") ? "proxy" : "none")}
    />
  );
}
