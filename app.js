// Rewire for iPhone (and any phone): a web app you add to your home screen.
// Three tabs: Today, Books, Settings. Shares planner.js and ui.js with the browser extension.
import * as P from "./planner.js";
import * as S from "./store.js";
import { h, render } from "./ui.js";

const app = document.getElementById("app");
const tabs = document.getElementById("tabs");
const go = (hash) => { location.hash = hash; };

const isInstalled = () =>
  window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;

// ---- Today ----

async function todayView() {
  const profile = await S.get("profile", null);
  if (!profile) return go("settings");

  const date = P.todayStr();
  const goals = await S.goalsFor(date);
  const done = new Set(await S.doneIds(date));
  const doneCount = goals.filter((g) => done.has(g.id)).length;
  const streak = P.streak(await S.get("completeDays", []), date);
  const booksFinished = await S.get("booksFinished", 0);
  const hasBook = (await S.currentBook()) != null;

  const stats = [`${doneCount} of ${goals.length} done today`];
  if (streak) stats.push(`🔥 ${streak}-day streak`);
  if (booksFinished) stats.push(`📚 ${booksFinished} finished`);

  const goalCard = (goal) => {
    const checked = done.has(goal.id);
    const bookActions = goal.kind === "book" && h("div", {},
      hasBook
        ? [
          h("button", { class: "text", onclick: async () => { await S.retireBook(true); todayView(); } }, "I finished it"),
          h("button", { class: "text", onclick: () => go("books") }, "Change book"),
        ]
        : h("button", { class: "text", onclick: () => go("books") }, "Choose a book"));

    return h("label", { class: `card goal ${checked ? "checked" : ""}` },
      h("input", {
        type: "checkbox", checked,
        onchange: async (e) => { await S.setDone(date, goal.id, e.target.checked); todayView(); },
      }),
      h("div", { class: "grow" },
        h("div", { class: "kind" }, goal.kind.toUpperCase()),
        h("div", { class: "title" }, goal.title),
        h("div", { class: "detail" }, goal.detail),
        goal.url && h("a", { href: goal.url, target: "_blank", rel: "noopener" }, "Open article"),
        bookActions));
  };

  render(app,
    !isInstalled() && h("div", { class: "card install-tip" },
      h("div", { class: "title" }, "Add Rewire to your home screen"),
      h("div", { class: "detail" }, "In Safari, tap Share (the square with an arrow), then \"Add to Home Screen\". It'll open like a normal app.")),
    h("h1", {}, `Day ${P.dayNumber(profile, date) + 1}`),
    h("div", { class: "muted" }, stats.join("  ·  ")),
    h("div", { class: "bar" }, h("div", { style: `width:${goals.length ? (doneCount / goals.length) * 100 : 0}%` })),
    goals.map(goalCard),
    goals.length > 0 && doneCount === goals.length && h("div", { class: "card done-banner" },
      h("div", { class: "title" }, "All done for today 🎉"),
      h("div", {}, "Put the phone down and enjoy the rest of your day.")),
    h("div", { class: "card" },
      h("div", { class: "kind" }, "SCREEN TIME TIP"),
      h("div", { class: "detail" },
        "Set a daily limit on Instagram or TikTok in iPhone Settings → Screen Time → App Limits. " +
        "Pick a limit a bit under what you use now, and lower it each week.")),
  );
}

// ---- Books ----

