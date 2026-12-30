#!/usr/bin/env python3
"""Build static lazy-loaded dictionary shards from licensed source snapshots.
Usage: python scripts/build-immersion-dictionary.py EJDict/src jmdict-eng-common.json
No learner text leaves the client. The derived JMdict assets remain CC BY-SA 4.0.
"""
import collections,json,pathlib,sys,unicodedata,zipfile
base=pathlib.Path(__file__).resolve().parents[1]/'public/assets/immersion/dictionary'
base.mkdir(parents=True,exist_ok=True)
def norm(text):return unicodedata.normalize('NFKC',text).lower().replace('’',"'").strip()
def shard(key):
    n=2166136261
    # JS hashes UTF-16 code units, including supplementary-plane characters.
    raw=key.encode('utf-16-le')
    for i in range(0,len(raw),2): n=((n^(raw[i]+256*raw[i+1]))*16777619)&0xffffffff
    return n%64

def write(lang, data):
    buckets=[{} for _ in range(64)]
    for k,v in sorted(data.items()):buckets[shard(k)][k]=v
    for i,b in enumerate(buckets):(base/f'{lang}-{i}.json').write_text(json.dumps(b,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(lang,len(data),sum((base/f'{lang}-{i}.json').stat().st_size for i in range(64)))

en=collections.defaultdict(list)
for src in sorted(pathlib.Path(sys.argv[1]).glob('*.txt')):
    for line in src.read_text(encoding='utf-8-sig').splitlines():
        if '\t' not in line:continue
        words,gloss=line.split('\t',1)
        for word in words.split(', '):
            k=norm(word)
            if k and gloss and [word,'',gloss] not in en[k]:en[k].append([word,'',gloss])
write('en',en)
source=json.loads(pathlib.Path(sys.argv[2]).read_text());ja=collections.defaultdict(list)
for w in source['words']:
    kanji=[x['text'] for x in w['kanji']];kana=w['kana']; forms=kanji+[x['text'] for x in kana]
    for form in forms:
        readings=[x['text'] for x in kana if x['text']==form or '*' in x['appliesToKanji'] or form in x['appliesToKanji']]
        if not readings:continue
        for sense in w['sense']:
            if form in kanji and '*' not in sense['appliesToKanji'] and form not in sense['appliesToKanji']:continue
            applicable=[r for r in readings if '*' in sense['appliesToKana'] or r in sense['appliesToKana']]
            if not applicable:continue
            gloss='; '.join(x['text'] for x in sense['gloss'] if x['lang']=='eng')
            if not gloss:continue
            tags=', '.join(source['tags'].get(x,x) for x in sense['misc']+sense['field'])
            item=[form,' / '.join(applicable),gloss+(' ['+tags+']' if tags else '')]
            if item not in ja[norm(form)]:ja[norm(form)].append(item)
write('ja',ja)

# Compact reproducible transfer archives. The application loads the extracted JSON shards.
for lang in ('en','ja'):
    for batch in range(8):
        with zipfile.ZipFile(base/f'{lang}-pack-{batch}.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
            for i in range(batch*8,batch*8+8):
                name=f'{lang}-{i}.json'
                z.writestr(name,(base/name).read_bytes())
