// 画面の表示と操作。入力を変えるたびに保存し、計算の結果を出し直す。
import { el } from "../assets/dom.js";
import { estimateRuns, isCertain, planCrafts, reachChance } from "./calc.js";
import { MAX_COUNT, STORAGE_KEY, createItem, loadState, saveState } from "./data.js";
import { COLORS, KINDS, averageDrop, countNeed } from "./game.js";

const RESIN_PER_RUN = 20;
const RESIN_PER_DAY = 180;
const LOG_LIMIT = 5;

const BONUS_NAMES = { double: "10%で2倍", refund: "25%で返却", none: "なし" };

const [tabs, form, results, log, toast] = ["tabs", "form", "results", "log", "toast"].map((id) =>
  document.getElementById(id),
);

let state = loadState();
let updateResults = () => {};
let toastTimer;

function currentItem() {
  return state.items[state.selected];
}

function itemName(item) {
  return item.name || KINDS[item.kind].name;
}

// 変えた内容を保存し、計算し直す。
function commit() {
  hideToast();
  try {
    saveState(state);
  } catch (error) {
    console.error(error);
    showToast("このブラウザに保存できませんでした。");
  }
  updateResults();
}

// 通知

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
  commit();
  render();
  const undo = () => {
    state = before;
    commit();
    render();
  };
  showToast(el("span", {}, message), el("button", { type: "button", onclick: undo }, "元に戻す"));
}

// 武器とキャラの切り替え

function renderTabs() {
  tabs.replaceChildren(
    ...state.items.map((item, index) =>
      el(
        "button",
        { type: "button", class: "tab", "aria-current": index === state.selected && "true", onclick: () => select(index) },
        itemName(item),
      ),
    ),
    el(
      "div",
      { class: "add" },
      Object.entries(KINDS).map(([kind, { name }]) =>
        el("button", { type: "button", class: "text-button", onclick: () => addItem(kind) }, `${name}を追加`),
      ),
    ),
  );
}

function select(index) {
  state.selected = index;
  commit();
  render();
  tabs.querySelector("[aria-current]").focus();
}

function addItem(kind) {
  state.items.push(createItem(kind));
  state.selected = state.items.length - 1;
  commit();
  render();
  form.querySelector("input").focus();
}

function removeItem() {
  changeWithUndo(`「${itemName(currentItem())}」を削除しました。`, () => {
    const [removed] = state.items.splice(state.selected, 1);
    if (state.items.length === 0) {
      state.items.push(createItem(removed.kind));
    }
    state.selected = Math.min(state.selected, state.items.length - 1);
  });
}

// 入力

function gem(color) {
  return el("span", { class: `gem ${currentItem().kind}`, "data-color": color });
}

function renderChoices(label, name, choices, value, change) {
  return el(
    "div",
    { class: "choices", role: "radiogroup", "aria-label": label },
    choices.map(([choice, text]) => {
      const input = el("input", { type: "radio", name, onchange: () => change(choice) });
      input.checked = choice === value;
      return el("label", {}, input, el("span", {}, text));
    }),
  );
}

function renderTrack(item, name, track) {
  const { levels } = KINDS[item.kind];

  function renderGoals() {
    const steps = [...levels.keys()].slice(track.now);
    goal.replaceChildren(
      ...steps.map((step) => el("option", { value: step }, step === track.now ? "上げない" : levels[step])),
    );
    goal.value = track.goal;
  }

  function changeNow() {
    track.now = Number(now.value);
    track.goal = Math.max(track.now, track.goal);
    renderGoals();
    commit();
  }

  function changeGoal() {
    track.goal = Number(goal.value);
    commit();
  }

  // 武器は「20〜40」のように、突破の段階ごとの範囲で選ぶ。
  const now = el(
    "select",
    { "aria-label": `${name}のいまのLv`, onchange: changeNow },
    levels.map((level, step) =>
      el("option", { value: step }, item.kind === "weapon" ? `${levels[step - 1] ?? 1}〜${level}` : level),
    ),
  );
  const goal = el("select", { "aria-label": `${name}の目標のLv`, onchange: changeGoal });
  now.value = track.now;
  renderGoals();
  return el(
    "div",
    { class: "field" },
    el("span", {}, name),
    el("div", { class: "track" }, el("label", {}, "いま", now), el("label", {}, "目標", goal)),
  );
}