async function booksView() {
  const profile = await S.get("profile", null);
  if (!profile) return go("settings");
  const current = await S.currentBook();
  const books = P.recommendBooks(profile, await S.library(), await S.get("retired", []));

  const title = h("input", { type: "text", placeholder: "Title", autocomplete: "off" });
  const author = h("input", { type: "text", placeholder: "Author (optional)", autocomplete: "off" });
  const add = h("button", { disabled: true, onclick: async () => {
    await S.chooseCustomBook(title.value.trim(), author.value.trim());
    go("today");
  } }, "Add this book");
  title.addEventListener("input", () => { add.disabled = !title.value.trim(); });

  render(app,
    h("h1", {}, "Your book"),
    current
      ? h("div", { class: "card" },
        h("div", { class: "kind" }, "READING NOW"),
        h("div", { class: "title" }, current.title),
        current.author && h("div", { class: "detail" }, current.author),
        h("button", { class: "text", onclick: async () => { await S.retireBook(true); booksView(); } }, "I finished it"),
        h("button", { class: "text", onclick: async () => { await S.retireBook(false); booksView(); } }, "Stop reading this"))
      : h("p", { class: "muted" }, "No book chosen, so any book counts for your reading goal."),

    h("h2", {}, "Already reading something?"),
    title, author, h("p", {}, add),

    h("h2", {}, "Recommended for you"),
    h("p", { class: "muted" }, "Based on your interests. Tap one to start it."),
    books.map((b) => h("div", { class: "card row" },
      h("div", { class: "grow" },
        h("div", { class: "title" }, b.title),
        b.author && h("div", { class: "detail" }, b.author),
        h("div", { class: "kind" }, b.topics.map((t) => P.TOPICS[t]).join(" · "))),
      h("button", { onclick: async () => { await S.chooseBook(b.id); go("today"); } },
        current?.id === b.id ? "Reading" : "Read"))),
  );
}

// ---- Settings (also the first-run sign-up) ----

async function settingsView() {
  const existing = await S.get("profile", null);
  const p = existing || { interests: [], focus: "to15", goalsPerDay: 2, nudgeHours: [] };

  const chip = (name, value, label, checked, type = "checkbox") =>
    h("label", { class: "chip" }, h("input", { type, name, value, checked }), h("span", {}, label));

  const form = h("form", {},
    h("h1", {}, existing ? "Settings" : "Let's rebuild your focus"),
    !existing && h("p", { class: "muted" }, "Three quick questions so your daily plan fits you."),

    h("h2", {}, "What are you curious about?"),
    h("p", { class: "muted" }, "Pick as many as you like."),
    h("div", { class: "chips" },
      Object.entries(P.TOPICS).map(([key, label]) => chip("interest", key, label, p.interests.includes(key)))),

    h("h2", {}, "How long can you read before reaching for your phone?"),
    h("p", { class: "muted" }, "Be honest. The plan starts where you are and grows from there."),
    Object.entries(P.FOCUS).map(([key, f]) =>
      h("label", { class: "radio" }, h("input", { type: "radio", name: "focus", value: key, checked: p.focus === key }), f.label)),

    h("h2", {}, "How many goals a day?"),
    h("div", { class: "chips" },
      [1, 2, 3].map((n) => chip("goals", String(n), n === 1 ? "1 goal" : `${n} goals`, p.goalsPerDay === n, "radio"))),

    h("p", { style: "margin-top:28px" },
      h("button", { type: "submit", id: "save" }, existing ? "Save" : "Start my plan")),
    h("p", { class: "small", id: "hint" }),
  );

  const values = (name) => [...form.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value);
  const update = () => {
    const ok = values("interest").length > 0;
    form.querySelector("#save").disabled = !ok;
    form.querySelector("#hint").textContent = ok ? "" : "Pick at least one interest to continue.";
  };
  form.addEventListener("change", update);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    await S.set({
      profile: {
        interests: values("interest"),
        focus: values("focus")[0],
        goalsPerDay: Number(values("goals")[0]),
        nudgeHours: p.nudgeHours,
        startDate: existing?.startDate || P.todayStr(),
      },
    });
    go("today");
  });
  update();
  render(app, form);
}

// ---- Router ----

const views = { today: todayView, books: booksView, settings: settingsView };
async function route() {
  const name = location.hash.slice(1) in views ? location.hash.slice(1) : "today";
  const hasProfile = (await S.get("profile", null)) != null;
  tabs.hidden = !hasProfile; // no tabs until sign-up is done
  tabs.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.hash === `#${name}`));
  window.scrollTo(0, 0);
  views[name]();
}
window.addEventListener("hashchange", route);
// Coming back to the app after midnight should show the new day.
document.addEventListener("visibilitychange", () => { if (!document.hidden) route(); });
route();

// Offline support: the app keeps working without signal once it's been opened once.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
