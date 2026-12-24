// 育てる武器とキャラのデータの形と、ブラウザへの保存。
//
// 育てるもの: { id, kind, name, rarity, days, bonus, tracks, have, log }
//   kind は "weapon" か "talent"。rarity は武器だけが持つ。
//   days は秘境がひらく曜日で、OPEN_DAYS の番号。まだ選んでいなければ null。
//   bonus は合成のボーナスで、"double"、"refund"、"none" のどれか。
//   tracks は上げるLvごとの { now, goal }。値は KINDS の levels の番号。
//   have は色ごとの所持数。
// log の1件: { date, runs, got }
//   got は runs 回まわって手に入れた、色ごとの数。新しいものを先に置く。
import { KINDS, OPEN_DAYS, colorCount, countNeed } from "./game.js";

export const STORAGE_KEY = "service/genshin";
export const MAX_COUNT = 9999;

const BONUSES = ["double", "refund", "none"];

export function createItem(kind) {
  return normalizeItem({ kind });
}

export function itemName(item) {
  return item.name || KINDS[item.kind].name;
}

// 「いま」から「目標」までに必要な、色ごとの数。
export function totalNeed(item) {
  return item.tracks
    .map((track) => countNeed(item.kind, item.rarity, stageOf(item, track.now), stageOf(item, track.goal)))
    .reduce((sum, counts) => sum.map((count, color) => count + counts[color]));
}

export function stageOf(item, level) {
  return KINDS[item.kind].levels[level].stage;
}

// 秘境の日付。アジアサーバーは日本時間の午前5時に次の日になる。
export function gameToday() {
  const now = new Date(Date.now() + 4 * 60 * 60 * 1000);
  return { date: now.toISOString().slice(0, 10), weekday: now.getUTCDay() };
}

export function isOpen(item, weekday) {
  return weekday === 0 || (OPEN_DAYS[item.days]?.includes(weekday) ?? false);
}

// 保存したデータを、決まった形にそろえる。

function integer(value, min, max, fallback) {
  return Number.isInteger(value) ? Math.min(Math.max(value, min), max) : fallback;
}

function counts(raw, kind) {
  return Array.from({ length: colorCount(kind) }, (_, color) => integer(raw?.[color], 0, MAX_COUNT, 0));
}

// 最初の目標。武器は上限まで、天賦は知恵の冠がいらないLv.9まで。
function firstGoal(kind) {
  const { levels } = KINDS[kind];
  return kind === "weapon" ? levels.length - 1 : levels.length - 2;
}

// 最初の版では、武器のLvを「20〜40」のような段階の番号で保存していた。
// いまのLvは突破した直後、目標はその段階の上限として読みかえる。
function convertStages({ now, goal }) {
  const level = now > 0 ? now * 2 : 0;
  return { now: level, goal: goal === now ? level : goal * 2 + 1 };
}

function normalizeItem(raw) {
  const kind = Object.hasOwn(KINDS, raw?.kind) ? raw.kind : "weapon";
  const { tracks, levels, steps } = KINDS[kind];
  const isOld = Array.isArray(raw?.tracks) && raw.id === undefined;
  return {
    id: typeof raw?.id === "string" ? raw.id : crypto.randomUUID().slice(0, 8),
    kind,
    name: typeof raw?.name === "string" ? raw.name : "",
    rarity: kind === "weapon" ? (Object.hasOwn(steps, raw?.rarity) ? raw.rarity : 5) : null,
    days: integer(raw?.days, 0, OPEN_DAYS.length - 1, null),
    bonus: BONUSES.includes(raw?.bonus) ? raw.bonus : "double",
    tracks: tracks.map((_, index) => {
      const saved = raw?.tracks?.[index];
      const track = isOld && kind === "weapon" && saved ? convertStages(saved) : saved;
      const now = integer(track?.now, 0, levels.length - 1, 0);
      const goal = integer(track?.goal, 0, levels.length - 1, firstGoal(kind));
      return { now, goal: Math.max(now, goal) };
    }),
    have: counts(raw?.have, kind),
    log: (Array.isArray(raw?.log) ? raw.log : [])
      .filter((record) => /^\d{4}-\d{2}-\d{2}$/.test(record?.date))
      .map(({ date, runs, got }) => ({ date, runs: integer(runs, 1, MAX_COUNT, 1), got: counts(got, kind) })),
  };
}

export function loadState() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    console.error(error);
  }
  return { items: (Array.isArray(raw?.items) ? raw.items : []).map(normalizeItem) };
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
