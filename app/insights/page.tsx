import { notFound, redirect } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { hourLabel, insights } from "@/lib/server/insights";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

/** The founder's view of how Liked is doing. Only @ela can open it. */
export default async function InsightsPage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  if (!me.founder) notFound();
  const d = await insights();
  const label = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const daily = (value: (x: (typeof d.days)[number]) => number) => d.days.map((x) => ({ key: x.day, label: label(x.day), value: value(x) }));
  const time = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  const maxCat = Math.max(1, ...d.categories.map((c) => c.count));
  const maxSrc = Math.max(1, ...d.sources.map((c) => c.count));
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
          <Columns items={daily((x) => x.likes)} unit="likes" start={label(d.days[0].day)} end="Today" />
        </section>

        <section className="ins-block">
          <h2 className="prose-head">People here each day</h2>
          <Columns items={daily((x) => x.visitors)} unit="people" start={label(d.days[0].day)} end="Today" />
          <p className="muted ins-note">Visits are counted from 26 December 2026, when this page was added.</p>
        </section>

        <section className="ins-block">
          <h2 className="prose-head">Time in Liked</h2>
          <div className="ins-active">
            <div className="ins-hero">
              <span className="ins-hero-n">{time(d.time.weekMinutes)}</span>
              <span className="ins-hero-l">everyone, last 7 days</span>
            </div>
            <div className="ins-hero">
              <span className="ins-hero-n">{time(d.time.perPersonDay)}</span>
              <span className="ins-hero-l">a person, on a day they open it</span>
            </div>
          </div>
          <Columns items={daily((x) => x.minutes)} unit="minutes" start={label(d.days[0].day)} end="Today" />
          <p className="muted ins-note">Minutes Liked is open on someone’s screen, counted from 26 December 2026.</p>
        </section>

        <section className="ins-block">
          <h2 className="prose-head">When people use Liked</h2>
          <Columns items={d.hours.map((h) => ({ key: String(h.hour), label: hourLabel(h.hour), value: h.minutes }))} unit="minutes" start="Midnight" end="11pm" />
          <p className="muted ins-note">Last 30 days, each person in their own time zone.</p>
        </section>

        <section className="ins-block">
          <h2 className="prose-head">How people add things</h2>
          {d.ways.length ? (
            <Bars rows={d.ways.map((w) => ({ name: w.name, count: w.all, note: `${w.month} in the last 30 days` }))} max={Math.max(1, ...d.ways.map((w) => w.all))} />
          ) : (
            <p className="muted">Nothing yet: counted from 26 December 2026.</p>
          )}
        </section>

        <div className="ins-two">
          <section className="ins-block">
            <h2 className="prose-head">What people save</h2>
            <Bars rows={d.categories} max={maxCat} />
          </section>
          <section className="ins-block">
            <h2 className="prose-head">Where things come from</h2>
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
                  <th className="num">Time this week</th>
                  <th>Usually on</th>
                  <th>Adds things by</th>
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
                    <td className="num">{p.minutesWeek ? time(p.minutesWeek) : "—"}</td>
                    <td>{p.usualTime ? `around ${p.usualTime}` : "—"}</td>
                    <td>{p.favouriteWay ?? "—"}</td>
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

/** One column per item (a day, an hour), with the exact number on hover. */
function Columns({ items, unit, start, end }: { items: { key: string; label: string; value: number }[]; unit: string; start: string; end: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="ins-cols" role="img" aria-label={`${unit}: ${items.map((i) => `${i.label} ${i.value}`).join(", ")}`}>
      {items.map((i) => (
        <div key={i.key} className="ins-col" title={`${i.label}: ${i.value} ${unit}`}>
          <span className="ins-col-tip">
            {i.label}: {i.value} {unit}
          </span>
          <span className="ins-col-bar" style={{ height: `${i.value ? Math.max(4, (i.value / max) * 100) : 0}%` }} />
        </div>
      ))}
      <span className="ins-axis ins-axis-start">{start}</span>
      <span className="ins-axis ins-axis-end">{end}</span>
      <span className="ins-axis ins-axis-max">{max}</span>
    </div>
  );
}

/** A labelled horizontal bar per row. */
function Bars({ rows, max }: { rows: { name: string; count: number; note?: string }[]; max: number }) {
  return (
    <ul className="ins-bars">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${r.count}${r.note ? ` (${r.note})` : ""}`}>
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
