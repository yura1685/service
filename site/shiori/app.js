// 画面の切り替えと、一覧、編集、共有リンクの各画面。
//   #            しおりの一覧
//   #edit/<id>   編集
//   #s=<内容>    共有リンク
import { el } from "../assets/dom.js";
import {
  MAX_DAYS,
  addDays,
  createEntry,
  createId,
  createShiori,
  dayCount,
  dayName,
  daysBetween,
  decodeShiori,
  encodeShiori,
  formatDate,
  formatTime,
  hasLeg,
  isDate,
  isEmptyEntry,
  isStorageKey,
  listShiori,
  loadShiori,
  removeShiori,
  saveShiori,
  stayName,
  today,
} from "./data.js";
import { renderSheet } from "./sheet.js";

const LEG_KINDS = ["徒歩", "電車", "新幹線", "バス", "車", "タクシー", "飛行機", "その他"];

const app = document.getElementById("app");
const toast = document.getElementById("toast");
let toastTimer;

function hideToast() {
  clearTimeout(toastTimer);
  toast.replaceChildren();
}

function showUndo(message, undo) {
  const button = el("button", { type: "button", onclick: () => { hideToast(); undo(); } }, "元に戻す");
  hideToast();
  toast.append(el("span", {}, message), button);
  toastTimer = setTimeout(hideToast, 8000);
}

function setTitle(title) {
  document.title = title ? `${title} 旅のしおり` : "旅のしおり";
}

async function savePdf() {
  await document.fonts.ready;
  window.print();
}

// 一覧

// 出発が先のものから順に並べる。日程が未定のものは一番上に置く。
function sortTrips(records) {
  const key = ({ shiori }) => (isDate(shiori.start) ? shiori.start : "9999-12-31");
  return records.sort((a, b) => key(b).localeCompare(key(a)));
}

function tripNote(shiori) {
  if (!isDate(shiori.start)) {
    return { isPast: false, notes: [] };
  }
  const now = today();
  const count = dayCount(shiori);
  const isPast = addDays(shiori.start, count - 1) < now;
  const wait = daysBetween(now, shiori.start);
  const timing = wait > 0 ? `あと${wait}日` : wait === 0 ? "今日から" : "旅行中";
  return { isPast, notes: isPast ? [stayName(count)] : [stayName(count), timing] };
}

function showList() {
  setTitle("");
  const trips = sortTrips(listShiori());

  function remove({ id, shiori, updated }, index) {
    removeShiori(id);
    showList();
    const links = app.querySelectorAll(".trip a");
    links[Math.min(index + 1, links.length - 1)].focus();
    showUndo(`「${shiori.title || "名前のないしおり"}」を削除しました。`, () => {
      saveShiori(id, shiori, updated);
      showList();
    });
  }

  function renderTrip(record, index) {
    const { id, shiori } = record;
    const name = shiori.title || "名前のないしおり";
    const { isPast, notes } = tripNote(shiori);
    const trip = el(
      "li",
      { class: isPast ? "trip past" : "trip" },
      el("p", { class: "trip-date" }, isDate(shiori.start) ? formatDate(shiori.start) : "日程は未定"),
      el(
        "div",
        {},
        el("a", { class: "trip-title", href: `#edit/${id}` }, name),
        el(
          "p",
          { class: "trip-notes" },
          notes.map((note) => el("span", {}, note)),
          el(
            "button",
            { type: "button", class: "text-button", "aria-label": `「${name}」を削除`, onclick: () => remove(record, index) },
            "削除",
          ),
        ),
      ),
    );
    const year = shiori.start.slice(0, 4);
    const isNewYear = year && year !== trips[index - 1]?.shiori.start.slice(0, 4);
    return isNewYear ? [el("li", { class: "trip-year" }, el("h2", {}, `${year}年`)), trip] : trip;
  }

  app.className = "list-view";
  app.replaceChildren(
    el("header", { class: "list-title" }, el("h1", {}, "旅のしおり"), el("p", {}, "予定を書くと、しおりになります。")),
    el(
      "div",
      {},
      el(
        "ol",
        { class: "trips" },
        el("li", { class: "trip new" }, el("a", { class: "button fill", href: `#edit/${createId()}` }, "新しいしおりを作る")),
        trips.flatMap(renderTrip),
      ),
      el("a", { class: "hub-link", href: "../" }, "由良の門に戻る"),
    ),
  );
}

