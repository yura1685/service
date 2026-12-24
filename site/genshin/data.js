// 育てる武器とキャラのデータの形と、ブラウザへの保存。
//
// 育てるもの: { kind, name, rarity, bonus, tracks, have, log }
//   kind は "weapon" か "talent"。rarity は武器だけが持つ。
//   bonus は合成のボーナスで、"double"、"refund"、"none" のどれか。
//   tracks は上げるLvごとの { now, goal }。値は KINDS の levels の番号。
//   have は色ごとの所持数。
// log の1件: { date, runs, got }
//   got は runs 回まわって手に入れた、色ごとの数。新しいものを先に置く。
import { KINDS, colorCount } from "./game.js";

export const STORAGE_KEY = "service/genshin";
export const MAX_COUNT = 9999;

const BONUSES = ["double", "refund", "none"];

// 最初の目標。武器は上限まで、天賦は知恵の冠がいらないLv.9まで。
function firstGoal(kind) {
  const { levels } = KINDS[kind];
  return kind === "weapon" ? levels.length - 1 : levels.length - 2;
}

export function createItem(kind) {
  return normalizeItem({ kind });
}

function createState() {
  return { items: [createItem("weapon"), createItem("talent")], selected: 0 };
}

// 保存したデータを、決まった形にそろえる。

function integer(value, min, max, fallback) {
  return Number.isInteger(value) ? Math.min(Math.max(value, min), max) : fallback;
}

function counts(raw, kind) {
  return Array.from({ length: colorCount(kind) }, (_, color) => integer(raw?.[color], 0, MAX_COUNT, 0));
}

function normalizeItem(raw) {
  const kind = Object.hasOwn(KINDS, raw?.kind) ? raw.kind : "weapon";
  const { tracks, levels, steps } = KINDS[kind];
  return {
    kind,
    name: typeof raw?.name === "string" ? raw.name : "",
    rarity: kind === "weapon" ? (Object.hasOwn(steps, raw?.rarity) ? raw.rarity : 5) : null,
    bonus: BONUSES.includes(raw?.bonus) ? raw.bonus : "double",
    tracks: tracks.map((_, index) => {
      const track = raw?.tracks?.[index];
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

function normalizeState(raw) {
  const items = (Array.isArray(raw?.items) ? raw.items : []).map(normalizeItem);
  return items.length > 0 ? { items, selected: integer(raw.selected, 0, items.length - 1, 0) } : createState();
}

export function loadState() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch (error) {
    console.error(error);
    return createState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
