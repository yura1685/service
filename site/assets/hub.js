// contents.json を読み込み、hubの一覧を組み立てる。
const list = document.getElementById("content-list");
const message = document.getElementById("list-message");
const template = document.getElementById("content-item");

function createItem(content) {
  const item = template.content.cloneNode(true);
  item.querySelector(".content-link").href = content.path;
  item.querySelector(".content-title").textContent = content.title;
  item.querySelector(".content-description").textContent = content.description;

  const tags = item.querySelector(".content-tags");
  for (const name of content.tags ?? []) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = name;
    tags.append(tag);
  }
  return item;
}

async function showContents() {
  message.textContent = "読み込んでいます…";
  try {
    const response = await fetch("contents.json");
    if (!response.ok) {
      throw new Error(`contents.json: HTTP ${response.status}`);
    }
    const contents = await response.json();
    list.replaceChildren(...contents.map(createItem));
    message.textContent = "まだコンテンツがありません。";
    message.hidden = contents.length > 0;
  } catch (error) {
    console.error(error);
    message.textContent = "一覧を読み込めませんでした。時間をおいて再読み込みしてください。";
  }
}

showContents();
