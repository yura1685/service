# yuranoto

いろいろなWebコンテンツを作り、hubページ「由良の門」に集約するリポジトリです。

公開URL: https://yura1685.github.io/yuranoto/

## 構成

```
site/                    公開されるファイル一式
├── index.html           hubページ
├── 404.html             ページが見つからないときの表示
├── contents.json        hubに表示するコンテンツの一覧
├── news.json            hubに表示する更新情報
├── assets/              hubのスタイル、スクリプト、画像
│   ├── covers/          一覧に表示する画像
│   └── dom.js           要素を組み立てる関数。各コンテンツで共用
└── <名前>/              このリポジトリで作るコンテンツ（1つにつき1フォルダ）
tools/                   データを作るスクリプト。公開されない
.github/workflows/       GitHub Pagesへの自動デプロイ
```

## コンテンツの置き場所

- 手軽に作るものは、このリポジトリの `site/<名前>/` に置きます。`https://yura1685.github.io/yuranoto/<名前>/` で公開されます。
- しっかり作るものは別のリポジトリで公開し、hubからそのURLにリンクします。

## コンテンツの追加

このリポジトリで作る場合は、`site/<名前>/index.html` を作り、`site/contents.json` に1件追加します。`assets` はhubが使っているため、名前には使えません。

```json
{
  "title": "表示名",
  "description": "短い説明",
  "path": "<名前>/",
  "tags": ["種類"],
  "image": "assets/covers/<名前>.svg"
}
```

別のリポジトリで公開しているサイトは、`site/contents.json` への追加だけで載ります。`path` には `https://` から始まるURLを書きます。

一覧は `contents.json` の順に並びます。

- `tags` は省略できます。書いた種類は、hubの絞り込みボタンに自動で加わります。
- `image` は省略できます。省略すると、題名の1文字目を大きく表示します。画像を使う場合は、横と縦の比を8:5にします。

このリポジトリの公開URLは `/yuranoto/` 以下になるため、サイト内のリンクは `/` から始めず相対パスで書きます。たとえば、コンテンツからhubに戻るリンクは `../` です。

## 原神の一覧の更新

「秘境めぐり」で選ぶ武器とキャラの一覧は、npmの [genshin-db](https://www.npmjs.com/package/genshin-db) から作っています。原神のバージョンが上がり、genshin-dbが対応したら、次のコマンドで `site/genshin/catalog-data.js` を作り直します。

```
python tools/genshin_catalog.py
```

`site/genshin/index.html` の「計算のしかた」に書いたバージョンも合わせて直します。

## 更新情報の追加

`site/news.json` の先頭に1件追加します。`path` を書くと文章がリンクになります。省略もできます。

```json
{
  "date": "2026-12-24",
  "text": "「<名前>」を公開しました。",
  "path": "<名前>/"
}
```

hubには新しい5件を表示し、6件目からは「以前の更新も見る」で開きます。

## サイト名の変更

サイト名は `site/index.html`、`site/404.html`、`site/shiori/app.js`、`site/genshin/index.html`、このREADMEに書いてあります。共有時に表示される画像 `site/assets/ogp.png` にも入っています。

## ローカルでの確認

```
python3 -m http.server --directory site
```

http://localhost:8000/ を開きます。`index.html` を直接開くと一覧と更新情報は読み込まれません。

## 公開

`main` に反映されると、GitHub Actionsが `site/` をGitHub Pagesに公開します。
初回だけ、リポジトリの Settings → Pages で Source を「GitHub Actions」にする必要があります。
