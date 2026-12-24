// 一覧から選べる武器とキャラ。
import { CHARACTERS, MATERIALS, WEAPONS } from "./catalog-data.js";

// { name, rarity, group, series, days }
//   group は武器の種類か元素。series は秘境の素材の名前。days は OPEN_DAYS の番号。
function toEntry([name, rarity, group, material]) {
  const [series, days] = MATERIALS[material];
  return { name, rarity, group, series, days };
}

export const CATALOG = { weapon: WEAPONS.map(toEntry), talent: CHARACTERS.map(toEntry) };

export const GROUPS = {
  weapon: ["片手剣", "両手剣", "長柄武器", "弓", "法器"],
  talent: ["炎", "水", "風", "雷", "草", "氷", "岩"],
};

// 名前が一致するものを返す。なければ undefined。
export function findEntry({ kind, name }) {
  return CATALOG[kind].find((entry) => entry.name === name);
}
