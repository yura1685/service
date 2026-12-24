// 合成と秘境の計算。素材の数は、色ごとの配列 [緑, 青, 紫, 金] で受け取る。

// 合成1回で減る数 used と増える数 made。同じ色3個で、1つ上の色が1個できる。
// 運のよい結果を後ろに置く。
const CRAFT_RESULTS = {
  none: [{ rate: 1, used: 3, made: 1 }],
  double: [{ rate: 0.9, used: 3, made: 1 }, { rate: 0.1, used: 3, made: 2 }],
  refund: [{ rate: 0.75, used: 3, made: 1 }, { rate: 0.25, used: 2, made: 1 }],
};
const PLAIN_CRAFT = CRAFT_RESULTS.none[0];

const TRIALS = 2000;

// どの合成も同じ結果になるとしたとき、need がそろうか。
function reaches(have, need, { used, made }) {
  let crafted = 0;
  return need.every((count, color) => {
    const spare = have[color] + crafted - count;
    crafted = Math.floor(spare / used) * made;
    return spare >= 0;
  });
}

// 合成のボーナスが一度も出なくても、need がそろうか。
export function isCertain(have, need) {
  return reaches(have, need, PLAIN_CRAFT);
}

// ボーナスが一度も出ない場合の合成。
//   made[色]   合成で作る数
//   change[色] 合成で増える数（負の数は、上の色を作るために減る数）
//   short[色]  合成しても足りない数
export function planCrafts(have, need) {
  const last = need.length - 1;
  const wanted = need.map(() => 0);
  for (let color = last; color > 0; color--) {
    wanted[color] = Math.max(0, need[color] + 3 * (wanted[color + 1] ?? 0) - have[color]);
  }
  const made = need.map(() => 0);
  for (let color = 1; color <= last; color++) {
    const spare = have[color - 1] + made[color - 1] - need[color - 1];
    made[color] = Math.min(wanted[color], Math.max(0, Math.floor(spare / 3)));
  }
  return {
    made,
    change: made.map((count, color) => count - 3 * (made[color + 1] ?? 0)),
    short: need.map((count, color) => Math.max(0, count - have[color] - made[color])),
  };
}

// 合成して need がそろう確率。合成を1回ずつ進め、そろう確率が最も高くなる順番を選ぶ。
export function reachChance(have, need, bonus) {
  const results = CRAFT_RESULTS[bonus];
  const known = new Map();

  function craft(stock, color) {
    return results.reduce((sum, { rate, used, made }) => {
      const next = [...stock];
      next[color] -= used;
      next[color + 1] += made;
      return sum + rate * chanceFrom(next);
    }, 0);
  }

  function chanceFrom(stock) {
    if (isCertain(stock, need)) return 1;
    if (!reaches(stock, need, results.at(-1))) return 0;
    const key = stock.join();
    if (known.has(key)) return known.get(key);

    const colors = [...need.keys()].slice(0, -1);
    // 3個以上余っている色は、合成しても損をしない。
    const safe = colors.find((color) => stock[color] - need[color] >= 3);
    // 2個だけ余っている色は、1個返ってきたときだけ必要な数が残る。
    const risky = colors.filter((color) => stock[color] - need[color] === 2 && stock[color] >= 3);
    const chance =
      safe === undefined ? Math.max(0, ...risky.map((color) => craft(stock, color))) : craft(stock, safe);
    known.set(key, chance);
    return chance;
  }

  return chanceFrom(have);
}

// 種を決めた乱数。同じ入力なら、いつも同じ周回数が出るようにする。
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
}

function pick(choices, random) {
  let point = random();
  return choices.find(({ rate }) => (point -= rate) < 0) ?? choices.at(-1);
}

// 必要な数を超えた分を上の色に合成し、すべてそろえば true を返す。
function craftSpare(stock, need, bonus, random) {
  for (let color = 0; color < need.length - 1; color++) {
    while (stock[color] - need[color] >= 3) {
      const { used, made } = pick(CRAFT_RESULTS[bonus], random);
      stock[color] -= used;
      stock[color + 1] += made;
    }
  }
  return need.every((count, color) => stock[color] >= count);
}

// 平均が average になるように、前後の整数のどちらかを選ぶ。
function drawCount(average, random) {
  return Math.floor(average + random());
}

function addDrop(stock, drop, random) {
  stock[0] += drawCount(drop.green, random);
  for (let count = drawCount(drop.others, random); count > 0; count--) {
    stock[pick(drop.rates, random).color] += 1;
  }
}

// need がそろうまでに秘境をまわる回数を、くり返し試して見積もる。
//   average 平均の回数。小数第1位まで
//   runs    average を整数にした回数
//   safe    9割の場合に足りる回数
export function estimateRuns(have, need, bonus, drop) {
  const results = [];
  for (let trial = 0; trial < TRIALS; trial++) {
    // 乱数を秘境と合成で分け、所持数を変えても秘境の結果が変わらないようにする。
    const dropRandom = createRandom(trial);
    const craftRandom = createRandom(-1 - trial);
    const stock = [...have];
    let runs = 0;
    while (!craftSpare(stock, need, bonus, craftRandom)) {
      addDrop(stock, drop, dropRandom);
      runs++;
    }
    results.push(runs);
  }
  results.sort((a, b) => a - b);
  const average = Math.round((results.reduce((sum, runs) => sum + runs, 0) / TRIALS) * 10) / 10;
  return { average, runs: Math.max(1, Math.round(average)), safe: results[Math.ceil(TRIALS * 0.9) - 1] };
}
