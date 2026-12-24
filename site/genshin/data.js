// 育てる武器とキャラのデータの形と、ブラウザへの保存。
//
// 育てるもの: { id, kind, name, rarity, days, bonus, tracks, have }
//   kind は "weapon" か "talent"。rarity は武器だけが持つ。
//   name が catalog.js の一覧にあれば、rarity と days はその値にそろえる。
//   days は秘境がひらく曜日で、OPEN_DAYS の番号。まだ選んでいなければ null。
//   bonus は合成のボーナスで、"double"、"refund"、"none" のどれか。
//   tracks は上げるLvごとの { now, goal }。値は KINDS の stages の番号。
//   have は色ごとの所持数。
import { findEntry } from "./catalog.js";
import { KINDS, OPEN_DAYS, colorCount, countNeed } from "./game.js";

// 公開URLが /service/ だった頃からの名前。変えると保存済みのデータが読めなくなる。
export const STORAGE_KEY = "service/genshin/v3";
const OLD_STORAGE_KEY = "service/genshin";
export const MAX_COUNT = 9999;

const BONUSES = ["double", "refund", "none"];

export function createItem(kind, name) {
  return normalizeItem({ kind, name });
}

export function renameItem(item, name) {
  const { rarity, days } = normalizeItem({ ...item, name });
  Object.assign(item, { name, rarity, days });
}

export function itemName(item) {
  return item.name || KINDS[item.kind].name;
}

// 「いま」から「目標」までに必要な、色ごとの数。
export function totalNeed(item) {
  return item.tracks
    .map((track) => countNeed(item.kind, item.rarity, track.now, track.goal))
    .reduce((sum, counts) => sum.map((count, color) => count + counts[color]));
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
  const { stages } = KINDS[kind];
  return kind === "weapon" ? stages.length - 1 : stages.length - 2;
}

// 以前の版のうち id を付けていた版は、武器のLvを「80 未突破」「80 突破済」のように
// 1つの段階につき2つの番号で保存していた。段階の番号に直す。
function convertOldItem(raw) {
  if (raw?.kind !== "weapon" || raw.id === undefined) return raw;
  return { ...raw, tracks: raw.tracks.map(({ now, goal }) => ({ now: now >> 1, goal: goal >> 1 })) };
}

function normalizeItem(raw) {
  const kind = Object.hasOwn(KINDS, raw?.kind) ? raw.kind : "weapon";
  const { tracks, stages, steps } = KINDS[kind];
  const name = typeof raw?.name === "string" ? raw.name : "";
  const { rarity, days } = { ...raw, ...findEntry({ kind, name }) };
  return {
    id: typeof raw?.id === "string" ? raw.id : crypto.randomUUID().slice(0, 8),
    kind,
    name,
    rarity: kind === "weapon" ? (Object.hasOwn(steps, rarity) ? rarity : 5) : null,
    days: integer(days, 0, OPEN_DAYS.length - 1, null),
    bonus: BONUSES.includes(raw?.bonus) ? raw.bonus : "double",
    tracks: tracks.map((_, index) => {
      const track = raw?.tracks?.[index];
      const now = integer(track?.now, 0, stages.length - 1, 0);
      const goal = integer(track?.goal, 0, stages.length - 1, firstGoal(kind));
      return { now, goal: Math.max(now, goal) };
    }),
    have: counts(raw?.have, kind),
  };
}

function loadItems(key) {
  try {
    const items = JSON.parse(localStorage.getItem(key))?.items;
    return Array.isArray(items) ? items : null;
  } catch (error) {
    console.error(error);
    return null;
  }
}

export function loadState() {
  const items = loadItems(STORAGE_KEY) ?? loadItems(OLD_STORAGE_KEY)?.map(convertOldItem) ?? [];
  return { items: items.map(normalizeItem) };
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
