// できあがったしおりの表示。編集画面のプレビュー、共有リンク、PDFのすべてで使う。
import {
  addDays,
  dayCount,
  dayName,
  formatDate,
  formatTime,
  hasLeg,
  isDate,
  isEmptyEntry,
  loadChecked,
  saveChecked,
} from "./data.js";
import { el } from "./dom.js";

function link(href, label) {
  return el("a", { href, target: "_blank", rel: "noopener noreferrer" }, label);
}

// 文章の中のURLをリンクにする。
function withLinks(value) {
  return value
    .split(/(https?:\/\/[^\s、。「」（）]+)/)
    .filter(Boolean)
    .map((part) => (/^https?:\/\//.test(part) ? link(part, part) : part));
}

function mapLink(place) {
  const href = /^https?:\/\//.test(place)
    ? place
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  return link(href, "地図");
}

// タイトルが長いほど文字を小さくする。英数字は半分の幅として数える。
function titleSize(title) {
  const width = Array.from(title).reduce((sum, char) => sum + (char.charCodeAt(0) < 256 ? 0.5 : 1), 0);
  if (width <= 5) return "large";
  return width <= 14 ? "medium" : "small";
}

function coverDates(shiori) {
  if (!isDate(shiori.start)) {
    return [];
  }
  const count = dayCount(shiori);
  const first = formatDate(shiori.start);
  if (count === 1) {
    return [first];
  }
  const last = formatDate(addDays(shiori.start, count - 1));
  return count === 2 ? [first, last] : [`${first}から`, `${last}まで`];
}

export function renderCover(shiori, heading = "h1") {
  return el(
    "div",
    { class: "cover" },
    el(
      heading,
      { class: `cover-title ${titleSize(shiori.title)}${shiori.title ? "" : " blank"}` },
      shiori.title || "旅の名前",
    ),
    el("div", { class: "cover-dates" }, coverDates(shiori).map((date) => el("p", {}, date))),
  );
}

function renderEntry(entry) {
  const note = [...withLinks(entry.memo)];
  if (entry.map) {
    note.push(mapLink(entry.map));
  }
  const stop = el(
    "li",
    { class: "stop" },
    el("time", {}, formatTime(entry.time)),
    el(
      "div",
      { class: "stop-body" },
      el("p", { class: "stop-title" }, entry.title),
      note.length > 0 && el("p", { class: "stop-note" }, note),
    ),
  );
  if (!hasLeg(entry)) {
    return [stop];
  }
  const { kind, detail } = entry.leg;
  const label = kind === "その他" && detail ? "" : kind;
  const leg = el(
    "li",
    { class: "leg" },
    el("p", {}, label && el("b", {}, label), detail && el("span", {}, detail)),
  );
  return [stop, leg];
}

function renderDay(shiori, index) {
  const entries = (shiori.days[index] ?? []).filter((entry) => !isEmptyEntry(entry));
  if (entries.length === 0) {
    return null;
  }
  return el(
    "section",
    { "data-part": index },
    el(
      "header",
      { class: "part-header" },
      el("h2", {}, dayName(index)),
      isDate(shiori.start) && el("p", {}, formatDate(addDays(shiori.start, index))),
    ),
    el("ol", { class: "thread" }, entries.flatMap(renderEntry)),
  );
}

function renderItems(shiori, checkable) {
  const items = [...new Set(shiori.items.split("\n").map((item) => item.trim()).filter(Boolean))];
  if (items.length === 0) {
    return null;
  }
  const checked = checkable ? loadChecked(shiori) : new Set();

  function toggle(event) {
    const { value, checked: on } = event.target;
    if (on) {
      checked.add(value);
    } else {
      checked.delete(value);
    }
    saveChecked(shiori, checked);
  }

  function renderItem(item) {
    if (!checkable) {
      return el("li", {}, el("span", { class: "box" }), item);
    }
    const box = el("input", { type: "checkbox", class: "box", value: item, onchange: toggle });
    box.checked = checked.has(item);
    return el("li", {}, el("label", {}, box, item));
  }

  return el(
    "section",
    { "data-part": "items" },
    el("header", { class: "part-header" }, el("h2", {}, "持ち物")),
    el("ul", { class: "items" }, items.map(renderItem)),
  );
}

function renderMemo(shiori) {
  if (!shiori.memo.trim()) {
    return null;
  }
  return el(
    "section",
    { "data-part": "memo" },
    el("header", { class: "part-header" }, el("h2", {}, "メモ")),
    el("p", { class: "memo" }, withLinks(shiori.memo.trim())),
  );
}

// checkable を true にすると、持ち物にチェックを付けられる。
export function renderSheet(shiori, { checkable = false } = {}) {
  const days = Array.from({ length: dayCount(shiori) }, (_, index) => renderDay(shiori, index));
  return el(
    "article",
    { class: "sheet" },
    renderCover(shiori),
    days,
    renderItems(shiori, checkable),
    renderMemo(shiori),
  );
}
