// 原神の数値。必要数と合成は Ver.7.3 のゲーム内データ、秘境の入手数はプレイヤーの集計による。
// 素材の数は、色ごとの配列 [緑, 青, 紫, 金] で表す。天賦の素材は紫まで。

export const COLORS = ["緑", "青", "紫", "金"];

export const KINDS = {
  weapon: {
    name: "武器",
    tracks: ["Lv"],
    // 突破するごとに上がる、Lvの上限。
    levels: [20, 40, 50, 60, 70, 80, 90],
    // 次の段階に上げるときに使う素材の [色の番号, 数]。レア度ごとに違う。
    steps: {
      5: [[0, 5], [1, 5], [1, 9], [2, 5], [2, 9], [3, 6]],
      4: [[0, 3], [1, 3], [1, 6], [2, 3], [2, 6], [3, 4]],
      3: [[0, 2], [1, 2], [1, 4], [2, 2], [2, 4], [3, 3]],
    },
    crafters: { double: "アルベド、神里綾華、アルハイゼン、リオセスリ", refund: "モナ" },
    // 難易度IVを1回まわったときの平均。緑のほかに others 個が手に入り、色は1個ずつ rates で決まる。
    drop: {
      green: 2.2,
      others: 3.1,
      rates: [{ color: 1, rate: 0.78 }, { color: 2, rate: 0.2 }, { color: 3, rate: 0.02 }],
    },
  },
  talent: {
    name: "天賦",
    tracks: ["通常攻撃", "元素スキル", "元素爆発"],
    levels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    steps: [[0, 3], [1, 2], [1, 4], [1, 6], [1, 9], [2, 4], [2, 6], [2, 12], [2, 16]],
    crafters: { double: "エウルア、レイラ", refund: "行秋" },
    drop: { green: 2.2, others: 2.2, rates: [{ color: 1, rate: 0.9 }, { color: 2, rate: 0.1 }] },
  },
};

export function colorCount(kind) {
  return KINDS[kind].drop.rates.length + 1;
}

// levels の番号で from から to まで上げるのに必要な、色ごとの数。
export function countNeed(kind, rarity, from, to) {
  const { steps } = KINDS[kind];
  const need = Array(colorCount(kind)).fill(0);
  for (const [color, count] of (rarity ? steps[rarity] : steps).slice(from, to)) {
    need[color] += count;
  }
  return need;
}

// 秘境を1回まわったときに手に入る、色ごとの平均。
export function averageDrop(kind) {
  const { green, others, rates } = KINDS[kind].drop;
  return [green, ...rates.map(({ rate }) => others * rate)];
}