function renderBonus(item) {
  const { crafters } = KINDS[item.kind];
  const hint = el("p", { class: "hint" });

  function change(bonus) {
    item.bonus = bonus;
    showHint();
    commit();
  }

  function showHint() {
    hint.textContent = {
      double: `${crafters.double}で合成した場合です。`,
      refund: `${crafters.refund}で合成した場合です。使った3個のうち1個が戻ります。`,
      none: "ほかのキャラで合成した場合です。",
    }[item.bonus];
  }

  showHint();
  return el(
    "div",
    { class: "field" },
    el("span", {}, "合成"),
    el("div", {}, renderChoices("合成のボーナス", "bonus", Object.entries(BONUS_NAMES), item.bonus, change), hint),
  );
}

function numberInput(label, value, min, change) {
  const read = () => Math.min(Math.max(Math.trunc(Number(input.value)), min), MAX_COUNT);
  const input = el("input", {
    type: "number",
    inputmode: "numeric",
    min,
    max: MAX_COUNT,
    "aria-label": label,
    value,
    onfocus: () => input.select(),
    oninput: () => change(read()),
    onblur: () => {
      input.value = read();
    },
  });
  return input;
}

function renderCounter(label, value, min, change) {
  const input = numberInput(label, value, min, change);

  function decrease() {
    input.stepDown();
    change(Number(input.value));
  }

  function increase() {
    input.stepUp();
    change(Number(input.value));
  }

  return el(
    "div",
    { class: "counter" },
    el("button", { type: "button", "aria-label": `${label}を1減らす`, onclick: decrease }, "−"),
    input,
    el("button", { type: "button", "aria-label": `${label}を1増やす`, onclick: increase }, "＋"),
  );
}

function renderStock(item) {
  const got = item.have.map(() => 0);
  let runs = 1;

  function record() {
    if (got.every((count) => count === 0)) {
      showToast("手に入れた数を入れてから押してください。");
      return;
    }
    changeWithUndo("記録して、所持数に足しました。", () => {
      item.have = item.have.map((count, color) => Math.min(count + got[color], MAX_COUNT));
      item.log.unshift({ date: today(), runs, got });
    });
    form.querySelector(".record").focus();
  }

  return el(
    "table",
    { class: "stock" },
    el(
      "thead",
      {},
      el("tr", {}, el("th", { scope: "col" }, "素材"), el("th", { scope: "col" }, "所持"), el("th", { scope: "col" }, "今回の獲得")),
    ),
    el(
      "tbody",
      {},
      item.have.map((count, color) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, gem(color), COLORS[color]),
          el(
            "td",
            {},
            numberInput(`${COLORS[color]}の所持数`, count, 0, (value) => {
              item.have[color] = value;
              commit();
            }),
          ),
          el(
            "td",
            {},
            renderCounter(`${COLORS[color]}の獲得数`, 0, 0, (value) => {
              got[color] = value;
            }),
          ),
        ),
      ),
      el(
        "tr",
        {},
        el("th", { scope: "row", colspan: 2 }, "まわった回数", el("span", { class: "hint" }, "濃縮樹脂は2回、脆弱樹脂は3回と数えます。")),
        el(
          "td",
          {},
          renderCounter("まわった回数", 1, 1, (value) => {
            runs = value;
          }),
        ),
      ),
    ),
    el(
      "tfoot",
      {},
      el(
        "tr",
        {},
        el("td", { colspan: 2, class: "hint" }, "所持に足して、下の記録に残します。"),
        el("td", {}, el("button", { type: "button", class: "record", onclick: record }, "記録する")),
      ),
    ),
  );
}

function renderForm() {
  const item = currentItem();
  const { name, tracks, steps } = KINDS[item.kind];

  function rename(event) {
    item.name = event.target.value;
    commit();
    renderTabs();
    renderLog();
  }

  function changeRarity(rarity) {
    item.rarity = rarity;
    commit();
  }

  form.replaceChildren(
    el(
      "label",
      { class: "field" },
      el("span", {}, "名前"),
      el("input", { type: "text", placeholder: item.kind === "weapon" ? "武器の名前" : "キャラの名前", value: item.name, oninput: rename }),
    ),
    ...(item.kind === "weapon"
      ? [
          el(
            "div",
            { class: "field" },
            el("span", {}, "レア度"),
            renderChoices("レア度", "rarity", [5, 4, 3].map((rarity) => [rarity, `★${rarity}`]), item.rarity, changeRarity),
          ),
        ]
      : []),
    ...tracks.map((track, index) => renderTrack(item, track, item.tracks[index])),
    renderBonus(item),
    renderStock(item),
  );
}

// 計算の結果

// 確実やできないと読み違えないように、100% や 0% には丸めない。
function percent(chance, under = "1%未満", over = "99%以上") {
  if (chance < 0.01) return under;
  return chance > 0.99 ? over : `${Math.round(chance * 100)}%`;
}