// 編集

function showEditor(id) {
  const shiori = loadShiori(id) ?? createShiori();
  let tab = 0;
  // 開いている入力欄。part は "entry"（予定）か "leg"（交通手段）。
  let open = null;
  let shareLink = null;

  const status = el("p", { class: "status", role: "status" });
  const tabs = el("nav", { class: "tabs", "aria-label": "入力する内容" });
  const panel = el("div", { class: "panel" });
  const preview = el("section", { class: "preview", "aria-label": "できあがり" });
  const dateMessage = el("p", { class: "field-message", role: "status" });

  function updatePreview() {
    setTitle(shiori.title);
    const { scrollTop } = preview;
    preview.replaceChildren(renderSheet(shiori));
    preview.scrollTop = scrollTop;
  }

  function commit() {
    shareLink = null;
    try {
      saveShiori(id, shiori);
      status.textContent = "このブラウザに保存しました";
    } catch (error) {
      console.error(error);
      status.textContent = "保存できませんでした。共有リンクを控えてください";
    }
    updatePreview();
  }

  // 日程

  function updateDateMessage() {
    const complete = isDate(shiori.start) && isDate(shiori.end);
    const days = complete ? daysBetween(shiori.start, shiori.end) + 1 : 1;
    dateMessage.textContent =
      days < 1 ? "帰る日が、出発する日より前になっています。"
      : days > MAX_DAYS ? `しおりにできるのは${MAX_DAYS}日分までです。`
      : "";
  }

  function changeDates() {
    if (typeof tab === "number" && tab >= dayCount(shiori)) {
      tab = 0;
      open = null;
    }
    updateDateMessage();
    commit();
    renderTabs();
    renderPanel();
  }

  // 年を打っている途中の値（0002年など）は、打ち終わるまで反映しない。
  function isTyping(value) {
    return value !== "" && !isDate(value);
  }

  // 出発日を変えたら、日数を保ったまま帰る日も動かす。
  function changeStart({ target: { value } }) {
    if (isTyping(value)) return;
    if (isDate(value) && isDate(shiori.start) && isDate(shiori.end) && shiori.start <= shiori.end) {
      shiori.end = addDays(value, daysBetween(shiori.start, shiori.end));
      endInput.value = shiori.end;
    }
    shiori.start = value;
    changeDates();
  }

  function changeEnd({ target: { value } }) {
    if (isTyping(value)) return;
    shiori.end = value;
    changeDates();
  }

  // max を付けると、Chromeで年が4桁に限られる。
  const startInput = el("input", {
    type: "date", max: "9999-12-31", value: shiori.start, "aria-label": "出発する日", onchange: changeStart,
  });
  const endInput = el("input", {
    type: "date", max: "9999-12-31", value: shiori.end, "aria-label": "帰る日", onchange: changeEnd,
  });

  // タブ

  function selectTab(value) {
    closeOpen();
    tab = value;
    renderTabs();
    renderPanel();
    tabs.querySelector("[aria-current]").focus();
    const part = preview.querySelector(`[data-part="${value}"]`);
    if (part) {
      preview.scrollTop = part.offsetTop - 40;
    }
  }

  function renderTabs() {
    const names = Array.from({ length: dayCount(shiori) }, (_, index) => [index, dayName(index)]);
    names.push(["items", "持ち物"], ["memo", "メモ"]);
    tabs.replaceChildren(
      ...names.map(([value, name]) =>
        el("button", { type: "button", "aria-current": tab === value && "true", onclick: () => selectTab(value) }, name),
      ),
    );
  }

  // 予定

  function currentDay() {
    while (shiori.days.length <= tab) {
      shiori.days.push([]);
    }
    return shiori.days[tab];
  }

  // 何も書かずに閉じた予定や交通手段は残さない。
  function closeOpen() {
    if (!open) return;
    const { entry } = open;
    open = null;
    if (!hasLeg(entry)) {
      entry.leg = null;
    }
    const day = currentDay();
    if (isEmptyEntry(entry) && day.includes(entry)) {
      day.splice(day.indexOf(entry), 1);
      commit();
    }
  }

  function openPart(entry, part) {
    closeOpen();
    open = { entry, part };
    renderPanel();
    panel.querySelector(".open :is(input:checked, input)").focus();
  }

  function closePart() {
    const { entry, part } = open;
    closeOpen();
    renderPanel();
    const index = currentDay().indexOf(entry);
    const target = panel.querySelector(`[data-row="${part}-${index}"]`) ?? panel.querySelector(".add");
    target.focus();
  }

  function addEntry() {
    closeOpen();
    const entry = createEntry();
    currentDay().push(entry);
    openPart(entry, "entry");
  }

  function removeEntry(entry) {
    const day = currentDay();
    const index = day.indexOf(entry);
    day.splice(index, 1);
    open = null;
    commit();
    renderPanel();
    panel.querySelector(".add").focus();
    showUndo("予定を削除しました。", () => {
      day.splice(index, 0, entry);
      commit();
      renderPanel();
    });
  }

  function moveEntry(entry, step) {
    const day = currentDay();
    const index = day.indexOf(entry);
    if (!day[index + step]) return;
    day.splice(index, 1);
    day.splice(index + step, 0, entry);
    commit();
    renderPanel();
    panel.querySelector(`[data-move="${step}"]`).focus();
  }

  // 時刻を変えた予定を、前後の時刻と順番が合う位置に動かす。
  function placeByTime(entry) {
    const day = currentDay();
    const index = day.indexOf(entry);
    const isLate = day.slice(0, index).some((other) => other.time > entry.time);
    const isEarly = day.slice(index + 1).some((other) => other.time && other.time < entry.time);
    if (index < 0 || !entry.time || (!isLate && !isEarly)) return;
    day.splice(index, 1);
    const next = day.findIndex((other) => other.time > entry.time);
    day.splice(next < 0 ? day.length : next, 0, entry);
    commit();
  }

  function bind(target, name) {
    return {
      value: target[name],
      oninput: (event) => {
        target[name] = event.target.value;
        commit();
      },
    };
  }

  function renderEntryForm(entry) {
    const time = el("input", { type: "time", "aria-label": "時刻", ...bind(entry, "time") });
    const openedTime = entry.time;
    time.addEventListener("blur", () => {
      if (entry.time !== openedTime) placeByTime(entry);
    });
    return el(
      "div",
      { class: "open entry-form" },
      time,
      el("input", { type: "text", "aria-label": "予定", placeholder: "場所やすること", ...bind(entry, "title") }),
      el("label", {}, el("span", {}, "メモ"), el("textarea", { rows: 2, ...bind(entry, "memo") })),
      el(
        "label",
        {},
        el("span", {}, "地図"),
        el("input", { type: "text", placeholder: "地図で探す場所の名前、またはURL", ...bind(entry, "map") }),
      ),
      el(
        "div",
        { class: "form-actions" },
        el("button", { type: "button", class: "text-button", onclick: closePart }, "閉じる"),
        el("button", { type: "button", class: "text-button", "data-move": -1, onclick: () => moveEntry(entry, -1) }, "上へ"),
        el("button", { type: "button", class: "text-button", "data-move": 1, onclick: () => moveEntry(entry, 1) }, "下へ"),
        el("button", { type: "button", class: "text-button", onclick: () => removeEntry(entry) }, "削除"),
      ),
    );
  }

  function renderLegForm(entry) {
    const leg = (entry.leg ??= { kind: "", detail: "" });

    function renderKind(kind) {
      const input = el("input", {
        type: "radio", name: "leg-kind", ...bind(leg, "kind"), value: kind,
      });
      input.checked = leg.kind === kind;
      return el("label", {}, input, el("span", {}, kind));
    }

    function removeLeg() {
      entry.leg = null;
      commit();
      closePart();
    }

    return el(
      "div",
      { class: "open leg-form" },
      el("fieldset", {}, el("legend", {}, "交通手段"), el("div", { class: "kinds" }, LEG_KINDS.map(renderKind))),
      el("input", {
        type: "text", "aria-label": "所要時間や列車名", placeholder: "所要時間や列車名など", ...bind(leg, "detail"),
      }),
      el(
        "div",
        { class: "form-actions" },
        el("button", { type: "button", class: "text-button", onclick: closePart }, "閉じる"),
        el("button", { type: "button", class: "text-button", onclick: removeLeg }, "削除"),
      ),
    );
  }

  function renderEntryRow(entry, index) {
    if (open?.entry === entry && open.part === "entry") {
      return renderEntryForm(entry);
    }
    return el(
      "button",
      { type: "button", class: "row", "data-row": `entry-${index}`, onclick: () => openPart(entry, "entry") },
      el("span", {}, formatTime(entry.time)),
      el("span", { class: entry.title ? null : "blank" }, entry.title || "名前のない予定"),
    );
  }

  function renderLegRow(entry, index) {
    if (open?.entry === entry && open.part === "leg") {
      return renderLegForm(entry);
    }
    const shown = hasLeg(entry);
    // 最後の予定の後には、次の予定ができるまで追加の欄を出さない。
    if (!shown && index === currentDay().length - 1) {
      return null;
    }
    return el(
      "button",
      { type: "button", class: "row leg-row", "data-row": `leg-${index}`, onclick: () => openPart(entry, "leg") },
      shown
        ? [el("b", {}, entry.leg.kind), el("span", {}, entry.leg.detail)]
        : el("span", { class: "underline" }, "交通手段を追加"),
    );
  }

  function renderPanel() {
    if (tab === "items") {
      panel.replaceChildren(
        el("label", { class: "note-field" }, el("span", {}, "1行に1つずつ書きます。"),
          el("textarea", { rows: 12, placeholder: "切符\n充電器\n着替え", ...bind(shiori, "items") })),
      );
      return;
    }
    if (tab === "memo") {
      panel.replaceChildren(
        el("label", { class: "note-field" }, el("span", {}, "宿の連絡先や予算など、自由に書けます。"),
          el("textarea", { rows: 12, ...bind(shiori, "memo") })),
      );
      return;
    }
    panel.replaceChildren(
      ...currentDay().flatMap((entry, index) => [renderEntryRow(entry, index), renderLegRow(entry, index)]).filter(Boolean),
      el("button", { type: "button", class: "text-button add", onclick: addEntry }, "予定を追加"),
    );
  }

  // 共有とPDF

  async function makeLink() {
    shareLink ??= `${location.origin}${location.pathname}#s=${await encodeShiori(shiori)}`;
    return shareLink;
  }

  async function copyLink() {
    let url;
    try {
      url = await makeLink();
    } catch (error) {
      console.error(error);
      status.textContent = "共有リンクを作れませんでした。ブラウザを更新してお試しください";
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "共有リンクをコピーしました";
    } catch (error) {
      console.error(error);
      showLink(url);
    }
  }

  // コピーが許可されていないブラウザでは、リンクを表示して手でコピーしてもらう。
  function showLink(url) {
    const field = el("textarea", { rows: 5, readonly: true, "aria-label": "共有リンク", value: url });
    const dialog = el(
      "dialog",
      { onclose: () => dialog.remove() },
      el("p", {}, "このリンクをコピーして送ってください。"),
      field,
      el("form", { method: "dialog" }, el("button", { class: "button" }, "閉じる")),
    );
    app.append(dialog);
    dialog.showModal();
    field.select();
  }

  function setView(view) {
    app.dataset.view = view;
    for (const button of switcher.children) {
      button.setAttribute("aria-pressed", button.dataset.view === view);
    }
  }

  const switcher = el(
    "div",
    { class: "switcher", role: "group", "aria-label": "画面の切り替え" },
    el("button", { type: "button", "data-view": "form", onclick: () => setView("form") }, "入力"),
    el("button", { type: "button", "data-view": "sheet", onclick: () => setView("sheet") }, "しおり"),
  );

  app.className = "edit-view";
  app.replaceChildren(
    el(
      "header",
      { class: "bar" },
      el("p", { class: "site-name" }, "旅のしおり"),
      el("a", { href: "#" }, "一覧に戻る"),
      status,
      el("button", { type: "button", class: "button", onclick: () => { setView("sheet"); savePdf(); } }, "PDFで保存"),
      el("button", { type: "button", class: "button fill", onclick: copyLink }, "共有リンクをコピー"),
    ),
    switcher,
    el(
      "div",
      { class: "columns" },
      el(
        "section",
        { class: "form", "aria-label": "入力" },
        el(
          "label",
          { class: "field" },
          el("span", {}, "タイトル"),
          el("input", { type: "text", placeholder: "旅の名前", ...bind(shiori, "title") }),
        ),
        el(
          "div",
          { class: "field" },
          el("span", {}, "日程"),
          el("div", { class: "dates" }, startInput, "から", endInput),
          dateMessage,
        ),
        tabs,
        panel,
      ),
      preview,
    ),
  );
  setView("form");
  updateDateMessage();
  renderTabs();
  renderPanel();
  updatePreview();
}

