// 武器やキャラの編集画面。入力を変えるたびに保存し、計算の結果を出し直す。
import { el } from "../assets/dom.js";
import { estimateRuns, isCertain, planCrafts, reachChance } from "./calc.js";
import { findEntry } from "./catalog.js";
import { MAX_COUNT, itemName, renameItem, totalNeed } from "./data.js";
import { COLORS, KINDS, OPEN_DAYS, countNeed } from "./game.js";
import { daysName, gem, renderChoices } from "./parts.js";

const RESIN_PER_RUN = 20;
const RESIN_PER_DAY = 180;

const BONUS_NAMES = { double: "10%で2倍", refund: "25%で返却", none: "なし" };

// 編集画面の要素を返し、上部の tabs に切り替えのリンクを並べる。最後の引数は、app.js が受け持つ保存や元に戻す操作。
export function renderEditor(item, items, tabs, { save, showToast, changeWithUndo, pickName, removeItem }) {
  const removeButton = el("button", { type: "button", class: "text-button", onclick: () => removeItem(item) });
  const results = createResults(item);

  // 変えた内容を保存し、計算し直す。
  function commit() {
    save();
    results.update();
  }

  function rename(name) {
    renameItem(item, name);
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
    removeButton.textContent = `「${itemName(item)}」を削除する`;
  }

  showName();
  results.update();
  return el(
    "div",
    { class: "columns" },
    renderForm(item, { rename, commit, showToast, changeWithUndo, pickName }),
    results.element,
    el("div", { class: "remove" }, removeButton),
  );
}

// 入力

function renderForm(item, { rename, commit, showToast, changeWithUndo, pickName }) {
  const { tracks } = KINDS[item.kind];
  const isWeapon = item.kind === "weapon";
  const material = el("div");

  function change(key) {
    return (value) => {
      item[key] = value;
      commit();
    };
  }

  function changeName(event) {
    rename(event.target.value);
    showMaterial();
  }

  // 一覧にある名前なら、レア度と曜日は決まっているので選ばせない。
  function showMaterial() {
    const entry = findEntry(item);
    if (entry) {
      material.replaceChildren(renderField("素材", [isWeapon && `★${entry.rarity}`, entry.series, daysName(entry.days)].filter(Boolean).join("　")));
      return;
    }
    const rarities = [5, 4, 3].map((rarity) => [rarity, `★${rarity}`]);
    const days = [...OPEN_DAYS.keys()].map((index) => [index, daysName(index)]);
    material.replaceChildren(
      ...(isWeapon ? [renderField("レア度", renderChoices("レア度", "rarity", rarities, item.rarity, change("rarity")))] : []),
      renderField("秘境の曜日", renderChoices("秘境の曜日", "days", days, item.days, change("days"))),
    );
  }

  showMaterial();
  return el(
    "section",
    { class: "form", "aria-label": "入力" },
    el(
      "div",
      { class: "field" },
      el("label", { for: "name" }, "名前"),
      el(
        "div",
        { class: "name" },
        el("input", { id: "name", type: "text", placeholder: isWeapon ? "武器の名前" : "キャラの名前", value: item.name, oninput: changeName }),
        el("button", { type: "button", class: "text-button", onclick: () => pickName(item) }, "一覧から選ぶ"),
      ),
    ),
    material,
    tracks.map((name, index) => renderField(name, ...renderTrack(item, name, item.tracks[index], commit))),
    renderBonus(item, change("bonus")),
    renderStock(item, { commit, showToast, changeWithUndo }),
  );
}

function renderField(name, ...content) {
  return el("div", { class: "field" }, el("span", {}, name), el("div", {}, content));
}