function shortage(short) {
  return short
    .map((count, color) => (count > 0 ? `${COLORS[color]}があと${count}個` : ""))
    .filter(Boolean)
    .join("、");
}

// 1つのLvについて、いまの素材でどこまで上げられるかを表示する。
function createGauge(item, index) {
  const { tracks, levels } = KINDS[item.kind];
  const track = item.tracks[index];
  const last = levels.length - 1;

  const headline = el("p", { class: "headline" });
  const note = el("p", { class: "note" });
  const button = el("button", { type: "button", class: "text-button", onclick: () => raise() });
  const bars = levels.map((level) => {
    const chance = el("span", { class: "chance" });
    const mark = el("span", { class: "mark" });
    const bar = el(
      "li",
      { class: "bar" },
      chance,
      el("span", { class: "water" }),
      el("span", { class: "level" }, level),
      mark,
    );
    return { bar, chance, mark };
  });

  function needUntil(step) {
    return countNeed(item.kind, item.rarity, track.now, step);
  }

  // 確実に上げられる一番上の段階。
  function findSure() {
    let step = track.now;
    while (step < last && isCertain(item.have, needUntil(step + 1))) step++;
    return step;
  }

  function raise() {
    const step = Math.min(findSure(), track.goal);
    changeWithUndo(`Lv.${levels[step]}にして、使う素材を引きました。`, () => {
      const need = needUntil(step);
      const { change } = planCrafts(item.have, need);
      item.have = item.have.map((count, color) => count + change[color] - need[color]);
      track.now = step;
    });
  }

  function update() {
    const { now, goal } = track;
    const sure = findSure();
    // 上げない天賦は表示しない。
    element.hidden = tracks.length > 1 && goal === now;

    bars.forEach(({ bar, chance, mark }, step) => {
      const rate = step <= sure ? 1 : reachChance(item.have, needUntil(step), item.bonus);
      const reach = step <= now ? "done" : step <= sure ? "sure" : rate > 0 ? "maybe" : "none";
      bar.dataset.state = reach;
      bar.style.setProperty("--chance", rate);
      chance.textContent = { done: "", sure: "確実", maybe: percent(rate, "<1%", ">99%"), none: "0%" }[reach];
      mark.textContent = step === now ? "いま" : step === goal ? "目標" : "";
    });

    headline.replaceChildren(el("b", {}, `Lv.${levels[sure]}`), sure > now ? "まで確実" : "まで");
    if (sure === last) {
      note.replaceChildren();
    } else {
      const need = needUntil(sure + 1);
      const rate = reachChance(item.have, need, item.bonus);
      const next = `Lv.${levels[sure + 1]}`;
      note.replaceChildren(
        ...(rate > 0
          ? [el("b", {}, percent(rate)), `の確率で${next}まで`]
          : [`${next}には${shortage(planCrafts(item.have, need).short)}必要です。`]),
      );
    }

    const reachable = Math.min(sure, goal);
    button.hidden = reachable === now;
    button.textContent = `Lv.${levels[reachable]}にして素材を引く`;
  }

  const element = el(
    "section",
    { class: "gauge" },
    el("div", { class: "answer" }, tracks.length > 1 && el("h3", {}, tracks[index]), headline, note),
    el("ol", { class: "bars", style: `--count: ${levels.length}`, "aria-label": "Lvごとの、上げられる確率" }, bars.map(({ bar }) => bar)),
    button,
  );
  return { element, update };
}

function createGoal(item) {
  const headline = el("p", { class: "headline" });
  const note = el("p", { class: "note" });
  const body = el("tbody");
  const table = el(
    "table",
    { class: "needs" },
    el("thead", {}, el("tr", {}, ["素材", "必要", "所持", "合成", "不足"].map((name) => el("th", { scope: "col" }, name)))),
    body,
  );

  function update() {
    const need = item.tracks
      .map(({ now, goal }) => countNeed(item.kind, item.rarity, now, goal))
      .reduce((sum, counts) => sum.map((count, color) => count + counts[color]));
    table.hidden = need.every((count) => count === 0);
    if (table.hidden) {
      headline.replaceChildren("目標のLvを選んでください");
      note.textContent = "必要な素材の数と、秘境をまわる回数を計算します。";
      return;
    }

    showRuns(need);
    const { change, short } = planCrafts(item.have, need);
    body.replaceChildren(
      ...need.map((count, color) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, gem(color), COLORS[color]),
          [count, item.have[color], signed(change[color]), short[color]].map((value) => el("td", {}, value)),
        ),
      ),
    );
  }

  function showRuns(need) {
    note.textContent = "";
    if (isCertain(item.have, need)) {
      headline.replaceChildren("いまの素材で届きます");
      return;
    }

    const chance = reachChance(item.have, need, item.bonus);
    const estimate = estimateRuns(item.have, need, item.bonus, KINDS[item.kind].drop);
    if (estimate.safe === 0) {
      headline.replaceChildren(el("b", {}, percent(chance)), "の確率で、いまの素材で届きます");
      return;
    }

    // 先に小数第1位でそろえ、画面に出す数どうしが食い違わないようにする。
    const average = Math.round(estimate.average * 10) / 10;
    const resin = Math.round(average * RESIN_PER_RUN);
    const days = resin / RESIN_PER_DAY;
    headline.replaceChildren("秘境をあと約", el("b", {}, Math.max(1, Math.round(average))), "回");
    note.textContent = [
      `期待値は${average.toFixed(1)}回、樹脂にすると${resin}${days >= 1 ? `（自然回復で${days.toFixed(1)}日分）` : ""}です。`,
      `${estimate.safe}回まわれば、90%の確率で届きます。`,
      chance > 0 ? `いまの素材だけで届く確率は${percent(chance)}です。` : "",
    ].join("");
  }

  const element = el(
    "section",
    { class: "goal" },
    el("h2", {}, "目標まで"),
    headline,
    note,
    table,
  );
  return { element, update };
}

