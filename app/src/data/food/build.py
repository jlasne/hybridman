#!/usr/bin/env python3
"""Builds public/data/foods.json, the offline food list of the food journal (Hybridman v1.8).

Sources, both public domain (US government works):
  - USDA FoodData Central, Survey Foods (FNDDS 2021-2023), JSON release of 2024-10-31:
    https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
    Per food: description, food code, kcal (nutrient 208), protein (203), carbs (205), fat (204) per 100 g, household
    portions (portionDescription, gramWeight).
  - CDC NHANES 2021-2023, day-1 individual foods file (DR1IFF_L.xpt):
    https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DR1IFF_L.xpt
    Only used to count how often each food code was reported: the file is sorted by that count, so search shows the
    foods people eat most first ("Banana" before "Banana, dried").
  - aliases.tsv (this folder): hand-written short names for the most reported foods and common gym foods.

Output: one JSON object, about 600 KB raw (about 110 KB gzipped). The app fetches it on the first search, never at launch,
so it stays out of the main JS bundle (src/engine/food.ts loadFoods).
  { "v": 1, "src": "...", "n": <count>, "f": [[code, name, words, kcal, protein, carbs, fat, [[portion, grams], ...]], ...] }
  name: the short name when aliases.tsv has one, else the USDA description without "NFS" parts.
  words: extra search words ("" when none), plus the full USDA description when a short name replaced it.
  Nutrients are per 100 g: kcal as an integer, grams with one decimal. Up to 3 household portions, the most useful first.

Run (Python 3.10+, pandas for the NHANES SAS file):
  python3 -I src/data/food/build.py <cache folder for the 2 downloads>
The downloads are cached in that folder (about 70 MB) and never committed.
"""
import csv
import json
import os
import re
import sys
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(APP, 'public', 'data', 'foods.json')
FNDDS_URL = 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip'
NHANES_URL = 'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DR1IFF_L.xpt'
SRC = 'USDA FoodData Central, Survey Foods (FNDDS 2021-2023, Oct 2024), public domain. Order: NHANES 2021-2023 day-1 reports.'

# Foods that have no place in an adult training journal: human milk, infant formula, baby food, "as ingredient" codes,
# and the 899 add-on codes ("Lettuce, for use on a sandwich") that have no portion of their own.
SKIP_CATEGORY = re.compile(r'^(Human milk|Formula|Baby food)', re.I)


def fetch(url: str, path: str) -> str:
    if not os.path.exists(path):
        print('download', url)
        urllib.request.urlretrieve(url, path)
    return path


def nutrient(food: dict, number: str) -> float:
    for n in food['foodNutrients']:
        if n['nutrient']['number'] == number:
            return float(n.get('amount') or 0)
    return 0.0


def clean_name(desc: str) -> str:
    parts = [p.strip() for p in desc.split(',')]
    keep = [p for p in parts if p and p != 'NFS' and not p.startswith('NS as to')]
    return ', '.join(keep) or desc


def portion_rank(desc: str) -> int:
    d = desc.lower()
    if re.search(r'linear inch|quantity not specified|guideline amount', d):
        return 3
    if re.search(r'school|dipping|calorie package|ice cube', d):
        return 2  # real but rarely what a member eats in one go
    if re.search(r'\b(cup|tbsp|tablespoon|tsp|teaspoon|fl oz|oz|slice|piece|pat|serving)\b', d):
        return 1
    return 0  # "1 banana", "1 egg", "1 medium breast": the food's own unit first


def portions(food: dict) -> list:
    out = []
    seen = set()
    ps = [p for p in food.get('foodPortions', []) if (p.get('gramWeight') or 0) > 0]
    # under 0.5 g reads "0 g" on a chip (review L13): dropped when the food has a bigger portion
    if any(float(p['gramWeight']) >= 0.5 for p in ps):
        ps = [p for p in ps if float(p['gramWeight']) >= 0.5]
    ps.sort(key=lambda p: (portion_rank(p.get('portionDescription', '')), p.get('sequenceNumber', 99)))
    for p in ps:
        desc = re.sub(r',? NFS$', '', re.sub(r'\s+', ' ', p.get('portionDescription', '')).strip())
        if not desc or portion_rank(desc) == 3 or desc.lower() in seen:
            continue
        seen.add(desc.lower())
        out.append([desc, round(float(p['gramWeight']), 1)])
        if len(out) == 3:
            break
    return out


def main() -> None:
    cache = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache'))
    os.makedirs(cache, exist_ok=True)
    zpath = fetch(FNDDS_URL, os.path.join(cache, 'fndds.zip'))
    xpath = fetch(NHANES_URL, os.path.join(cache, 'DR1IFF_L.xpt'))

    with zipfile.ZipFile(zpath) as z:
        name = [n for n in z.namelist() if n.endswith('.json')][0]
        foods = json.loads(z.read(name))['SurveyFoods']

    import pandas as pd  # only needed for the NHANES SAS transport file
    df = pd.read_sas(xpath, format='xport')
    counts = df['DR1IFDCD'].dropna().astype('int64').astype(str).value_counts().to_dict()

    aliases = {}
    with open(os.path.join(HERE, 'aliases.tsv'), encoding='utf-8') as fh:
        for row in csv.reader(fh, delimiter='\t'):
            if not row or row[0].startswith('#'):
                continue
            aliases.setdefault(row[0].strip(), (row[1].strip(), row[2].strip() if len(row) > 2 else ''))

    rows = []
    for f in foods:
        code = f['foodCode']
        cat = (f.get('wweiaFoodCategory') or {}).get('wweiaFoodCategoryDescription', '')
        if SKIP_CATEGORY.match(cat) or code.startswith(('9999', '899')) or 'as ingredient' in f['description']:
            continue
        kcal = nutrient(f, '208')
        prot, carb, fat = nutrient(f, '203'), nutrient(f, '205'), nutrient(f, '204')
        short, words = aliases.get(code, (None, ''))
        desc = clean_name(f['description'])
        name = short or desc
        extra = ' '.join(x for x in [words, f['description'] if short else ''] if x)
        rows.append((-counts.get(code, 0), 0 if short else 1, name.lower(),
                     [int(code), name, extra, int(round(kcal)), round(prot, 1), round(carb, 1), round(fat, 1), portions(f)]))

    missing = [c for c in aliases if c not in {str(r[3][0]) for r in rows}]
    if missing:
        raise SystemExit(f'aliases.tsv codes not in FNDDS: {missing}')
    rows.sort(key=lambda r: r[:3])
    out = {'v': 1, 'src': SRC, 'n': len(rows), 'aliases': len(aliases), 'f': [r[3] for r in rows]}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'{OUT}: {len(rows)} foods, {len(aliases)} short names, {os.path.getsize(OUT)} bytes')


if __name__ == '__main__':
    main()
