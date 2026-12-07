import { readLedger, currency } from "./financeTools";
import { localDay } from "./jsonStore";
import { inboxItems } from "./inbox";
import { activeParcels } from "./packages";
import { habitViews } from "./habits";
import { upcomingBirthdayList } from "./birthdays";
import { priceWatches } from "./priceWatch";
import { energySnapshot } from "./energy";
import { securityState } from "./security";
import { readHealth } from "./health";
import { listRemindersRaw } from "./reminders";

// Everything the /dashboard page shows, in one read. Only local files are
// read here — nothing calls Gmail, Smart Life or a shop — so the page is
// quick and costs nothing; the background jobs keep these files fresh.

async function settled<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

export async function dashboardData(now = new Date()) {
  const today = localDay(now);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const ledger = await settled(readLedger(), []);
  const byDay = new Map<string, number>();
  const byCategory = new Map<string, number>();
  let todayTotal = 0;
  let monthTotal = 0;
  for (const e of ledger) {
    const t = new Date(e.loggedAt);
    const day = localDay(t);
    byDay.set(day, (byDay.get(day) ?? 0) + e.amount);
    if (day === today) todayTotal += e.amount;
    if (t.getTime() >= monthStart && t.getTime() <= now.getTime()) {
      monthTotal += e.amount;
      byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
    }
  }
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const day = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (13 - i)));
    return { day, amount: Math.round((byDay.get(day) ?? 0) * 100) / 100 };
  });
  const recent = [...ledger]
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    .slice(0, 6)
    .map((e) => ({ amount: e.amount, what: e.note || e.category, category: e.category, at: e.loggedAt, fromEmail: e.source === "email" }));

  const [inbox, parcels, habits, birthdays, prices, energy, security, health, reminders] = await Promise.all([
    settled(inboxItems(), []),
    settled(activeParcels(), []),
    settled(habitViews(now), []),
    // Contacts are refreshed at most once a day; offline, the saved copy is used.
    settled(upcomingBirthdayList(30, now), []),
    settled(priceWatches(), []),
    settled(energySnapshot(7, now.getTime()), { rate: 8, days: [], devices: [] }),
    settled(securityState(), { on: false, away: false }),
    settled(readHealth(), []),
    settled(listRemindersRaw(), { items: [], briefingTime: null }),
  ]);

  return {
    at: now.toISOString(),
    currency: currency(),
    spending: {
      today: Math.round(todayTotal * 100) / 100,
      month: Math.round(monthTotal * 100) / 100,
      last14,
      categories: [...byCategory.entries()].map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 })).sort((a, b) => b.amount - a.amount),
      recent,
    },
    inbox: inbox.map((i) => ({ from: i.fromName, subject: i.subject, summary: i.summary, importance: i.importance, needsReply: i.needsReply })),
    parcels: parcels.map((p) => ({ store: p.store, item: p.item, status: p.status, expected: p.expected })),
    habits,
    birthdays,
    prices: prices.map((w) => ({ title: w.title, url: w.url, price: w.price ?? null, target: w.target, lowest: w.lowest ?? null, error: w.error ?? null })),
    energy,
    security: { on: security.on, away: security.away, since: security.since ?? null, lastAlert: security.lastAlert ?? null },
    health: [...health].sort((a, b) => a.date.localeCompare(b.date)).slice(-7),
    reminders: reminders.items
      .filter((r) => r.kind !== "notice")
      .slice(0, 6)
      .map((r) => ({ kind: r.kind, text: r.text, dueAt: r.dueAt })),
  };
}

export type DashboardData = Awaited<ReturnType<typeof dashboardData>>;
