// 複数の画面で使う部品。
import { el } from "../assets/dom.js";
import { OPEN_DAYS, WEEKDAYS } from "./game.js";

// 素材の印。武器突破素材は宝石、天賦本は本の形にする。
export function gem(kind, color) {
  return el("span", { class: `gem ${kind}`, "data-color": color });
}

// 「月・木」のように、秘境がひらく曜日を表す。
export function daysName(days) {
  return OPEN_DAYS[days].map((day) => WEEKDAYS[day]).join("・");
}

// 1つだけ選ぶ、横並びの選択肢。
export function renderChoices(label, name, choices, value, change) {
  return el(
    "div",
    { class: "choices", role: "radiogroup", "aria-label": label, style: `--count: ${choices.length}` },
    choices.map(([choice, text]) => {
      const input = el("input", { type: "radio", name, onchange: () => change(choice) });
      input.checked = choice === value;
      return el("label", {}, input, el("span", {}, text));
    }),
  );
}
