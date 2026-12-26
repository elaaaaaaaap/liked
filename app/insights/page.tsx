import { notFound, redirect } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { insights } from "@/lib/server/insights";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

/** The founder's view of how Liked is doing. Only @ela can open it. */
export default async function InsightsPage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  if (!me.founder) notFound();
  const d = await insights();
  const maxLikes = Math.max(1, ...d.days.map((x) => x.likes));
  const maxVisits = Math.max(1, ...d.days.map((x) => x.visitors));
  const maxCat = Math.max(1, ...d.categories.map((c) => c.count));
  const maxSrc = Math.max(1, ...d.sources.map((c) => c.count));
  const label = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main insights">
        <h1 className="view-title">Insights</h1>
        <p className="muted">How Liked is doing. Only you can see this page. Nobody’s private things are shown here.</p>

        <section className="ins-active" aria-label="People using Liked">
          <div className="ins-hero">
            <span className="ins-hero-n">{d.active.today}</span>
            <span className="ins-hero-l">here today</span>
          </div>
          <div className="ins-hero">
            <span className="ins-hero-n">{d.active.week}</span>
            <span className="ins-hero-l">in the last 7 days</span>
          </div>
          <div className="ins-hero">
            <span className="ins-hero-n">{d.active.month}</span>
            <span className="ins-hero-l">in the last 30 days</span>
          </div>
        </section>

        <section className="ins-tiles" aria-label="Totals">
          {d.totals.map((t) => (
            <div key={t.label} className="ins-tile">
              <span className="ins-tile-n">{t.value.toLocaleString("en-GB")}</span>
              <span className="ins-tile-l">{t.label}</span>
              {t.week !== null && <span className="ins-tile-w">+{t.week} this week</span>}
            </div>
          ))}
        </section>

        <section className="ins-block">
          <h2 className="prose-head">Likes saved each day</h2>
          <Columns days={d.days} value={(x) => x.likes} max={maxLikes} unit="likes" label={label} />
        </section>

        <section className="ins-block">
          <h2 className="prose-head">People here each day</h2>
          <Columns days={d.days} value={(x) => x.visitors} max={maxVisits} unit="people" label={label} />
          <p className="muted ins-note">Visits are counted from 26 December 2026, when this page was added.</p>
        </section>

        <div className="ins-two">
          <section className="ins-block">
            <h2 className="prose-head">What people save</h2>
            <Bars rows={d.categories} max={maxCat} />
          </section>
          <section className="ins-block">
            <h2 className="prose-head">How things are added</h2>
            <Bars rows={d.sources} max={maxSrc} />
          </section>
        </div>

        <section className="ins-block">
          <h2 className="prose-head">People</h2>
          <div className="ins-table-wrap">
            <table className="ins-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Joined</th>
                  <th>Last here</th>
                  <th className="num">Likes</th>
                  <th className="num">This week</th>
                  <th className="num">Followers</th>
                  <th className="num">Comments</th>
                </tr>
              </thead>
              <tbody>
                {d.people.map((p) => (
                  <tr key={p.username}>
                    <td>
                      <a href={`/${p.username}`}>{p.name}</a> <span className="muted">@{p.username}</span>
                    </td>
                    <td>{p.joined}</td>
                    <td>{p.lastVisit ?? "—"}</td>
                    <td className="num">{p.likes}</td>
                    <td className="num">{p.likesWeek || "—"}</td>
                    <td className="num">{p.followers}</td>
                    <td className="num">{p.comments || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ins-block">
          <h2 className="prose-head">Latest shared likes</h2>
          <ul className="ins-recent">
            {d.recent.map((r, i) => (
              <li key={i}>
                <strong>{r.who}</strong> liked {r.title} <span className="muted">· {r.category} · {r.at}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

type Day = { day: string; likes: number; visitors: number; joined: number };

/** One column per day, last 30 days, with the exact number on hover. */
function Columns({ days, value, max, unit, label }: { days: Day[]; value: (d: Day) => number; max: number; unit: string; label: (day: string) => string }) {
  return (
    <div className="ins-cols" role="img" aria-label={`${unit} per day, last 30 days`}>
      {days.map((d) => {
        const v = value(d);
        return (
          <div key={d.day} className="ins-col" title={`${label(d.day)}: ${v} ${unit}`}>
            <span className="ins-col-tip">
              {label(d.day)}: {v} {unit}
            </span>
            <span className="ins-col-bar" style={{ height: `${v ? Math.max(4, (v / max) * 100) : 0}%` }} />
          </div>
        );
      })}
      <span className="ins-axis ins-axis-start">{label(days[0].day)}</span>
      <span className="ins-axis ins-axis-end">Today</span>
      <span className="ins-axis ins-axis-max">{max}</span>
    </div>
  );
}

/** A labelled horizontal bar per row. */
function Bars({ rows, max }: { rows: { name: string; count: number }[]; max: number }) {
  return (
    <ul className="ins-bars">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${r.count}`}>
          <span className="ins-bar-name">{r.name}</span>
          <span className="ins-bar-track">
            <span className="ins-bar" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="ins-bar-n">{r.count}</span>
        </li>
      ))}
    </ul>
  );
}