function renderTrack(item, name, track, commit) {
  const { stages } = KINDS[item.kind];
  const hint = item.kind === "weapon" && el("p", { class: "hint" });

  function renderGoals() {
    goal.replaceChildren(
      ...[...stages.keys()].slice(track.now).map((stage) => el("option", { value: stage }, stages[stage].name)),
    );
    goal.value = track.goal;
  }

  // ちょうど上限のLvでは、突破したかどうかで選ぶ範囲が変わる。
  function showHint() {
    if (!hint) return;
    const next = stages[track.now + 1];
    hint.textContent = next ? `Lv.${stages[track.now].top}を突破したら、${next.name}を選びます。` : "Lv.80を突破した状態です。";
  }

  function changeNow() {
    track.now = Number(now.value);
    track.goal = Math.max(track.now, track.goal);
    renderGoals();
    showHint();
    commit();
  }

  function changeGoal() {
    track.goal = Number(goal.value);
    commit();
  }

  const now = el(
    "select",
    { "aria-label": `${name}のいまのLv`, onchange: changeNow },
    stages.map((stage, index) => el("option", { value: index }, stage.name)),
  );
  const goal = el("select", { "aria-label": `${name}の目標のLv`, onchange: changeGoal });
  now.value = track.now;
  renderGoals();
  showHint();
  return [el("div", { class: "track" }, el("label", {}, "いま", now), el("label", {}, "目標", goal)), hint];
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

function numberInput(label, value, change) {
  const read = () => Math.min(Math.max(Math.trunc(Number(input.value)), 0), MAX_COUNT);
  const input = el("input", {
    type: "number",
    inputmode: "numeric",
    min: 0,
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

function renderCounter(label, change) {
  const input = numberInput(label, 0, change);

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

  function addGot() {
    if (got.every((count) => count === 0)) {
      showToast("手に入れた数を入れてから押してください。");
      return;
    }
    changeWithUndo("所持数を更新しました。", () => {
      item.have = item.have.map((count, color) => Math.min(count + got[color], MAX_COUNT));
    });
    document.querySelector(".update").focus();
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
            numberInput(`${COLORS[color]}の所持数`, count, (value) => {
              item.have[color] = value;
              commit();
            }),
          ),
          el(
            "td",
            {},
            renderCounter(`${COLORS[color]}の獲得数`, (value) => {
              got[color] = value;
            }),
          ),
        ),
      ),
    ),
    el(
      "tfoot",
      {},
      el(
        "tr",
        {},
        el("td", { colspan: 2, class: "hint" }, "今回の獲得を、所持に足します。"),
        el("td", {}, el("button", { type: "button", class: "update", onclick: addGot }, "更新する")),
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

function createResults(item) {
  const gauges = item.tracks.map((track, index) => createGauge(item, track, index));
  const goal = createGoal(item);
  const reach = el(
    "section",
    { class: `reach ${item.kind}` },
    el("h2", {}, "いまの素材で上げられるLv"),
    gauges.length > 1 && el("p", { class: "note" }, "天賦本を、その天賦だけに使った場合です。"),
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
function createGauge(item, track, index) {
  const { tracks, stages } = KINDS[item.kind];
  const isWeapon = item.kind === "weapon";
  const last = stages.length - 1;

  const headline = el("p", { class: "headline" });
  const note = el("p", { class: "note" });
  const bars = stages.map(({ name }) => {
    const chance = el("span", { class: "chance" });
    const mark = el("span", { class: "mark" });
    const bar = el("li", { class: "bar" }, chance, el("span", { class: "water" }), el("span", { class: "level" }, name), mark);
    return { bar, chance, mark };
  });

  function needUntil(stage) {
    return countNeed(item.kind, item.rarity, track.now, stage);
  }

  // 確実に進められる一番上の段階。
  function findSure() {
    let stage = track.now;
    while (stage < last && isCertain(item.have, needUntil(stage + 1))) stage++;
    return stage;
  }

  function describeNext(sure) {
    if (sure === last) return isWeapon && track.now === last ? ["突破はすべて済んでいます。"] : [];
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
    const { now, goal } = track;
    const sure = findSure();
    // 上げない天賦は表示しない。
    element.hidden = tracks.length > 1 && goal === now;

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
  }

  const element = el(
    "section",
    { class: "gauge" },
    el("div", { class: "answer" }, tracks.length > 1 && el("h3", {}, tracks[index]), headline, note),
    el("ol", { class: "bars", style: `--count: ${stages.length}`, "aria-label": "Lvごとの、上げられる確率" }, bars.map(({ bar }) => bar)),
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
    el("div", { class: "answer" }, headline, note),
    table,
  );
  return { element, update };
}

function signed(count) {
  return count > 0 ? `＋${count}` : count < 0 ? `−${-count}` : 0;
}
