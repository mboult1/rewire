// Rewire's plan and screen-time logic. No browser APIs here, so it can be tested with Node
// (see test/planner.test.mjs). Mirrors GoalPlanner.kt / ScreenTime.kt in the Android app.

export const TOPICS = {
  science: "Science",
  history: "History",
  psychology: "Psychology",
  philosophy: "Philosophy",
  tech: "Tech",
  fiction: "Fiction",
  self: "Self-improvement",
  nature: "Nature",
};

// "How long can you read before reaching for your phone?"
export const FOCUS = {
  under5: { label: "Under 5 minutes", pages: 3, minutes: 5 },
  to15: { label: "5–15 minutes", pages: 5, minutes: 10 },
  to30: { label: "15–30 minutes", pages: 10, minutes: 15 },
  over30: { label: "30+ minutes", pages: 15, minutes: 20 },
};

/** Sites a limit goal defaults to. Work sites are never picked automatically. */
export const DISTRACTING = [
  "instagram.com", "youtube.com", "tiktok.com", "facebook.com", "x.com", "twitter.com",
  "reddit.com", "netflix.com", "twitch.tv", "snapchat.com", "pinterest.com",
];

export const MAX_PAGES = 40;
export const MAX_FOCUS_MINUTES = 45;
const DAY = 86_400_000;

// ---- Dates: plain "YYYY-MM-DD" strings in local time ----

const pad = (n) => String(n).padStart(2, "0");
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const epochDay = (s) => Math.round(Date.parse(s) / DAY); // Date.parse reads YYYY-MM-DD as UTC
export const addDays = (s, n) => new Date(Date.parse(s) + n * DAY).toISOString().slice(0, 10);
const mod = (a, n) => ((a % n) + n) % n;

// ---- Daily goals ----

export const dayNumber = (profile, date) => Math.max(0, epochDay(date) - epochDay(profile.startDate));
export const pagesFor = (profile, date) =>
  Math.min(MAX_PAGES, FOCUS[profile.focus].pages + Math.floor(dayNumber(profile, date) / 3));
export const focusMinutesFor = (profile, date) =>
  Math.min(MAX_FOCUS_MINUTES, FOCUS[profile.focus].minutes + Math.floor(dayNumber(profile, date) / 2));

const PRACTICES = [
  { title: "Focus session: %d minutes", detail: "One task, phone in another room. When you feel the urge to check it, notice it and keep going.", scale: 1 },
  { title: "Phone-free walk: %d minutes", detail: "No headphones, no phone. Let your mind wander. Getting bored is the point.", scale: 1 },
  { title: "Write it down: %d minutes", detail: "From memory, write what you remember from your last reading. Then look back and see what you missed.", scale: 0.5 },
  { title: "Deep listening: %d minutes", detail: "Listen to a full album or one long podcast episode, and do nothing else while it plays.", scale: 1.5 },
  { title: "Teach it back: %d minutes", detail: "Explain one idea you learned recently out loud, to a friend or to yourself, without notes.", scale: 0.5 },
];

const matches = (profile, item) => item.topics.some((t) => profile.interests.includes(t));

export function pickArticle(profile, library, date) {
  const all = library.filter((i) => i.kind === "article");
  const matching = all.filter((a) => matches(profile, a));
  const list = matching.length ? matching : all;
  return list.length ? list[mod(epochDay(date), list.length)] : null;
}

/** Book, article, practice, in that order; keeps as many as the user asked for (1–3). */
export function plan(profile, library, book, date) {
  const goals = [{
    id: "book",
    kind: "book",
    title: `Read ${pagesFor(profile, date)} pages`,
    detail: book ? book.title + (book.author ? ` by ${book.author}` : "") : "Any book you like.",
  }];

  const article = pickArticle(profile, library, date);
  if (article) {
    goals.push({
      id: "article",
      kind: "article",
      title: article.title,
      detail: `${article.minutes ? `About ${article.minutes} min. ` : ""}Read it start to finish without switching tabs.`,
      url: article.url,
    });
  }

  const practice = PRACTICES[mod(epochDay(date), PRACTICES.length)];
  const minutes = Math.max(5, Math.floor(focusMinutesFor(profile, date) * practice.scale));
  goals.push({ id: "practice", kind: "practice", title: practice.title.replace("%d", minutes), detail: practice.detail });

  return goals.slice(0, Math.min(3, Math.max(1, profile.goalsPerDay)));
}

/** Books not yet read, those matching the most interests first. */
export function recommendBooks(profile, library, retired = []) {
  const score = (b) => b.topics.filter((t) => profile.interests.includes(t)).length;
  return library
    .filter((i) => i.kind === "book" && !retired.includes(i.id))
    .map((b, index) => ({ b, index }))
    .sort((x, y) => score(y.b) - score(x.b) || x.index - y.index)
    .map((x) => x.b);
}

/** Days in a row with every goal done. An unfinished today doesn't break it. */
export function streak(completeDays, date) {
  const set = new Set(completeDays);
  let day = set.has(date) ? date : addDays(date, -1);
  let count = 0;
  while (set.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

// ---- Screen time ----
// usage = { "YYYY-MM-DD": { "youtube.com": seconds, ... }, ... }

export function buildReport(usage, date, days = 7) {
  const dayOf = (d) => {
    const sites = Object.entries(usage[d] || {})
      .map(([site, seconds]) => ({ site, minutes: Math.floor(seconds / 60) }))
      .filter((s) => s.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes);
    return { date: d, sites, total: sites.reduce((t, s) => t + s.minutes, 0) };
  };
  const previous = [];
  for (let i = days; i >= 1; i--) previous.push(dayOf(addDays(date, -i)));
  return { today: dayOf(date), previous };
}

const daysWithData = (report) => report.previous.filter((d) => d.total > 0);

export function dailyAverage(report) {
  const days = daysWithData(report);
  return days.length ? Math.floor(days.reduce((t, d) => t + d.total, 0) / days.length) : 0;
}

export function averageFor(report, site) {
  const days = daysWithData(report);
  if (!days.length) return 0;
  const sum = days.reduce((t, d) => t + (d.sites.find((s) => s.site === site)?.minutes || 0), 0);
  return Math.floor(sum / days.length);
}

/** Sites by total minutes over the whole report, most first. */
export function topSites(report) {
  const totals = {};
  for (const day of [...report.previous, report.today]) {
    for (const s of day.sites) totals[s.site] = (totals[s.site] || 0) + s.minutes;
  }
  return Object.entries(totals)
    .map(([site, minutes]) => ({ site, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
}

/** About 15% under the average, rounded to 5 minutes. Null under 10 min/day: not worth a limit. */
export function limitFromAverage(average) {
  if (average < 10) return null;
  const target = Math.round((average * 0.85) / 5) * 5;
  return Math.min(average - 5, Math.max(5, target));
}

/** The limit goal for the chosen site, or the most-used distracting site if none is chosen. */
export function limitFor(report, chosenSite) {
  const top = topSites(report);
  const pick = top.find((s) => s.site === chosenSite) || top.find((s) => DISTRACTING.includes(s.site));
  if (!pick) return null;
  const average = averageFor(report, pick.site);
  const limit = limitFromAverage(average);
  if (limit == null) return null;
  const used = report.today.sites.find((s) => s.site === pick.site)?.minutes || 0;
  return { site: pick.site, limit, average, used, over: used > limit };
}

export const formatMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

/** "www.youtube.com" -> "youtube.com". Null for non-web pages. */
export function siteOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.replace(/^(www\.|m\.)/, "");
  } catch {
    return null;
  }
}
