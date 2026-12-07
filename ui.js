// Tiny helper for building DOM safely (text is never parsed as HTML).
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "class") el.className = value;
    else if (key === "style") el.style.cssText = value;
    else if (key in el && typeof value !== "string") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export function render(root, ...children) {
  root.replaceChildren(...children.flat().filter(Boolean));
}

export function limitCard(limit, explain) {
  const pct = Math.min(100, (limit.used / limit.limit) * 100);
  return h("div", { class: `card ${limit.over ? "over" : ""}` },
    h("div", { class: "kind" }, "SCREEN TIME"),
    h("div", { class: "title" }, `Keep ${limit.site} under ${limit.limit} min today`),
    h("div", { class: "bar" }, h("div", { style: `width:${pct}%` })),
    h("div", { class: "detail" },
      limit.over
        ? `${limit.used} min used, ${limit.used - limit.limit} over. Tomorrow's a fresh start.`
        : `${limit.used} of ${limit.limit} min used`),
    explain && h("div", { class: "small" },
      `You've averaged ${limit.average} min a day this past week. The goal is about 15% less, and it moves down as your average drops.`),
  );
}
