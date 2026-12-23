// contents.json と news.json を読み込み、一覧と更新情報を組み立てる。
const NEWS_LIMIT = 5;

const list = document.getElementById("content-list");
const listMessage = document.getElementById("list-message");
const template = document.getElementById("content-item");
const filters = document.getElementById("filters");
const search = document.getElementById("search");
const newsList = document.getElementById("news-list");
const newsMore = document.getElementById("news-more");
const newsMessage = document.getElementById("news-message");

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`);
  }
  return response.json();
}

// 全角と半角、大文字と小文字の違いを無視して比べる。
function normalize(text) {
  return text.normalize("NFKC").toLowerCase();
}

function createCover(content) {
  if (content.image) {
    const image = document.createElement("img");
    image.src = content.image;
    image.alt = "";
    image.width = 640;
    image.height = 400;
    return image;
  }
  // 画像がないときは、題名の1文字目を大きく見せる。
  const initial = document.createElement("span");
  initial.className = "initial";
  initial.setAttribute("aria-hidden", "true");
  initial.textContent = [...content.title][0];
  return initial;
}

function createItem(content) {
  const item = template.content.cloneNode(true);
  item.querySelector(".card").href = content.path;
  item.querySelector(".cover").append(createCover(content));
  item.querySelector(".card-title").textContent = content.title;
  item.querySelector(".card-description").textContent = content.description;
  item.querySelector(".card-tags").textContent = (content.tags ?? []).join("、");
  return item.firstElementChild;
}

function setUpContents(contents) {
  const entries = contents.map((content) => {
    const tags = content.tags ?? [];
    return {
      item: createItem(content),
      tags,
      text: normalize([content.title, content.description, ...tags].join(" ")),
    };
  });
  list.replaceChildren(...entries.map((entry) => entry.item));

  let selectedTag = null;

  function update() {
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { item, tags, text } of entries) {
      const matches =
        (selectedTag === null || tags.includes(selectedTag)) &&
        words.every((word) => text.includes(word));
      item.hidden = !matches;
      count += matches;
    }
    listMessage.textContent = count > 0 ? "" : "当てはまるものがありません。";
  }

  function createFilter(label, tag) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(tag === selectedTag));
    button.addEventListener("click", () => {
      selectedTag = tag;
      for (const other of filters.children) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      update();
    });
    return button;
  }

  const allTags = [...new Set(entries.flatMap((entry) => entry.tags))];
  filters.replaceChildren(
    createFilter("すべて", null),
    ...allTags.map((tag) => createFilter(tag, tag)),
  );
  search.addEventListener("input", update);
  update();
}

function createNewsItem({ date, text, path }) {
  const item = document.createElement("li");
  const time = document.createElement("time");
  time.dateTime = date;
  const [year, month, day] = date.split("-").map(Number);
  time.textContent = `${year}年${month}月${day}日`;

  const body = document.createElement(path ? "a" : "span");
  if (path) {
    body.href = path;
  }
  body.textContent = text;
  item.append(time, body);
  return item;
}

function setUpNews(news) {
  const items = news.map(createNewsItem);
  newsList.replaceChildren(...items.slice(0, NEWS_LIMIT));
  newsMore.hidden = items.length <= NEWS_LIMIT;
  newsMore.addEventListener("click", () => {
    newsList.replaceChildren(...items);
    newsMore.hidden = true;
  });
}

async function show(path, setUp, message) {
  message.textContent = "読み込んでいます…";
  try {
    const data = await loadJson(path);
    message.textContent = "";
    setUp(data);
  } catch (error) {
    console.error(error);
    message.textContent = "読み込めませんでした。時間をおいて再読み込みしてください。";
  }
}

show("contents.json", setUpContents, listMessage);
show("news.json", setUpNews, newsMessage);
