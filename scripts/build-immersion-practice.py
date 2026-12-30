#!/usr/bin/env python3
"""Generate original visual practice clips from approved public lesson narration.
No external audio/video or music. Run after pronunciation bank extraction.
Requires Pillow, ffmpeg, ffprobe and DejaVu/Noto fonts (Linux paths below).
"""
import json,pathlib,subprocess,tempfile,unicodedata,math
from PIL import Image,ImageDraw,ImageFont
ROOT=pathlib.Path(__file__).resolve().parents[1]
ASSETS=ROOT/'public/assets'; OUT=ASSETS/'immersion'; OUT.mkdir(exist_ok=True)
index=json.loads((ROOT/'src/content/pronunciationBankIndex.json').read_text())
clips=[
 ('ja-introductions','ja','Introductions','自己紹介','Beginner','Conversation', '#DCEDD9', 'hello', [('はじめまして','Nice to meet you.'),('どちらの出身ですか','Where are you from?'),('日本出身です','I am from Japan.')]),
 ('ja-shopping','ja','At a shop','お店で','Beginner','Shopping', '#F6E2CB', 'shop', [('これはいくらですか','How much is this?'),('カードで払えますか','Can I pay by card?'),('手伝っていただけますか','Could you help me, please?')]),
 ('ja-plans','ja','Making plans','予定を立てる','Intermediate','Everyday life', '#DCE8F7', 'calendar', [('金曜日は都合がいいですか','Would Friday work for you?'),('もう少し遅い時間に会えますか','Could we meet a little later?'),('明日は空いている','Are you free tomorrow?')]),
 ('en-travel','en','Getting around','道を聞く','Beginner','Travel', '#DCE8F7', 'station', [('Where is the station?','駅はどこですか？'),('Can I pay by card?','カードで払えますか？'),('Could you help me, please?','手伝っていただけますか？')]),
]
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
SMALL='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def normal(t):return unicodedata.normalize('NFKC',t).strip().lower().replace('’',"'").rstrip('。.!?！？').strip()
def run(*args):subprocess.run(args,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def duration(path):return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(path)]))
def frame(bg,title,icon,idx,total,out):
 im=Image.new('RGB',(640,360),bg);d=ImageDraw.Draw(im);fg='#234538';mut='#57776A'; white='#FFFFFF'
 d.rounded_rectangle((24,23,616,337),radius=29,fill='#F9FCF7',outline='#FFFFFF',width=3)
 d.text((48,44),'SUMITOMO  •  IMMERSION PRACTICE',font=ImageFont.truetype(SMALL,13),fill=mut)
 d.text((48,72),title,font=ImageFont.truetype(FONT,30),fill=fg)
 d.rounded_rectangle((139,133,501,292),radius=36,fill=bg)
 # Original simple visual scene, no transcript burned into the video.
 if icon=='hello':
  for x,c in [(230,'#83BBA0'),(405,'#E9B18F')]:
   d.ellipse((x-25,153,x+25,203),fill='#F3D0AD');d.rounded_rectangle((x-47,209,x+47,275),radius=28,fill=c)
  d.rounded_rectangle((270,148,355,184),radius=12,fill=white);d.polygon([(285,182),(279,196),(301,182)],fill=white)
 elif icon=='shop':
  d.rounded_rectangle((222,163,355,277),radius=13,fill='#E0B68A');d.arc((254,135,323,193),180,360,fill=fg,width=5);d.rounded_rectangle((365,191,468,257),radius=11,fill='#809CB6');d.rectangle((365,205,468,215),fill=white);d.rounded_rectangle((378,230,410,238),radius=2,fill=white)
 elif icon=='calendar':
  d.rounded_rectangle((220,147,420,282),radius=14,fill=white);d.rectangle((220,167,420,191),fill='#83BBA0');d.text((243,198),'FRI',font=ImageFont.truetype(FONT,30),fill=fg);d.text((333,205),'6:00',font=ImageFont.truetype(FONT,22),fill=mut)
 else:
  d.rounded_rectangle((217,145,414,270),radius=24,fill='#97B5D9');d.rounded_rectangle((236,163,395,210),radius=10,fill='#F0F7FE');d.ellipse((239,243,263,267),fill='#2B4A66');d.ellipse((370,243,394,267),fill='#2B4A66');d.line((214,282,415,282),fill=mut,width=5)
 for i in range(total):d.rounded_rectangle((276+i*29,305,295+i*29,310),radius=2,fill=fg if i==idx else '#D6DEDA')
 im.save(out)
meta=[]
for slug,lang,title,titleja,level,topic,bg,icon,lines in clips:
 cues=[];translations=[];time=0
 with tempfile.TemporaryDirectory() as d:
  d=pathlib.Path(d);segments=[]
  for i,(text,tr) in enumerate(lines):
   name=index[lang][normal(text)];audio=ASSETS/'pronunciation-v3'/lang/name
   if not audio.exists():
    import zipfile
    with zipfile.ZipFile(ASSETS/f'pronunciation-{lang}-v3.zip') as archive:
     member=next(x for x in archive.namelist() if x.endswith('/'+name) or x==name); audio=d/name;audio.write_bytes(archive.read(member))
   dur=duration(audio);length=math.ceil((dur+0.45)*24)/24
   img=d/f'{i}.png';frame(bg,title,icon,i,len(lines),img)
   if i==0:Image.open(img).convert('RGB').save(OUT/f'{slug}.jpg',quality=86)
   seg=d/f'{i}.mp4';run('ffmpeg','-y','-loglevel','error','-loop','1','-framerate','24','-i',str(img),'-i',str(audio),'-af','apad','-t',str(length),'-c:v','libx264','-preset','fast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','80k','-ar','24000','-ac','1',str(seg));segments.append(seg)
   actual=duration(seg);start=round(time*1000);end=round((time+min(dur,actual))*1000);cues.append(dict(id=f'cue-{i}',startMs=start,endMs=end,text=text));translations.append(dict(id=f'tr-{i}',startMs=start,endMs=end,text=tr));time+=actual
  manifest=d/'list';manifest.write_text('\n'.join(f"file '{p}'" for p in segments));run('ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',str(manifest),'-c','copy','-movflags','+faststart',str(OUT/f'{slug}.mp4'))
  meta.append(dict(id=slug,title=title,titleJa=titleja,level=level,language=lang,translationLanguage='ja' if lang=='en' else 'en',topic=topic,source=dict(kind='video',url=f'/assets/immersion/{slug}.mp4'),poster=f'/assets/immersion/{slug}.jpg',credit='Sumitomo practice · synthetic reference speech',startMs=0,endMs=round(duration(OUT/f'{slug}.mp4')*1000),cues=cues,translations=translations))
  print(slug,meta[-1]['endMs'],(OUT/f'{slug}.mp4').stat().st_size)
(ROOT/'src/content/immersionPractice.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