function signed(count) {
  return count > 0 ? `＋${count}` : count < 0 ? `−${-count}` : 0;
}

function renderResults() {
  const item = currentItem();
  const gauges = item.tracks.map((_, index) => createGauge(item, index));
  const goal = createGoal(item);
  const reach = el(
    "section",
    { class: `reach ${item.kind}` },
    el("h2", {}, "いまの素材で上げられるLv"),
    gauges.length > 1 && el("p", { class: "note" }, "それぞれ、天賦本をその天賦だけに使った場合です。"),
    gauges.map(({ element }) => element),
  );
  updateResults = () => {
    for (const { update } of [...gauges, goal]) update();
    reach.hidden = gauges.every(({ element }) => element.hidden);
  };
  updateResults();
  results.replaceChildren(el("div", { class: "results-inner" }, reach, goal.element));
}

// 秘境の記録

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function formatDate(date) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}`;
}

function renderLog(showAll = false) {
  const item = currentItem();
  const heading = el("h2", { id: "log-heading" }, "秘境の記録");
  const remove = el("button", { type: "button", class: "text-button", onclick: removeItem }, `「${itemName(item)}」を削除`);
  if (item.log.length === 0) {
    log.replaceChildren(heading, el("p", { class: "note" }, "まだ記録がありません。秘境をまわったら、手に入れた数を入れて「記録する」を押してください。"), remove);
    return;
  }

  function removeRecord(index) {
    changeWithUndo("記録を取り消し、所持数から引きました。", () => {
      const [{ got }] = item.log.splice(index, 1);
      item.have = item.have.map((count, color) => Math.max(0, count - got[color]));
    });
  }

  const runs = item.log.reduce((sum, record) => sum + record.runs, 0);
  const total = item.have.map((_, color) => item.log.reduce((sum, { got }) => sum + got[color], 0));
  const shown = showAll ? item.log : item.log.slice(0, LOG_LIMIT);
  log.replaceChildren(
    heading,
    el(
      "table",
      { class: "records" },
      el(
        "thead",
        {},
        el("tr", {}, el("th", { scope: "col" }, "日付"), el("th", { scope: "col" }, "回数"), item.have.map((_, color) => el("th", { scope: "col" }, COLORS[color])), el("td")),
      ),
      el(
        "tbody",
        {},
        shown.map(({ date, runs: count, got }, index) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, formatDate(date)),
            el("td", {}, `${count}回`),
            got.map((number) => el("td", {}, number)),
            el("td", {}, el("button", { type: "button", class: "text-button", onclick: () => removeRecord(index) }, "取り消す")),
          ),
        ),
      ),
      el(
        "tfoot",
        {},
        el("tr", {}, el("th", { scope: "row" }, "合計"), el("td", {}, `${runs}回`), total.map((number) => el("td", {}, number)), el("td")),
        el("tr", {}, el("th", { scope: "row", colspan: 2 }, "平均なら"), averageDrop(item.kind).map((average) => el("td", {}, (average * runs).toFixed(1))), el("td")),
      ),
    ),
    ...(shown.length < item.log.length
      ? [el("button", { type: "button", class: "text-button", onclick: () => renderLog(true) }, "以前の記録も見る")]
      : []),
    remove,
  );
}

function render() {
  renderTabs();
  renderForm();
  renderResults();
  renderLog();
}

// 別のタブで変えた内容を反映する。
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    state = loadState();
    render();
  }
});

render();
