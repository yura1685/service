// しおりのデータの形、日付の計算、ブラウザへの保存、共有リンクとの変換。
//
// しおり: { title, start, end, days, items, memo }
//   days は日ごとの予定の配列。items は持ち物を1行に1つ書いた文字列。
// 予定: { time, title, memo, map, leg }
//   leg は次の予定までの交通手段 { kind, detail }。なければ null。

export const MAX_DAYS = 31;

// 公開URLが /service/ だった頃からの名前。変えると保存済みのデータが読めなくなる。
const STORAGE_PREFIX = "service/shiori/";
const CHECK_PREFIX = "service/shiori-check/";
const LINK_VERSION = 1;
const MAX_TEXT = 5000;
const MAX_ENTRIES = 200;
const MAX_LINK_BYTES = 2_000_000;

export function createEntry() {
  return { time: "", title: "", memo: "", map: "", leg: null };
}

export function createShiori() {
  const start = today();
  return { title: "", start, end: addDays(start, 1), days: [], items: "", memo: "" };
}

export function hasLeg(entry) {
  return Boolean(entry.leg && (entry.leg.kind || entry.leg.detail));
}

export function isEmptyEntry(entry) {
  return !(entry.time || entry.title || entry.memo || entry.map || hasLeg(entry));
}

// 日付

export function today() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
}

export function isDate(value) {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function addDays(date, count) {
  return new Date(Date.parse(date) + count * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(start, end) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);
}

export function formatDate(date) {
  const value = new Date(date);
  const weekday = "日月火水木金土"[value.getUTCDay()];
  return `${value.getUTCMonth() + 1}月${value.getUTCDate()}日 ${weekday}曜`;
}

export function formatTime(time) {
  return time.replace(/^0/, "");
}

function kanjiNumber(number) {
  const digits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const tens = Math.floor(number / 10);
  return `${tens > 1 ? digits[tens] : ""}${tens > 0 ? "十" : ""}${digits[number % 10]}`;
}

export function dayName(index) {
  return `${kanjiNumber(index + 1)}日目`;
}

export function stayName(count) {
  return count === 1 ? "日帰り" : `${kanjiNumber(count - 1)}泊${kanjiNumber(count)}日`;
}

// 日程が決まっていない間は、予定を書いた日までを数える。
export function dayCount(shiori) {
  if (isDate(shiori.start) && isDate(shiori.end)) {
    const count = daysBetween(shiori.start, shiori.end) + 1;
    return Math.min(Math.max(count, 1), MAX_DAYS);
  }
  return Math.max(shiori.days.findLastIndex((day) => day.length > 0) + 1, 1);
}

// 保存データや共有リンクの中身を、決まった形にそろえる。

function text(value) {
  return typeof value === "string" ? value.slice(0, MAX_TEXT) : "";
}

function array(value, limit) {
  return Array.isArray(value) ? value.slice(0, limit) : [];
}

function normalizeEntry(raw) {
  return {
    time: /^\d{2}:\d{2}$/.test(raw?.time) ? raw.time : "",
    title: text(raw?.title),
    memo: text(raw?.memo),
    map: text(raw?.map),
    leg: raw?.leg ? { kind: text(raw.leg.kind), detail: text(raw.leg.detail) } : null,
  };
}

function normalize(raw) {
  return {
    title: text(raw?.title),
    start: isDate(raw?.start) ? raw.start : "",
    end: isDate(raw?.end) ? raw.end : "",
    days: array(raw?.days, MAX_DAYS).map((day) => array(day, MAX_ENTRIES).map(normalizeEntry)),
    items: text(raw?.items),
    memo: text(raw?.memo),
  };
}

// ブラウザへの保存

export function createId() {
  return crypto.randomUUID().slice(0, 8);
}

export function isStorageKey(key) {
  return key?.startsWith(STORAGE_PREFIX) ?? false;
}

export function saveShiori(id, shiori, updated = Date.now()) {
  localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify({ updated, shiori }));
}

function readRecord(id) {
  try {
    const record = JSON.parse(localStorage.getItem(STORAGE_PREFIX + id));
    return record && { id, updated: Number(record.updated) || 0, shiori: normalize(record.shiori) };
  } catch (error) {
    console.error(error);
    return null;
  }
}

export function loadShiori(id) {
  return readRecord(id)?.shiori ?? null;
}

export function removeShiori(id) {
  localStorage.removeItem(STORAGE_PREFIX + id);
}

export function listShiori() {
  let keys = [];
  try {
    keys = Object.keys(localStorage).filter(isStorageKey);
  } catch (error) {
    console.error(error);
  }
  return keys
    .map((key) => readRecord(key.slice(STORAGE_PREFIX.length)))
    .filter(Boolean)
    .sort((a, b) => b.updated - a.updated);
}

// 持ち物のチェック。リンクを送り直しても残るよう、タイトルと初日で見分ける。

function checkKey(shiori) {
  return `${CHECK_PREFIX}${shiori.start}/${shiori.title}`;
}

export function loadChecked(shiori) {
  try {
    return new Set(array(JSON.parse(localStorage.getItem(checkKey(shiori))), MAX_ENTRIES));
  } catch (error) {
    console.error(error);
    return new Set();
  }
}

export function saveChecked(shiori, checked) {
  try {
    localStorage.setItem(checkKey(shiori), JSON.stringify([...checked]));
  } catch (error) {
    console.error(error);
  }
}

// 共有リンク。しおりの内容を圧縮し、URLの # より後ろに入れる。
// # より後ろはサーバーに送られない。

async function transform(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return new Uint8Array(await new Blob(chunks).arrayBuffer());
    }
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("共有リンクの内容が大きすぎます");
    }
    chunks.push(value);
  }
}

export async function encodeShiori(shiori) {
  const days = Array.from({ length: dayCount(shiori) }, (_, index) =>
    (shiori.days[index] ?? [])
      .filter((entry) => !isEmptyEntry(entry))
      .map((entry) => [
        entry.time,
        entry.title,
        entry.memo,
        entry.map,
        ...(hasLeg(entry) ? [entry.leg.kind, entry.leg.detail] : []),
      ]),
  );
  const packed = [LINK_VERSION, shiori.title, shiori.start, shiori.end, days, shiori.items, shiori.memo];
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  const compressed = await transform(bytes, new CompressionStream("deflate-raw"));
  const base64 = btoa(Array.from(compressed, (byte) => String.fromCharCode(byte)).join(""));
  // 末尾が記号だとリンクから外すアプリがあるため、必ず文字の e で終える。
  return `${base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}e`;
}

export async function decodeShiori(encoded) {
  if (!encoded.endsWith("e")) {
    throw new Error("共有リンクが途中で切れています");
  }
  const base64 = encoded.slice(0, -1).replaceAll("-", "+").replaceAll("_", "/");
  const compressed = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const bytes = await transform(compressed, new DecompressionStream("deflate-raw"), MAX_LINK_BYTES);
  const packed = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(packed) || packed[0] !== LINK_VERSION) {
    throw new Error("対応していない共有リンクです");
  }
  const [, title, start, end, days, items, memo] = packed;
  return normalize({
    title,
    start,
    end,
    days: array(days, MAX_DAYS).map((day) =>
      array(day, MAX_ENTRIES).map((entry) => {
        const [time, name, note, map, kind, detail] = array(entry, 6);
        return { time, title: name, memo: note, map, leg: kind || detail ? { kind, detail } : null };
      }),
    ),
    items,
    memo,
  });
}
