// Everything Rewire saves, in this browser's localStorage (on the phone only).
// Same functions as the extension's store.js, so the rest of the code is shared.
import * as P from "./planner.js";

const PREFIX = "rewire:";

let libraryCache = null;
export async function library() {
  if (!libraryCache) libraryCache = await (await fetch("content.json")).json();
  return libraryCache;
}

export async function get(key, fallback) {
  const raw = localStorage.getItem(PREFIX + key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function set(values) {
  for (const [key, value] of Object.entries(values)) {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  }
}

// ---- Book ----

export async function currentBook() {
  const book = await get("book", null);
  if (!book) return null;
  if (book.custom) return { id: "custom", title: book.title, author: book.author || null };
  return (await library()).find((i) => i.id === book.id) || null;
}

export const chooseBook = (id) => set({ book: { id } });
export const chooseCustomBook = (title, author) => set({ book: { custom: true, title, author: author || null } });

export async function retireBook(finished) {
  const book = await get("book", null);
  if (!book) return;
  const retired = await get("retired", []);
  if (!book.custom && !retired.includes(book.id)) retired.push(book.id);
  await set({ book: null, retired, booksFinished: (await get("booksFinished", 0)) + (finished ? 1 : 0) });
}

// ---- Goals ----

export async function goalsFor(date) {
  const profile = await get("profile", null);
  if (!profile) return [];
  return P.plan(profile, await library(), await currentBook(), date);
}

export async function doneIds(date) {
  return (await get("done", {}))[date] || [];
}

export async function setDone(date, goalId, isDone) {
  const done = await get("done", {});
  const ids = new Set(done[date] || []);
  isDone ? ids.add(goalId) : ids.delete(goalId);
  done[date] = [...ids];

  const allDone = (await goalsFor(date)).every((g) => ids.has(g.id));
  const complete = new Set(await get("completeDays", []));
  allDone ? complete.add(date) : complete.delete(date);
  await set({ done, completeDays: [...complete] });
}
