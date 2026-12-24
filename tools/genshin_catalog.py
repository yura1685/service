"""「秘境めぐり」で選ぶ武器とキャラの一覧 site/genshin/catalog-data.js を作り直す。

ゲーム内データをまとめた非公式のnpmパッケージ genshin-db の最新版を読む。
原神のバージョンが上がり、genshin-db が対応したら実行する。

    python tools/genshin_catalog.py
"""

import io
import json
import os
import tarfile
import urllib.request
from pathlib import Path

PACKAGE = "https://registry.npmjs.org/genshin-db/latest"
OUTPUT = Path(__file__).parent.parent / "site/genshin/catalog-data.js"

# 秘境がひらく曜日。順番は site/genshin/game.js の OPEN_DAYS に合わせる。
OPEN_DAYS = [["月曜", "木曜", "日曜"], ["火曜", "金曜", "日曜"], ["水曜", "土曜", "日曜"]]

with urllib.request.urlopen(PACKAGE) as response:
    package = json.load(response)
with urllib.request.urlopen(package["dist"]["tarball"]) as response:
    archive = io.BytesIO(response.read())
with tarfile.open(fileobj=archive) as files:
    source = json.load(files.extractfile("package/src/min/data.min.json"))

japanese = source["data"]["Japanese"]
versions = source["version"]
domain_materials = {
    material["name"]: material for material in japanese["materials"].values() if material.get("daysOfWeek")
}


def version_key(version):
    return [int(number) for number in version.split(".")] if version else []


def find_series(costs):
    """使う素材に共通する名前と、曜日の番号を返す。素材が1つの系列にしぼれなければ None を返す。"""
    names = {cost["name"] for step in costs.values() for cost in step} & domain_materials.keys()
    prefix = os.path.commonprefix(sorted(names)).removesuffix("の")
    if not prefix:
        return None
    [days] = {tuple(domain_materials[name]["daysOfWeek"]) for name in names}
    return prefix, OPEN_DAYS.index(list(days))


def list_entries(folder, costs_folder, group):
    """[名前, レア度, 種類, 素材] を、レア度の高い順、新しい順に並べる。"""
    entries = []
    for key, item in japanese[folder].items():
        series = find_series(japanese[costs_folder].get(key, {}).get("costs", {}))
        if item["rarity"] >= 3 and series:
            version = version_key(versions[folder].get(key))
            entries.append((item["rarity"], version, [item["name"], item["rarity"], item[group], series]))
    entries.sort(key=lambda entry: entry[:2], reverse=True)
    return [entry for _, _, entry in entries]


weapons = list_entries("weapons", "weapons", "weaponText")
characters = list_entries("characters", "talents", "elementText")
materials = sorted({series for *_, series in weapons + characters}, key=lambda series: (series[1], series[0]))
latest = max((version for folder in ["weapons", "characters"] for version in versions[folder].values()), key=version_key)


def write_list(comment, name, rows):
    lines = "".join(f"  {json.dumps(row, ensure_ascii=False)},\n" for row in rows)
    return f"\n// {comment}\nexport const {name} = [\n{lines}];\n"


def number_series(entries):
    return [[*entry, materials.index(series)] for *entry, series in entries]


OUTPUT.write_text(
    "// tools/genshin_catalog.py で作った一覧。手では直さない。\n"
    f"// 出典: genshin-db {package['version']}（原神 Ver.{latest}）\n"
    + write_list("素材: [名前, 秘境がひらく曜日（game.js の OPEN_DAYS の番号）]", "MATERIALS", materials)
    + write_list("武器: [名前, レア度, 武器の種類, 素材の番号]", "WEAPONS", number_series(weapons))
    + write_list("キャラ: [名前, レア度, 元素, 素材の番号]", "CHARACTERS", number_series(characters))
)
print(f"Ver.{latest}: 武器{len(weapons)}本、キャラ{len(characters)}人")
