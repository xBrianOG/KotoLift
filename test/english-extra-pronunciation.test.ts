import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import index from '../src/content/englishCoursePronunciationExtraIndex.json';
import {guidedExpansion} from '../src/content/englishGuidedExpansion';
import {everydayVocabularyDecks} from '../src/content/everydayVocabularyDecks';
import {pronunciationSource} from '../src/services/pronunciationBank';
describe('Supplemental natural English deck and guided pronunciation',()=>{
 it('covers exactly every newly playable authored word and phrase, without normalizing away punctuation',()=>{
  const expected=[...guidedExpansion.flatMap(l=>l.phrases.map(p=>p.en)),...everydayVocabularyDecks.flatMap(d=>d.items.map(w=>w.word))].map(x=>x.normalize('NFC').trim());
  expect(expected).toHaveLength(326);expect(new Set(expected).size).toBe(326);
  expect(Object.keys(index.en).sort()).toEqual([...expected].sort());
  for(const text of expected){const expectedFilename=createHash('sha256').update(text).digest('hex').slice(0,20)+'.mp3';expect(pronunciationSource(text,'en')?.url).toBe('/assets/course-pronunciation-v3-extra/en/'+expectedFilename);}
  expect(pronunciationSource('Unpublished private text not in any catalogue','en')).toBeUndefined();
 });
 it('requires all 326 real MP3 files in verified size-bounded deterministic archives',async()=>{
  const manifest=JSON.parse(readFileSync('public/assets/course-pronunciation-v3-extra-packs.json','utf8'));
  const clips=new Set<string>();expect(manifest.packs.length).toBe(8);
  for(const p of manifest.packs){const bytes=readFileSync('public/assets/'+p.file);expect(bytes.length).toBe(p.bytes);expect(bytes.length).toBeLessThanOrEqual(750*1024);expect(createHash('sha256').update(bytes).digest('hex')).toBe(p.sha256);
   const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});expect(Object.keys(zip.files).sort()).toEqual([...p.clips].sort());
   for(const name of p.clips){expect(clips.has(name)).toBe(false);clips.add(name);const b=await zip.file(name)!.async('nodebuffer');expect(b.subarray(0,3).toString()).toBe('ID3');expect(b.length).toBeGreaterThan(2000);}
  }
  expect([...clips].sort()).toEqual(Object.values(index.en).sort());
 });
});
