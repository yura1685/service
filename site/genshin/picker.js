// 武器やキャラを一覧から選ぶ画面。
import { el } from "../assets/dom.js";
import { CATALOG, GROUPS } from "./catalog.js";
import { daysName, renderChoices } from "./parts.js";

const LABELS = { weapon: "武器", talent: "キャラ" };
const ALL = "全部";

// 選んだものの名前を pick に渡す。addBlank を渡すと、一覧にないものを手で入力するボタンも出す。
export function openPicker(kind, pick, addBlank) {
  const label = LABELS[kind];
  // スマホでは見出しにフォーカスを置き、開いたときにキーボードで一覧が隠れないようにする。
  const isTouch = !matchMedia("(hover: hover)").matches;
  let group = ALL;

  const search = el("input", { type: "search", placeholder: "名前か素材で探す", "aria-label": "名前か素材で探す", oninput: showList });
  const list = el("ul", { class: "pick-list" });

  function changeGroup(value) {
    group = value;
    showList();
  }

  function showList() {
    const word = normalize(search.value);
    const found = CATALOG[kind].filter(
      (entry) => (group === ALL || entry.group === group) && normalize(`${entry.name} ${entry.series}`).includes(word),
    );
    list.replaceChildren(
      ...(found.length > 0 ? found.map(renderEntry) : [el("li", { class: "note" }, `あてはまる${label}がありません。`)]),
    );
    list.scrollTop = 0;
  }

  function renderEntry({ name, rarity, series, days }) {
    return el(
      "li",
      {},
      el(
        "button",
        { type: "button", onclick: () => close(() => pick(name)) },
        el("span", {}, name),
        el("span", { class: "hint" }, `★${rarity}　${series}　${daysName(days)}`),
      ),
    );
  }

  function close(next) {
    dialog.close();
    next();
  }

  const dialog = el(
    "dialog",
    {
      class: "picker",
      "aria-labelledby": "picker-heading",
      closedby: "any",
      onclose: () => dialog.remove(),
    },
    el("h2", { id: "picker-heading", tabindex: isTouch && -1, autofocus: isTouch }, `${label}を選ぶ`),
    search,
    renderChoices("種類", "group", [ALL, ...GROUPS[kind]].map((name) => [name, name.replace("長柄武器", "長柄")]), group, changeGroup),
    list,
    el(
      "form",
      { method: "dialog" },
      addBlank && el("button", { type: "button", class: "text-button", onclick: () => close(addBlank) }, "一覧にないものを入力"),
      el("button", {}, "キャンセル"),
    ),
  );
  showList();
  document.body.append(dialog);
  dialog.showModal();
}

// 全角と半角、ひらがなとカタカナの違いを無視して探せるようにする。
function normalize(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[ぁ-ゖ]/g, (letter) => String.fromCharCode(letter.charCodeAt(0) + 0x60));
}
