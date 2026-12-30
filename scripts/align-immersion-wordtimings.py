# Optional offline editorial utility: pip install faster-whisper numpy; ffmpeg required.
# Only run on authorized local speech clips. No provider requests at runtime.
import os,json,re,difflib,unicodedata,subprocess
import numpy as np
from pathlib import Path
from faster_whisper import WhisperModel
root=Path(__file__).resolve().parents[1]
path=root/'src/content/immersionMore.json'
clips=json.loads(path.read_text())
pattern=re.compile(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*")
normalize=lambda s:unicodedata.normalize('NFKC',s).lower().replace('’',"'")
model=WhisperModel('tiny.en',device='cpu',compute_type='int8',cpu_threads=2,download_root=os.environ.get('IMMERSION_MODEL_CACHE'))
changed=0
for clip in clips:
 source=clip['source']
 if clip.get('unavailable') or clip['language']!='en' or source['kind']!='video' or 'sourceOffsetMs' not in source or any(c.get('timedRuns') for c in clip['cues']):continue
 offset=source['sourceOffsetMs']
 refs=[]
 for c in clip['cues']:
  for match in pattern.finditer(c['text']):
   refs.append((normalize(match.group()),c,match.start(),match.end()))
 if not refs:continue
 try:
  raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(root/'public'/source['url'].lstrip('/')),'-f','f32le','-ac','1','-ar','16000','-']);wave=np.frombuffer(raw,dtype=np.float32)
  segments,_=model.transcribe(wave,language='en',word_timestamps=True,beam_size=1,condition_on_previous_text=False)
  words=[]
  for seg in segments:
   for w in seg.words or []:
    matches=list(pattern.finditer(w.word))
    if len(matches)==1:
     words.append((normalize(matches[0].group()),offset+round(w.start*1000),offset+round(w.end*1000),w.probability))
  matcher=difflib.SequenceMatcher(a=[x[0] for x in refs],b=[x[0] for x in words],autojunk=False)
  matches={}
  for block in matcher.get_matching_blocks():
   for i in range(block.size):matches[block.a+i]=words[block.b+i]
  coverage=len(matches)/len(refs)
  if coverage<.8:
   print(clip['id'],'skip coverage',round(coverage,2),flush=True);continue
  bycue={}
  for idx,(_,cue,startchar,endchar) in enumerate(refs):
   if idx not in matches:continue
   _,start,end,prob=matches[idx]
   if prob<.5 or end<=start:continue
   # Only keep speech-derived word times inside the corresponding published cue.
   # Never interpolate a timing for an unmatched word.
   if start<cue['startMs']-450 or end>cue['endMs']+450:continue
   start=max(start,cue['startMs'])
   end=min(end,cue['endMs'])
   if end-start<35:continue
   bycue.setdefault(cue['id'],[]).append({'startMs':start,'endMs':end,'startChar':startchar,'endChar':endchar})
  nr=0
  for c in clip['cues']:
   arr=bycue.get(c['id'],[]);total=len(pattern.findall(c['text']))
   if total and len(arr)/total>=.8:
    # Preserve monotonic, non-overlapping measured times.
    if all(x['endMs']<=y['startMs']+20 for x,y in zip(arr,arr[1:])):
     for x,y in zip(arr,arr[1:]):x['endMs']=min(x['endMs'],y['startMs'])
     c['timedRuns']=[r for r in arr if r['endMs']>r['startMs']]
     nr+=len(c['timedRuns'])
  if nr:
   clip['credit']+='; estimated word timings aligned locally to original caption text'
   changed+=1
  print(clip['id'],'coverage',round(coverage,2),'highlighted words',nr,'/',len(refs),flush=True)
 except Exception as e:print(clip['id'],'ERROR',str(e),flush=True)
path.write_text(json.dumps(clips,ensure_ascii=False,indent=2)+'\n')
print('updated clips',changed)
