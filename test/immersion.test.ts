import {describe,it,expect} from 'vitest';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {alignedTranslation,cardMeaningCandidates,dictionaryShard,findCueAt,formatTime,furiganaParts,isTimedWordActive,normalizeWord,parseSubtitles,splitSubtitle,youtubeId,youtubeTimestampLink} from '../src/services/immersion';
import {immersionClips,legacyImmersionClips,orderImmersionCatalogue,immersionTopicGroup} from '../src/content/immersionClips';
import {readImmersionReplay,readImmersionYouTube} from '../src/services/immersionReplay';

describe('timed caption import and synchronized study',()=>{
 it('parses BOM, CRLF, identifiers, SRT/VTT timing and formatting',()=>{
  const cues=parseSubtitles('\uFEFFWEBVTT\r\n\r\nNOTE test\r\nignore\r\n\r\nsecond\r\n00:03.000 --> 00:04.500 align:start\r\n<v Speaker>猫 &amp; 犬</v>\r\n\r\n1\r\n00:00:01,000 --> 00:00:03,100\r\n<b>Nice\r\nto meet you.</b>');
  expect(cues.map(c=>[c.startMs,c.endMs,c.text])).toEqual([[1000,3100,'Nice to meet you.'],[3000,4500,'猫 & 犬']]);
  expect(findCueAt(cues,0)).toBeUndefined();expect(findCueAt(cues,3000)?.text).toBe('猫 & 犬');expect(findCueAt(cues,4500)).toBeUndefined();
 });
 it('preserves actual WebVTT inline word times without inventing timing for plain SRT',()=>{
  const cue=parseSubtitles('WEBVTT\n\n00:00.000 --> 00:03.000\nHello <00:01.000>world <00:02.000>again.')[0];
  expect(cue.text).toBe('Hello world again.');
  expect(isTimedWordActive(cue,500,0,'Hello')).toBe(true);
  expect(isTimedWordActive(cue,1500,6,'world')).toBe(true);
  expect(isTimedWordActive(cue,1500,0,'Hello')).toBe(false);
  expect(isTimedWordActive(cue,2500,12,'again')).toBe(true);
  const plain=parseSubtitles('1\n00:00:00,000 --> 00:00:02,000\nHello world')[0];
  expect(plain.timedRuns).toBeUndefined();expect(isTimedWordActive(plain,1000,0,'Hello')).toBe(false);
  const invalid=parseSubtitles('WEBVTT\n\n00:00.000 --> 00:03.000\nHello <00:04.000>world')[0];
  expect(invalid.timedRuns).toBeUndefined();
 });
 it('handles overlap, empty gaps and unsupported captions without fabricating a transcript',()=>{
  const cues=parseSubtitles('1\n00:00:00,000 --> 00:00:04,000\nlong\n\n2\n00:00:01,000 --> 00:00:02,000\nshort');
  expect(findCueAt(cues,1500)?.text).toBe('short');expect(findCueAt(cues,2600)?.text).toBe('long');expect(findCueAt(cues,4200)).toBeUndefined();
  expect(()=>parseSubtitles('not subtitles')).toThrow();expect(()=>parseSubtitles('1\n00:00:08,000 --> 00:00:02,000\nwrong')).toThrow();expect(()=>parseSubtitles('a'.repeat(2_000_001))).toThrow();
 });
 it('aligns translation by time rather than identical row number',()=>{
  expect(alignedTranslation({id:'c',startMs:1500,endMs:3500,text:'日'},[{id:'1',startMs:0,endMs:2000,text:'one'},{id:'2',startMs:2000,endMs:3400,text:'two'},{id:'3',startMs:3500,endMs:3600,text:'three'}])).toBe('one two');
 });
 it('segments Japanese rather than whitespace-only and preserves the exact sentence',()=>{
  const text='私は日本語を勉強しています。';const tokens=splitSubtitle(text,'ja');expect(tokens.map(x=>x.text).join('')).toBe(text);expect(tokens.filter(x=>x.word).length).toBeGreaterThan(2);expect(splitSubtitle("I'm learning English!",'en').filter(x=>x.word).map(x=>x.text)).toContain('English');
 });
 it('renders kana readings over kanji only without adding romaji or duplicating okurigana',()=>{
  expect(furiganaParts('はじめまして','はじめまして')).toEqual([{text:'はじめまして'}]);
  expect(furiganaParts('払える','はらえる')).toEqual([{text:'払',reading:'はら'},{text:'える'}]);
  expect(furiganaParts('取り扱い','とりあつかい')).toEqual([{text:'取',reading:'と'},{text:'り'},{text:'扱',reading:'あつか'},{text:'い'}]);
  expect(furiganaParts('日本','nihon')).toEqual([{text:'日本'}]);
 });
 it('allows only canonical YouTube IDs and creates safe timestamp links',()=>{
  const id='192WARvBmLg';for(const link of [`https://www.youtube.com/watch?v=${id}`,`https://youtu.be/${id}`,`https://www.youtube.com/shorts/${id}`])expect(youtubeId(link)).toBe(id);
  for(const link of ['https://youtube.com.evil.example/watch?v='+id,'https://evil.example/?v='+id,'http://youtube.com/watch?v='+id,'https://youtube.com@evil.example/watch?v='+id,'https://user:pass@youtube.com/watch?v='+id])expect(youtubeId(link)).toBeNull();
  expect(youtubeTimestampLink(id,1299)).toBe(`https://www.youtube.com/watch?v=${id}&t=1s`);expect(formatTime(3720000)).toBe('1:02:00');
 });
 it('dictionary shard hashes match the shipped licensed data and preserve readings',()=>{
  for(const [lang,word] of [['en','apple'],['ja','日本語'],['ja','もったいない']]){const k=normalizeWord(word);const shard=JSON.parse(readFileSync(`public/assets/immersion/dictionary/${lang}-${dictionaryShard(k)}.json`,'utf8'));expect(shard[k]?.length).toBeGreaterThan(0);if(lang==='ja')expect(shard[k][0][1]).toBeTruthy();}
  expect(cardMeaningCandidates('《名》【ǽpl】りんご / リンゴの木','en')).toEqual(['りんご','リンゴの木']);
 });
 it('ships bilingual, bounded, attributed clip ranges, including local playable practice',()=>{
  expect(new Set(immersionClips.map(c=>c.id)).size).toBe(immersionClips.length);expect(immersionClips.filter(c=>c.language==='en'&&c.accent==='American English').length).toBeGreaterThanOrEqual(26);expect(immersionClips.filter(c=>c.language==='ja').length).toBeGreaterThanOrEqual(4);expect(immersionClips.filter(c=>c.language==='en').length).toBeGreaterThanOrEqual(4);
  for(const c of immersionClips){if(c.reviewOnly){expect(c.source.kind).toBe('youtube');expect(c.cues).toEqual([]);expect(c.translations).toEqual([]);expect(c.sourcePage).toBeTruthy();expect(c.credit).toContain('creator-declared no BGM');continue;}expect(c.cues.length).toBeGreaterThan(0);for(const row of c.cues){expect(row.startMs).toBeGreaterThanOrEqual(c.startMs);expect(row.endMs).toBeLessThanOrEqual(c.endMs!);expect(alignedTranslation(row,c.translations)).not.toBe('');for(const timing of row.timedRuns??[]){expect(timing.startMs).toBeGreaterThanOrEqual(row.startMs);expect(timing.endMs).toBeLessThanOrEqual(row.endMs);expect(timing.endMs).toBeGreaterThan(timing.startMs);expect(timing.startChar).toBeGreaterThanOrEqual(0);expect(timing.endChar).toBeLessThanOrEqual(row.text.length);expect(timing.endChar).toBeGreaterThan(timing.startChar);}}if(c.source.kind==='video'&&!c.source.external){expect(existsSync('public'+c.source.url)).toBe(true);if(c.source.sourceOffsetMs!==undefined){expect(c.source.sourceOffsetMs).toBe(c.startMs);expect(statSync('public'+c.source.url).size).toBeLessThanOrEqual(8*1024*1024);expect(c.poster&&existsSync('public'+c.poster)).toBeTruthy();if(c.language==='en'&&!c.unavailable)expect(c.cues.some(row=>row.timedRuns?.length)).toBe(true);expect(c.sourcePage&&c.license&&c.captionSource).toBeTruthy();}}else expect(c.sourcePage&&c.license&&c.captionSource).toBeTruthy();}
 });
 it('rotates distinct recordings within each recommended level without losing clips',()=>{
  expect(immersionTopicGroup('Work & meetings')).toBe('Work & school');expect(immersionTopicGroup('Friends & people')).toBe('People & conversation');
  const base=legacyImmersionClips.find(c=>c.id==='en-john-intro')!;
  const local=(id:string,sourcePage:string)=>({...base,id,sourcePage});
  const input=[local('a1','a'),local('a2','a'),local('b1','b'),local('b2','b'),{...local('hidden','c'),archived:true}];
  expect(orderImmersionCatalogue(input,'en').map(c=>c.id)).toEqual(['a1','b1','a2','b2']);
  expect(orderImmersionCatalogue(immersionClips,'en').length).toBe(immersionClips.filter(c=>c.language==='en'&&!c.archived).length);
 });
 it('publishes ten distinct external review-only videos in both language directions without fabricated captions',()=>{
  const review=immersionClips.filter(c=>c.reviewOnly&&!c.archived);expect(review).toHaveLength(10);expect(review.filter(c=>c.language==='en')).toHaveLength(5);expect(review.filter(c=>c.language==='ja')).toHaveLength(5);expect(new Set(review.map(c=>c.source.kind==='youtube'?c.source.id:c.id)).size).toBe(10);expect(immersionClips.filter(c=>!c.archived&&!c.unavailable).every(c=>c.reviewOnly)).toBe(true);
 });
 it('archives the original dialect clips without breaking saved context replay',()=>{
  expect(legacyImmersionClips.every(clip=>immersionClips.find(c=>c.id===clip.id)?.archived)).toBe(true);
  expect(orderImmersionCatalogue(immersionClips,'en').every(c=>!legacyImmersionClips.some(old=>old.id===c.id))).toBe(true);
  expect(readImmersionReplay('Immersion clip: en-sandra-intro @ 7500')).not.toBeNull();for(const clip of immersionClips.filter(c=>c.unavailable))expect(readImmersionReplay('Immersion clip: '+clip.id+' @ '+clip.startMs)).toBeNull();
 });
 it('replays only known clip IDs and bounded timestamps parsed from structured notes',()=>{
  expect(readImmersionReplay('Immersion clip: en-sandra-intro @ 7500\nContext: hello')).toEqual({clipId:'en-sandra-intro',startMs:7500});expect(readImmersionReplay('Immersion clip: en-sandra-intro @ 999999')).toBeNull();expect(readImmersionReplay('Immersion clip: attacker @ 0')).toBeNull();
  expect(readImmersionYouTube('Video source: https://www.youtube.com/watch?v=192WARvBmLg&t=7s')).toContain('t=7s');expect(readImmersionYouTube('Video source: javascript:alert(1)')).toBeNull();
 });
});
