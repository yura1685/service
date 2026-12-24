// 武器やキャラの編集画面。入力を変えるたびに保存し、計算の結果を出し直す。
import { el } from "../assets/dom.js";
import { estimateRuns, isCertain, planCrafts, reachChance } from "./calc.js";
import { MAX_COUNT, gameToday, itemName, stageOf, totalNeed } from "./data.js";
import { COLORS, KINDS, OPEN_DAYS, WEEKDAYS, averageDrop, countNeed } from "./game.js";
import { gem } from "./parts.js";

const RESIN_PER_RUN = 20;
const RESIN_PER_DAY = 180;
const LOG_LIMIT = 5;

const BONUS_NAMES = { double: "10%で2倍", refund: "25%で返却", none: "なし" };

// 編集画面の要素を返す。3つ目の引数は、app.js が受け持つ保存や元に戻す操作。
export function renderEditor(item, items, { save, showToast, changeWithUndo, removeItem }) {
  const tabs = el("nav", { class: "tabs", "aria-label": "武器とキャラの切り替え" });
  const log = el("section", { class: "log", "aria-labelledby": "log-heading" });
  const results = createResults(item, changeWithUndo);

  // 変えた内容を保存し、計算し直す。
  function commit() {
    save();
    results.update();
  }

  function rename(event) {
    item.name = event.target.value;
    commit();
    showName();
  }

  function showName() {
    document.title = `${itemName(item)} | 秘境めぐり`;
    tabs.replaceChildren(
      ...items.map((other) =>
        el("a", { class: "tab", href: `#edit/${other.id}`, "aria-current": other === item && "page" }, itemName(other)),
      ),
    );
    showLog(false);
  }

  function showLog(showAll) {
    log.replaceChildren(
      el("h2", { id: "log-heading" }, "秘境の記録"),
      ...renderRecords(item, showAll, changeWithUndo),
      ...(!showAll && item.log.length > LOG_LIMIT
        ? [el("button", { type: "button", class: "text-button", onclick: () => showLog(true) }, "以前の記録も見る")]
        : []),
      el("button", { type: "button", class: "text-button", onclick: () => removeItem(item) }, `「${itemName(item)}」を削除`),
    );
  }

  showName();
  results.update();
  return [
    tabs,
    el(
      "div",
      { class: "columns" },
      renderForm(item, { rename, commit, showToast, changeWithUndo }),
      results.element,
      log,
    ),
  ];
}

// 入力

function renderForm(item, { rename, commit, showToast, changeWithUndo }) {
  const { tracks, steps } = KINDS[item.kind];
  const isWeapon = item.kind === "weapon";

  function change(key) {
    return (value) => {
      item[key] = value;
      commit();
    };
  }

  return el(
    "section",
    { class: "form", "aria-label": "入力" },
    el(
      "label",
      { class: "field" },
      el("span", {}, "名前"),
      el("input", { type: "text", placeholder: isWeapon ? "武器の名前" : "キャラの名前", value: item.name, oninput: rename }),
    ),
    isWeapon &&
      renderField("レア度", renderChoices("レア度", "rarity", [5, 4, 3].map((rarity) => [rarity, `★${rarity}`]), item.rarity, change("rarity"))),
    renderField(
      "秘境の曜日",
      renderChoices(
        "秘境の曜日",
        "days",
        OPEN_DAYS.map((days, index) => [index, days.map((day) => WEEKDAYS[day]).join("・")]),
        item.days,
        change("days"),
      ),
      el("p", { class: "hint" }, "日曜は、どの秘境もひらきます。"),
    ),
    tracks.map((name, index) => renderField(name, renderTrack(item, name, item.tracks[index], commit))),
    renderBonus(item, change("bonus")),
    renderStock(item, { commit, showToast, changeWithUndo }),
  );
}

