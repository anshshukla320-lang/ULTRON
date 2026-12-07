"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { DashboardData } from "@/lib/agent/dashboard";

// The ULTRON dashboard: everything the assistant keeps track of, on one
// screen. Reads /api/dashboard (local files only) and refreshes every minute.

const REFRESH_MS = 60_000;

function fmtMoney(cur: string, n: number): string {
  return `${cur}${n.toLocaleString("en-IN", { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
}

function shortDay(iso: string): string {
  return new Date(`${iso}T12:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function weekday(iso: string): string {
  return new Date(`${iso}T12:00`).toLocaleDateString("en-IN", { weekday: "narrow" });
}

function when(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" });
}

/** A hero number with its label. */
function Tile({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const body = (
    <>
      <span className="dash-tile-label">{label}</span>
      <span className="dash-tile-value">{value}</span>
      {sub && <span className="dash-tile-sub">{sub}</span>}
    </>
  );
  return href ? (
    <a className="dash-tile" href={href}>
      {body}
    </a>
  ) : (
    <div className="dash-tile">{body}</div>
  );
}

/** One-series column chart with a hover/focus tooltip and a table fallback. */
function Columns({ data, axis, caption }: { data: { label: string; tick: string; value: number; tip: string }[]; axis: (max: number) => string; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 0);
  if (max <= 0) return <p className="dash-empty">Nothing recorded yet.</p>;
  return (
    <figure className="dash-chart">
      <div className="dash-cols" role="list" aria-label={caption} onMouseLeave={() => setHover(null)}>
        <span className="dash-axis-max">{axis(max)}</span>
        {data.map((d, i) => (
          <div
            key={d.label}
            className={`dash-col${hover === i ? " is-hover" : ""}`}
            role="listitem"
            tabIndex={0}
            aria-label={d.tip}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            <div className="dash-col-bar" style={{ height: `${d.value > 0 ? Math.max((d.value / max) * 100, 2) : 0}%` }} />
            <span className="dash-col-tick">{d.tick}</span>
            {hover === i && <span className="dash-tip">{d.tip}</span>}
          </div>
        ))}
      </div>
      <details className="dash-table">
        <summary>Show as table</summary>
        <table>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <td>{d.label}</td>
                <td>{d.tip.split(": ").slice(1).join(": ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars for a ranked list (one hue, values printed). */
function Ranked({ rows }: { rows: { name: string; value: number; label: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="dash-ranked">
      {rows.map((r) => (
        <li key={r.name}>
          <span className="dash-ranked-name">{r.name}</span>
          <span className="dash-ranked-track">
            <span className="dash-ranked-bar" style={{ width: `${max > 0 ? Math.max((r.value / max) * 100, 1) : 0}%` }} />
          </span>
          <span className="dash-ranked-value">{r.label}</span>
        </li>
      ))}
    </ul>
  );
}

const STATUS_LABEL: Record<string, string> = {
  ordered: "Ordered",
  shipped: "Shipped",
  out_for_delivery: "▶ Out for delivery",
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) throw new Error(`Couldn't load the dashboard (${res.status}).`);
      setData((await res.json()) as DashboardData);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  const toggleSecurity = useCallback(async () => {
    if (!data) return;
    setBusy(true);
    try {
      await fetch("/api/security", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: !data.security.on }) });
      await load();
    } finally {
      setBusy(false);
    }
  }, [data, load]);

  if (!data) {
    return (
      <main className="settings-page dash-page">
        <header className="set-header">
          <h1>U.L.T.R.O.N. — DASHBOARD</h1>
          <Link href="/" className="hud-btn">
            ← ORB
          </Link>
        </header>
        <p className={error ? "set-error" : "set-empty"}>{error ?? "Loading…"}</p>
      </main>
    );
  }

  const cur = data.currency;
  const needReply = data.inbox.filter((i) => i.needsReply);
  const habitsDone = data.habits.filter((h) => h.doneToday).length;
  const liveWatts = data.energy.devices.reduce((a, d) => a + (d.watts ?? 0), 0);
  const anyLive = data.energy.devices.some((d) => d.watts !== null);
  const weekKwh = data.energy.days.reduce((a, d) => a + d.total, 0);

  return (
    <main className="settings-page dash-page">
      <header className="set-header">
        <h1>U.L.T.R.O.N. — DASHBOARD</h1>
        <span className="dash-head-links">
          <span className="set-small">Updated {new Date(data.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
          <Link href="/settings" className="hud-btn">
            SETTINGS
          </Link>
          <Link href="/" className="hud-btn">
            ← ORB
          </Link>
        </span>
      </header>
      {error && <p className="set-error">{error} Showing the last data.</p>}

      <div className="dash-tiles">
        <Tile label="Spent today" value={fmtMoney(cur, data.spending.today)} sub={`${fmtMoney(cur, data.spending.month)} this month`} />
        <Tile label="Emails to answer" value={String(needReply.length)} sub={needReply.length ? `from ${needReply[0].from}${needReply.length > 1 ? ` +${needReply.length - 1}` : ""}` : "inbox is clear"} />
        <Tile label="Parcels on the way" value={String(data.parcels.length)} sub={(() => {
            const out = data.parcels.filter((p) => p.status === "out_for_delivery").length;
            return out ? `${out} out for delivery` : undefined;
          })()} />
        <Tile label="Habits today" value={data.habits.length ? `${habitsDone}/${data.habits.length}` : "—"} sub={data.habits.length ? undefined : "none tracked"} />
        <Tile label="Power now" value={anyLive ? `${Math.round(liveWatts)} W` : "—"} sub={data.energy.days.length ? `${weekKwh.toFixed(1)} kWh this week` : undefined} />
        <div className={`dash-tile dash-security${data.security.on ? " is-on" : ""}`}>
          <span className="dash-tile-label">Security mode</span>
          <span className="dash-tile-value">{data.security.on ? "● ON" : "OFF"}</span>
          <button className="hud-btn" disabled={busy} aria-pressed={data.security.on} onClick={() => void toggleSecurity()}>
            {data.security.on ? "TURN OFF" : "TURN ON"}
          </button>
        </div>
      </div>

      <div className="dash-grid">
        <section className="dash-wide">
          <h2>Spending — last 14 days</h2>
          <Columns
            caption="Spending per day, last 14 days"
            axis={(m) => fmtMoney(cur, m)}
            data={data.spending.last14.map((d, i) => ({
              label: shortDay(d.day),
              tick: i % 2 === 1 ? shortDay(d.day).split(" ")[0] : "",
              value: d.amount,
              tip: `${shortDay(d.day)}: ${fmtMoney(cur, d.amount)}`,
            }))}
          />
          {data.spending.categories.length > 0 && (
            <>
              <h3>This month by category</h3>
              <Ranked rows={data.spending.categories.slice(0, 8).map((c) => ({ name: c.name, value: c.amount, label: fmtMoney(cur, c.amount) }))} />
            </>
          )}
          {data.spending.recent.length > 0 && (
            <>
              <h3>Latest</h3>
              {data.spending.recent.map((r, i) => (
                <div key={i} className="set-item">
                  <span>
                    {r.what} <small>{r.category}</small>
                    {r.fromEmail && <small>· from bank email</small>}
                  </span>
                  <span>{fmtMoney(cur, r.amount)}</span>
                </div>
              ))}
            </>
          )}
          {data.spending.recent.length === 0 && <p className="dash-empty">Say &quot;I spent 200 on lunch&quot;, or connect Gmail — card and UPI alerts are logged automatically.</p>}
        </section>

        {data.security.lastAlert && (
          <section>
            <h2>Security — last photo</h2>
            <a href={`/api/security/photo?id=${encodeURIComponent(data.security.lastAlert.id)}`} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="dash-photo" src={`/api/security/photo?id=${encodeURIComponent(data.security.lastAlert.id)}`} alt="Webcam snapshot from security mode" />
            </a>
            <p className="set-small">Taken {when(data.security.lastAlert.at)}{data.security.on ? "" : " · security mode is off now"}</p>
          </section>
        )}

        <section>
          <h2>Inbox</h2>
          {data.inbox.length === 0 && <p className="dash-empty">Nothing needs you. (Checked each morning; ask &quot;check my inbox&quot; any time.)</p>}
          {data.inbox.map((m, i) => (
            <div key={i} className="dash-item">
              <b>
                {m.importance === "high" && "! "}
                {m.from}
              </b>{" "}
              — {m.subject}
              <small>
                {m.summary}
                {m.needsReply && " · reply drafted"}
              </small>
            </div>
          ))}
        </section>

        <section>
          <h2>Coming up</h2>
          {data.reminders.length === 0 && <p className="dash-empty">No timers or reminders.</p>}
          {data.reminders.map((r, i) => (
            <div key={i} className="set-item">
              <span>{r.text}</span>
              <small>{r.kind === "timer" ? "timer" : when(r.dueAt)}</small>
            </div>
          ))}
        </section>

        <section>
          <h2>Habits</h2>
          {data.habits.length === 0 && <p className="dash-empty">Say &quot;I want to read 20 minutes a day&quot;.</p>}
          {data.habits.map((h) => (
            <div key={h.name} className="dash-habit">
              <span className="dash-habit-name">
                {h.doneToday ? "✓ " : ""}
                {h.name}
                <small>
                  streak {h.streak} · best {h.best}
                </small>
              </span>
              <span className="dash-dots" aria-label={`${h.name}, last 7 days: ${h.week.filter((w) => w.done).length} done`}>
                {h.week.map((w) => (
                  <span key={w.day} className={`dash-dot${w.done ? " is-done" : ""}`} title={`${shortDay(w.day)}: ${w.done ? "done" : "not done"}`}>
                    {weekday(w.day)}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </section>

        <section>
          <h2>Parcels</h2>
          {data.parcels.length === 0 && <p className="dash-empty">Nothing on the way.</p>}
          {data.parcels.map((p, i) => (
            <div key={i} className="dash-item">
              <b>{p.item}</b> <small className="dash-inline">{p.store}</small>
              <small>
                {STATUS_LABEL[p.status] ?? p.status}
                {p.expected && ` · expected ${shortDay(p.expected)}`}
              </small>
            </div>
          ))}
        </section>

        <section>
          <h2>Birthdays</h2>
          {data.birthdays.length === 0 && <p className="dash-empty">None in the next 30 days.</p>}
          {data.birthdays.slice(0, 6).map((b) => (
            <div key={b.name + b.date} className="set-item">
              <span>
                {b.inDays === 0 ? "🎂 " : ""}
                {b.name}
                {b.turning && <small>turning {b.turning}</small>}
              </span>
              <small>{b.inDays === 0 ? "today" : b.inDays === 1 ? "tomorrow" : shortDay(b.date)}</small>
            </div>
          ))}
        </section>

        <section>
          <h2>Price watch</h2>
          {data.prices.length === 0 && <p className="dash-empty">Copy a product link and say &quot;tell me when this drops below 20,000&quot;.</p>}
          {data.prices.map((w) => {
            const hit = w.price !== null && w.price <= w.target;
            return (
              <div key={w.url} className="dash-item">
                <a href={w.url} target="_blank" rel="noreferrer">
                  {w.title}
                </a>
                <small>
                  {w.price !== null ? fmtMoney(cur, w.price) : "price unknown"} · target {fmtMoney(cur, w.target)}
                  {hit ? " · ✓ at target" : w.price !== null ? ` · ${fmtMoney(cur, w.price - w.target)} to go` : ""}
                  {w.error ? ` · last check failed` : ""}
                </small>
              </div>
            );
          })}
        </section>

        <section className="dash-wide">
          <h2>Electricity — last 7 days</h2>
          {data.energy.devices.length === 0 ? (
            <p className="dash-empty">Smart Life plugs that measure power show up here once ULTRON has sampled them (the PC needs to be on).</p>
          ) : (
            <>
              <Columns
                caption="Electricity per day, last 7 days"
                axis={(m) => `${m.toFixed(1)} kWh`}
                data={data.energy.days.map((d) => ({
                  label: shortDay(d.day),
                  tick: weekday(d.day),
                  value: Math.round(d.total * 100) / 100,
                  tip: `${shortDay(d.day)}: ${d.total.toFixed(2)} kWh (~${fmtMoney(cur, Math.round(d.total * data.energy.rate))})`,
                }))}
              />
              <Ranked
                rows={data.energy.devices.map((d) => ({
                  name: d.name,
                  value: d.kwh,
                  label: `${d.kwh.toFixed(1)} kWh · ~${fmtMoney(cur, Math.round(d.kwh * data.energy.rate))}${d.watts !== null ? ` · now ${Math.round(d.watts)} W` : ""}`,
                }))}
              />
            </>
          )}
        </section>

        <section className="dash-wide">
          <h2>Health — from the phone</h2>
          {data.health.length === 0 ? (
            <p className="dash-empty">Allow health data in the phone app (⚙ → Allow health data) to see steps and sleep here.</p>
          ) : (
            <>
              <Columns
                caption="Steps per day"
                axis={(m) => `${m.toLocaleString("en-IN")} steps`}
                data={data.health.map((d) => ({
                  label: shortDay(d.date),
                  tick: weekday(d.date),
                  value: d.steps ?? 0,
                  tip: `${shortDay(d.date)}: ${(d.steps ?? 0).toLocaleString("en-IN")} steps${d.sleepMinutes ? `, slept ${Math.floor(d.sleepMinutes / 60)} h ${d.sleepMinutes % 60} min` : ""}`,
                }))}
              />
              {data.health.at(-1)?.sleepMinutes !== undefined && (
                <p className="set-small">
                  Last night: {Math.floor(data.health.at(-1)!.sleepMinutes! / 60)} h {data.health.at(-1)!.sleepMinutes! % 60} min sleep
                  {data.health.at(-1)?.restingHeartRate ? ` · resting heart rate ${data.health.at(-1)!.restingHeartRate}` : ""}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
