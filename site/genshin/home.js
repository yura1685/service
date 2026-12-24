// メインページ。今日集められる素材のまとめと、登録した武器とキャラの一覧。
import { el } from "../assets/dom.js";
import { estimateRuns, isCertain, planCrafts } from "./calc.js";
import { findEntry } from "./catalog.js";
import { gameToday, isOpen, itemName, totalNeed } from "./data.js";
import { COLORS, KINDS, OPEN_DAYS, WEEKDAYS, countNeed } from "./game.js";
import { daysName, gem } from "./parts.js";

// メインページの要素を返す。addItem は、選んだ種類の項目を追加して編集画面を開く。
export function renderHome(items, addItem) {
  const entries = items.map(summarize);
  return [renderToday(entries), renderLists(entries, addItem)];
}

// 一覧に出す内容をまとめる。
//   short    合成しても足りない、色ごとの数
//   level    目標までに使う素材のうち、集まった割合
//   runs     秘境をまわる回数。素材がそろっていれば0
//   hasGoal  目標がいまのLvより上か
function summarize(item) {
  const { drop } = KINDS[item.kind];
  const need = totalNeed(item);
  const { short } = planCrafts(item.have, need);
  // すでに使った分も数え、Lvを上げても割合が下がらないようにする。
  const path = item.tracks
    .map(({ goal }) => countNeed(item.kind, item.rarity, 0, goal))
    .reduce((sum, counts) => sum.map((count, color) => count + counts[color]));
  return {
    item,
    short,
    level: 1 - greenValue(short) / Math.max(1, greenValue(path)),
    runs: isCertain(item.have, need) ? 0 : estimateRuns(item.have, need, item.bonus, drop).runs,
    hasGoal: item.tracks.some(({ now, goal }) => goal > now),
  };
}

// 緑に直した数。1つ上の色は、緑3個にあたる。
function greenValue(counts) {
  return counts.reduce((sum, count, color) => sum + count * 3 ** color, 0);
}

function editLink({ id }, className, ...content) {
  return el("a", { class: className, href: `#edit/${id}` }, content);
}

// 素材の集まり具合を、宝石や本にたまった水で表す。足りないうちは、満ちて見えない高さにとどめる。
function renderVessel({ item, level, runs }) {
  const shown = runs > 0 ? Math.min(level, 0.9) : level;
  return el(
    "span",
    { class: `vessel ${item.kind}`, "aria-hidden": "true" },
    el("span", { class: "water", "data-state": shown > 0 ? "sure" : "none", style: `--level: ${shown}` }),
  );
}

function describeRuns({ runs, hasGoal }) {
  if (runs > 0) return ["あと約", el("b", {}, runs), "回"];
  return [hasGoal ? "素材がそろいました" : "目標は未定です"];
}

// 今日集められる素材

function renderToday(entries) {
  const { date, weekday } = gameToday();
  const [, month, day] = date.split("-").map(Number);
  const waiting = entries.filter(({ runs }) => runs > 0);
  const open = waiting.filter(({ item }) => isOpen(item, weekday));
  const isSunday = weekday === 0;
  const opened = isSunday ? "すべて" : daysName(OPEN_DAYS.findIndex((days) => days.includes(weekday)));

  return el(
    "section",
    { class: "today", "aria-labelledby": "today-heading" },
    el(
      "p",
      { class: "date" },
      el("b", {}, WEEKDAYS[weekday]),
      el("span", {}, `${month}月${day}日`),
      el("span", {}, `${opened}の秘境`),
    ),
    el(
      "div",
      {},
      el("h2", { id: "today-heading" }, "今日集められる素材"),
      open.length > 0
        ? el("ul", { class: "open" }, open.map(renderOpen))
        : el("p", { class: "note" }, describeNone(entries, waiting, weekday)),
      el("p", { class: "hint" }, "日本時間の午前5時に、次の曜日に切り替わります。"),
    ),
  );
}

function renderOpen(entry) {
  const { item, short } = entry;
  return el(
    "li",
    {},
    editLink(
      item,
      "open-item",
      renderVessel(entry),
      el("span", { class: "item-name" }, itemName(item)),
      el(
        "span",
        { class: "short" },
        short.map((count, color) => count > 0 && el("span", {}, gem(item.kind, color), `${COLORS[color]}${count}`)),
        findEntry(item) && el("span", { class: "series" }, findEntry(item).series),
      ),
      el("span", { class: "runs" }, describeRuns(entry)),
    ),
  );
}

// 今日集めるものがない理由と、次にすることを伝える。
function describeNone(entries, waiting, weekday) {
  if (entries.length === 0) return "武器か天賦を追加すると、その日に集められる素材がここに出ます。";
  if (waiting.length === 0) return "登録したものは、目標までの素材がそろっています。";
  const next = [1, 2, 3, 4, 5, 6].map((days) => (weekday + days) % 7).find((day) => waiting.some(({ item }) => item.days !== null && isOpen(item, day)));
  if (next === undefined) return "編集画面で秘境の曜日を選ぶと、その日に集められる素材がここに出ます。";
  return `今日はありません。次に集められるのは${WEEKDAYS[next]}曜日です。`;
}

// 登録した武器とキャラ

function renderLists(entries, addItem) {
  return el(
    "div",
    { class: "lists" },
    Object.entries(KINDS).map(([kind, { name }]) => {
      const shown = entries.filter(({ item }) => item.kind === kind);
      return el(
        "section",
        { "aria-labelledby": `${kind}-heading` },
        el(
          "div",
          { class: "list-head" },
          el("h2", { id: `${kind}-heading` }, name),
          el("button", { type: "button", class: "add", onclick: () => addItem(kind) }, `${name}を追加`),
        ),
        shown.length > 0
          ? el("ul", { class: "list" }, shown.map(renderItem))
          : el("p", { class: "note" }, kind === "weapon" ? "まだ武器がありません。" : "まだ天賦を上げるキャラがいません。"),
      );
    }),
  );
}

function renderItem(entry) {
  const { item } = entry;
  return el(
    "li",
    {},
    editLink(
      item,
      "list-item",
      renderVessel(entry),
      el("span", { class: "item-name" }, itemName(item)),
      el("span", { class: "runs" }, describeRuns(entry)),
      el(
        "span",
        { class: "item-info" },
        el("span", {}, `${item.rarity ? `★${item.rarity}　` : ""}${describeLevels(item)}`),
        el("span", {}, item.days === null ? "曜日は未登録" : daysName(item.days)),
      ),
    ),
  );
}

// 「70〜80 → 80〜90」や「1/6/6 → 6/9/10」のように表す。
function describeLevels(item) {
  const { stages } = KINDS[item.kind];
  const [now, goal] = ["now", "goal"].map((key) => item.tracks.map((track) => stages[track[key]].name).join("/"));
  return now === goal ? now : `${now} → ${goal}`;
}
