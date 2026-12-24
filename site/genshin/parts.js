// メインページと編集画面の両方で使う部品。
import { el } from "../assets/dom.js";

// 素材の印。武器突破素材は宝石、天賦本は本の形にする。
export function gem(kind, color) {
  return el("span", { class: `gem ${kind}`, "data-color": color });
}
