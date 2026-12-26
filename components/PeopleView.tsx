"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";

interface Person {
  id: string;
  username: string;
  name: string;
  relation: "self" | "following" | "requested" | "none";
  followsYou: boolean;
  inFamily?: boolean;
  avatarV?: number | null;
}

interface Lists {
  requests: Person[];
  following: Person[];
  followers: Person[];
}

type Action = "follow" | "unfollow" | "accept" | "decline" | "remove" | "family" | "unfamily";

export function PeopleView({ initial }: { initial: Lists }) {
  const router = useRouter();
  const [lists, setLists] = useState(initial);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Person[] | null>(null);

  useEffect(() => {
    if (!q.trim()) return setResults(null);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/people?q=${encodeURIComponent(q)}`);
      if (res.ok) setResults(((await res.json()) as { results: Person[] }).results);
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  async function act(username: string, action: Action) {
    await fetch("/api/follows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, action }),
    });
    const res = await fetch("/api/people");
    if (res.ok) setLists((await res.json()) as Lists);
    if (q.trim()) {
      const s = await fetch(`/api/people?q=${encodeURIComponent(q)}`);
      if (s.ok) setResults(((await s.json()) as { results: Person[] }).results);
    }
    router.refresh(); // updates the request badge in the sidebar
  }

  return (
    <>
      <div className="paste">
        <input className="paste-input" placeholder="Find people by name or username" value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false} autoCapitalize="none" />
      </div>

      {results && (
        <Section title="Results" empty="No one found.">
          {results.map((p) => (
            <Row key={p.id} person={p}>
              {p.relation === "none" && <Btn solid onClick={() => act(p.username, "follow")}>Follow</Btn>}
              {p.relation === "requested" && <Btn onClick={() => act(p.username, "unfollow")}>Requested</Btn>}
              {p.relation === "following" && <span className="row-note">Following</span>}
            </Row>
          ))}
        </Section>
      )}

      {lists.requests.length > 0 && (
        <Section title="Follow requests">
          {lists.requests.map((p) => (
            <Row key={p.id} person={p}>
              <Btn solid onClick={() => act(p.username, "accept")}>Accept</Btn>
              <Btn onClick={() => act(p.username, "decline")}>Decline</Btn>
            </Row>
          ))}
        </Section>
      )}

      <Section title="Following" empty="You’re not following anyone yet. Search above to find friends.">
        {lists.following.map((p) => (
          <Row key={p.id} person={p}>
            {p.relation === "requested" ? (
              <Btn onClick={() => act(p.username, "unfollow")}>Requested</Btn>
            ) : (
              <Btn onClick={() => window.confirm(`Unfollow ${p.name}?`) && act(p.username, "unfollow")}>Following</Btn>
            )}
          </Row>
        ))}
      </Section>

      <Section title="Followers" empty="No followers yet.">
        {lists.followers.length > 0 && (
          <p className="people-hint">
            Your Public lists show to all your followers. Pick who’s family to let them see your Family lists too.
          </p>
        )}
        {lists.followers.map((p) => (
          <Row key={p.id} person={p}>
            {p.relation === "none" && <Btn onClick={() => act(p.username, "follow")}>Follow back</Btn>}
            <button
              type="button"
              className={`pill family-pill ${p.inFamily ? "is-on" : ""}`}
              aria-pressed={!!p.inFamily}
              onClick={() => act(p.username, p.inFamily ? "unfamily" : "family")}
            >
              {p.inFamily ? "✓ Family" : "+ Family"}
            </button>
            <button
              type="button"
              className="person-remove"
              aria-label={`Remove ${p.name} as a follower`}
              title="Remove follower"
              onClick={() => window.confirm(`Remove ${p.name} as a follower? They won't see your lists any more.`) && act(p.username, "remove")}
            >
              ×
            </button>
          </Row>
        ))}
      </Section>
    </>
  );
}

function Section({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode[] }) {
  return (
    <section className="people-section">
      <h2 className="people-title">{title}</h2>
      {children.length ? <ul className="people-list">{children}</ul> : <p className="empty-text">{empty}</p>}
    </section>
  );
}

function Row({ person, children }: { person: Person; children: React.ReactNode }) {
  return (
    <li className="person">
      <Link href={`/${person.username}`} className="person-link">
        <Avatar username={person.username} name={person.name} v={person.avatarV} size={40} />
        <span>
          <span className="person-name">{person.name}</span>
          <span className="person-handle">@{person.username}</span>
        </span>
      </Link>
      <span className="person-actions">{children}</span>
    </li>
  );
}

function Btn({ solid, onClick, children }: { solid?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`pill ${solid ? "is-solid" : ""}`} onClick={onClick}>
      {children}
    </button>
  );
}