// 共有リンク

async function showShared(encoded) {
  let shiori;
  try {
    shiori = await decodeShiori(encoded);
  } catch (error) {
    console.error(error);
  }
  if (location.hash !== `#s=${encoded}`) return;

  app.className = "shared-view";
  if (!shiori) {
    setTitle("");
    app.replaceChildren(
      el(
        "div",
        { class: "notice" },
        el("p", {}, "このリンクのしおりを開けませんでした。リンクが途中で切れていないか確かめてください。"),
        el("a", { href: "#" }, "旅のしおりのページへ"),
      ),
    );
    return;
  }

  function editCopy() {
    const id = createId();
    try {
      saveShiori(id, shiori);
      location.hash = `edit/${id}`;
    } catch (error) {
      console.error(error);
      message.textContent = "このブラウザには保存できませんでした。";
    }
  }

  const message = el("p", { role: "status" });
  setTitle(shiori.title);
  app.replaceChildren(
    renderSheet(shiori, { checkable: true }),
    el(
      "footer",
      { class: "shared-actions" },
      el("button", { type: "button", class: "text-button", onclick: savePdf }, "PDFで保存"),
      el("button", { type: "button", class: "text-button", onclick: editCopy }, "コピーして編集"),
      el("a", { href: "#" }, "しおりを作る"),
      message,
    ),
  );
}

function route() {
  hideToast();
  const hash = location.hash.slice(1);
  if (hash.startsWith("s=")) {
    showShared(hash.slice(2));
  } else if (hash.startsWith("edit/")) {
    showEditor(hash.slice(5));
  } else {
    showList();
  }
}

window.addEventListener("hashchange", () => {
  route();
  window.scrollTo(0, 0);
});

// 別のタブで変えた内容を反映する。
window.addEventListener("storage", (event) => {
  if (isStorageKey(event.key) && !location.hash.startsWith("#s=")) {
    route();
  }
});

route();