function renderField(name, ...content) {
  return el("div", { class: "field" }, el("span", {}, name), el("div", {}, content));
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

function renderTrack(item, name, track, commit) {
  const { levels } = KINDS[item.kind];

  function renderGoals() {
    goal.replaceChildren(
      ...[...levels.keys()]
        .slice(track.now)
        .map((level) => el("option", { value: level }, level === track.now ? "上げない" : levels[level].name)),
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

  const now = el(
    "select",
    { "aria-label": `${name}のいまのLv`, onchange: changeNow },
    levels.map((level, index) => el("option", { value: index }, level.name)),
  );
  const goal = el("select", { "aria-label": `${name}の目標のLv`, onchange: changeGoal });
  now.value = track.now;
  renderGoals();
  return el("div", { class: `track ${item.kind}` }, el("label", {}, "いま", now), el("label", {}, "目標", goal));
}

function renderBonus(item, change) {
  const { crafters } = KINDS[item.kind];
  const hint = el("p", { class: "hint" });

  function changeBonus(bonus) {
    change(bonus);
    showHint();
  }

  function showHint() {
    hint.textContent = {
      double: `${crafters.double}で合成した場合です。`,
      refund: `${crafters.refund}で合成した場合です。使った3個のうち1個が戻ります。`,
      none: "ほかのキャラで合成した場合です。",
    }[item.bonus];
  }

  showHint();
  return renderField("合成", renderChoices("合成のボーナス", "bonus", Object.entries(BONUS_NAMES), item.bonus, changeBonus), hint);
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

function renderStock(item, { commit, showToast, changeWithUndo }) {
  const got = item.have.map(() => 0);
  let runs = 1;

  function record() {
    if (got.every((count) => count === 0)) {
      showToast("手に入れた数を入れてから押してください。");
      return;
    }
    changeWithUndo("記録して、所持数に足しました。", () => {
      item.have = item.have.map((count, color) => Math.min(count + got[color], MAX_COUNT));
      item.log.unshift({ date: gameToday().date, runs, got });
    });
    document.querySelector(".record").focus();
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
          el("th", { scope: "row" }, gem(item.kind, color), COLORS[color]),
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


function createResults(item, changeWithUndo) {
  const gauges = item.tracks.map((track, index) => createGauge(item, track, index, changeWithUndo));
  const goal = createGoal(item);
  const reach = el(
    "section",
    { class: `reach ${item.kind}` },
    el("h2", {}, "いまの素材で上げられるLv"),
    gauges.length > 1 && el("p", { class: "note" }, "それぞれ、天賦本をその天賦だけに使った場合です。"),
    gauges.map(({ element }) => element),
  );

  function update() {
    for (const part of [...gauges, goal]) part.update();
    reach.hidden = gauges.every(({ element }) => element.hidden);
  }

  const element = el(
    "section",
    { class: "results", "aria-label": "計算の結果" },
    el("div", { class: "results-inner" }, reach, goal.element),
  );
  return { element, update };
}

// 1つのLvについて、いまの素材でどこまで上げられるかを表示する。
// 武器は突破するごとに上限が上がるため、「80/90」のような突破の段階ごとに確率を出す。
function createGauge(item, track, index, changeWithUndo) {
  const { tracks, levels, stages } = KINDS[item.kind];
  const isWeapon = item.kind === "weapon";
  const last = stages.length - 1;

  const headline = el("p", { class: "headline" });
  const note = el("p", { class: "note" });
  const button = el("button", { type: "button", class: "text-button", onclick: () => raise() });
  const bars = stages.map(({ name }) => {
    const chance = el("span", { class: "chance" });
    const mark = el("span", { class: "mark" });
    const bar = el("li", { class: "bar" }, chance, el("span", { class: "water" }), el("span", { class: "level" }, name), mark);
    return { bar, chance, mark };
  });

  function needUntil(stage) {
    return countNeed(item.kind, item.rarity, stageOf(item, track.now), stage);
  }

  // 確実に進められる一番上の段階。
  function findSure() {
    let stage = stageOf(item, track.now);
    while (stage < last && isCertain(item.have, needUntil(stage + 1))) stage++;
    return stage;
  }

  // 目標を超えない範囲で、確実に上げられる一番上のLv。
  function findReachable() {
    const sure = findSure();
    return Math.min(levels.findLastIndex(({ stage }) => stage === sure), track.goal);
  }

  function raise() {
    const level = findReachable();
    changeWithUndo(`Lv.${levels[level].name}にして、使う素材を引きました。`, () => {
      const need = needUntil(stageOf(item, level));
      const { change } = planCrafts(item.have, need);
      item.have = item.have.map((count, color) => count + change[color] - need[color]);
      track.now = level;
    });
  }

  function describeNext(sure) {
    if (sure === last) return isWeapon && stageOf(item, track.now) === last ? ["突破はすべて済んでいます。"] : [];
    const need = needUntil(sure + 1);
    const rate = reachChance(item.have, need, item.bonus);
    const { top } = stages[sure];
    const next = stages[sure + 1].top;
    if (rate > 0) {
      return [el("b", {}, percent(rate)), isWeapon ? `の確率でLv.${top}を突破し、Lv.${next}まで` : `の確率でLv.${next}まで`];
    }
    const short = shortage(planCrafts(item.have, need).short);
    return [isWeapon ? `Lv.${top}の突破には、${short}必要です。` : `Lv.${next}には${short}必要です。`];
  }

  function update() {
    const now = stageOf(item, track.now);
    const goal = stageOf(item, track.goal);
    const sure = findSure();
    // 上げない天賦は表示しない。
    element.hidden = tracks.length > 1 && track.goal === track.now;

    bars.forEach(({ bar, chance, mark }, stage) => {
      const rate = stage <= sure ? 1 : reachChance(item.have, needUntil(stage), item.bonus);
      const reach = stage <= now ? "done" : stage <= sure ? "sure" : rate > 0 ? "maybe" : "none";
      bar.dataset.state = reach;
      bar.style.setProperty("--level", rate);
      chance.textContent = { done: "", sure: "確実", maybe: percent(rate, "<1%", ">99%"), none: "0%" }[reach];
      mark.textContent = stage === now ? "いま" : stage === goal ? "目標" : "";
    });

    headline.replaceChildren(el("b", {}, `Lv.${stages[sure].top}`), sure > now ? "まで確実" : "まで");
    note.replaceChildren(...describeNext(sure));

    const reachable = findReachable();
    button.hidden = stageOf(item, reachable) === now;
    button.textContent = `Lv.${levels[reachable].name}にして素材を引く`;
  }

  const element = el(
    "section",
    { class: "gauge" },
    el("div", { class: "answer" }, tracks.length > 1 && el("h3", {}, tracks[index]), headline, note),
    el("ol", { class: "bars", style: `--count: ${stages.length}`, "aria-label": "Lvごとの、上げられる確率" }, bars.map(({ bar }) => bar)),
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
    const need = totalNeed(item);
    table.hidden = need.every((count) => count === 0);
    if (table.hidden) {
      const hasGoal = item.tracks.some(({ now, goal }) => goal > now);
      headline.replaceChildren(hasGoal ? "秘境の素材を使わずに届きます" : "目標のLvを選んでください");
      note.textContent = hasGoal ? "" : "必要な素材の数と、秘境をまわる回数を計算します。";
      return;
    }

    showRuns(need);
    const { change, short } = planCrafts(item.have, need);
    body.replaceChildren(
      ...need.map((count, color) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, gem(item.kind, color), COLORS[color]),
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

    const { runs, average } = estimate;
    const resin = Math.round(average * RESIN_PER_RUN);
    const days = resin / RESIN_PER_DAY;
    headline.replaceChildren("秘境をあと約", el("b", {}, runs), "回");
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

// 秘境の記録

function formatDate(date) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}`;
}

function renderRecords(item, showAll, changeWithUndo) {
  if (item.log.length === 0) {
    return [el("p", { class: "note" }, "まだ記録がありません。秘境をまわったら、手に入れた数を入れて「記録する」を押してください。")];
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
  return [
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
  ];
}
