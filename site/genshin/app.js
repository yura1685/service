// 画面の切り替えと、保存、元に戻す操作。
//   #            メインページ
//   #edit/<id>   武器やキャラの編集
import { el } from "../assets/dom.js";
import { STORAGE_KEY, createItem, itemName, loadState, renameItem, saveState } from "./data.js";
import { renderEditor } from "./editor.js";
import { renderHome } from "./home.js";
import { openPicker } from "./picker.js";

const [main, tabs, back, help, helpButton, toast] = ["main", "tabs", "back", "help", "help-button", "toast"].map((id) =>
  document.getElementById(id),
);

let state = loadState();
let toastTimer;

function save() {
  hideToast();
  try {
    saveState(state);
  } catch (error) {
    console.error(error);
    showToast("このブラウザに保存できませんでした。");
  }
}

function hideToast() {
  clearTimeout(toastTimer);
  toast.replaceChildren();
}

function showToast(...content) {
  hideToast();
  toast.append(...content);
  toastTimer = setTimeout(hideToast, 8000);
}

// change で状態を変え、元に戻すボタンを出す。
function changeWithUndo(message, change) {
  const before = structuredClone(state);
  change();
  save();
  route();
  const undo = () => {
    state = before;
    save();
    route();
  };
  showToast(el("span", {}, message), el("button", { type: "button", onclick: undo }, "元に戻す"));
}

// 一覧から選んだものを追加し、編集画面を開く。
function addItem(kind) {
  function add(name) {
    const item = createItem(kind, name);
    state.items.push(item);
    save();
    history.pushState(null, "", `#edit/${item.id}`);
    route();
    window.scrollTo(0, 0);
  }

  function addBlank() {
    add("");
    main.querySelector("input").focus();
  }

  openPicker(kind, add, addBlank);
}

function pickName(item) {
  openPicker(item.kind, (name) => {
    renameItem(item, name);
    save();
    route();
  });
}

// 確認してから削除する。
function removeItem(item) {
  function remove() {
    changeWithUndo(`「${itemName(item)}」を削除しました。`, () => {
      state.items = state.items.filter(({ id }) => id !== item.id);
    });
  }

  const dialog = el(
    "dialog",
    { "aria-labelledby": "confirm-heading", closedby: "any", onclose: () => dialog.remove() },
    el("h2", { id: "confirm-heading" }, `「${itemName(item)}」を削除しますか？`),
    el("p", { class: "note" }, "登録したLvや所持数も消えます。"),
    el(
      "form",
      { method: "dialog" },
      el("button", { autofocus: true }, "キャンセル"),
      el("button", { class: "confirm", onclick: remove }, "削除する"),
    ),
  );
  document.body.append(dialog);
  dialog.showModal();
}

function route() {
  const item = state.items.find(({ id }) => location.hash === `#edit/${id}`);
  if (item) {
    document.title = `${itemName(item)} | 秘境めぐり`;
    back.href = "#";
    back.textContent = "一覧に戻る";
    main.replaceChildren(renderEditor(item, state.items, tabs, { save, showToast, changeWithUndo, pickName, removeItem }));
    tabs.querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
    return;
  }

  // 削除したものの編集画面からは、メインページに移る。
  if (location.hash) history.replaceState(null, "", "#");
  document.title = "秘境めぐり | 原神の武器と天賦の素材計算";
  back.href = "../";
  back.textContent = "由良の門に戻る";
  tabs.replaceChildren();
  main.replaceChildren(...renderHome(state.items, addItem));
}

helpButton.addEventListener("click", () => help.showModal());

window.addEventListener("hashchange", () => {
  route();
  window.scrollTo(0, 0);
});

// 別のタブで変えた内容を反映する。
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    state = loadState();
    route();
  }
});

// 開いたままにしていても、戻ってきたときに今日の曜日で表示する。
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !location.hash) route();
});

// 古いデータに付けた id がURLと食い違わないように、そろえた形で保存しておく。
if (state.items.length > 0) save();
route();
