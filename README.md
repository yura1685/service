# service

いろいろなWebコンテンツを作り、hubページに集約するリポジトリです。

公開URL: https://yura1685.github.io/service/

## 構成

```
site/                    公開されるファイル一式
├── index.html           hubページ
├── contents.json        hubに表示するコンテンツの一覧
├── assets/              hubのスタイルとスクリプト
└── <名前>/              このリポジトリで作るコンテンツ（1つにつき1フォルダ）
.github/workflows/       GitHub Pagesへの自動デプロイ
```

## コンテンツの置き場所

- 手軽に作るものは、このリポジトリの `site/<名前>/` に置きます。`https://yura1685.github.io/service/<名前>/` で公開されます。
- しっかり作るものは別のリポジトリで公開し、hubからそのURLにリンクします。

## コンテンツの追加

このリポジトリで作る場合は、`site/<名前>/index.html` を作り、`site/contents.json` に1件追加します。`assets` はhubが使っているため、名前には使えません。

```json
{
  "title": "表示名",
  "description": "短い説明",
  "path": "<名前>/",
  "tags": ["タグ"]
}
```

別のリポジトリで公開しているサイトは、`site/contents.json` への追加だけで載ります。`path` には `https://` から始まるURLを書きます。

`tags` は省略できます。一覧は `contents.json` の順に並びます。

このリポジトリの公開URLは `/service/` 以下になるため、サイト内のリンクは `/` から始めず相対パスで書きます。たとえば、コンテンツからhubに戻るリンクは `../` です。

## ローカルでの確認

```
python3 -m http.server --directory site
```

http://localhost:8000/ を開きます。`index.html` を直接開くと一覧は読み込まれません。

## 公開

`main` に反映されると、GitHub Actionsが `site/` をGitHub Pagesに公開します。
初回だけ、リポジトリの Settings → Pages で Source を「GitHub Actions」にする必要があります。
