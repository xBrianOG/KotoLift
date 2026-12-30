import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import JSZip from 'jszip';
import {englishLearningPath} from '../src/content/englishLearningPath';
import {englishPacks} from '../src/content/englishPhrases';
import {pronunciationSource} from '../src/services/pronunciationBank';
import index from '../src/content/pronunciationBankIndex.json';
describe('free prerecorded pronunciation catalogue',()=>{
  it('covers every guided and daily English and Japanese phrase without a paid request',()=>{
    for(const phrase of [...englishLearningPath.flatMap(p=>p.phrases),...englishPacks.flatMap(p=>p.phrases)]){
      expect(pronunciationSource(phrase.en,'en')?.url).toMatch(/^\/assets\/(?:pronunciation-v3|course-pronunciation-v3-extra)\/en\/[a-f0-9]{20}\.mp3$/);
      // New Japanese-native English lessons only play the English side, not their written Japanese translations.
      if(!phrase.id.startsWith('path-extra-'))expect(pronunciationSource(phrase.ja,'ja')?.url).toMatch(/^\/assets\/pronunciation-v3\/ja\/[a-f0-9]{20}\.mp3$/);
      if(phrase.id.startsWith('path-extra-'))expect(pronunciationSource(phrase.en,'en')?.url).toMatch(/^\/assets\/course-pronunciation-v3-extra\/en\/[a-f0-9]{20}\.mp3$/);
    }
    expect(pronunciationSource('Unpublished private text not in any catalogue','en')).toBeUndefined();
    expect(pronunciationSource('もったいない','ja')?.url).toBe('/assets/pronunciation-mottainai-v3.mp3');
    expect(pronunciationSource('勿体ない。','ja')?.url).toBe('/assets/pronunciation-mottainai-v3.mp3');
  });
  it('has a valid MP3 entry for every indexed phrase in the published archives',async()=>{
    for(const [lang,entries] of Object.entries(index)){
      const zip=await JSZip.loadAsync(readFileSync(`public/assets/pronunciation-${lang}-v3.zip`),{checkCRC32:true});
      expect(Object.keys(zip.files).sort()).toEqual(Object.values(entries).sort());
      for(const path of Object.values(entries)){
        const bytes=await zip.file(path)!.async('uint8array');
        expect(bytes.length).toBeGreaterThan(2000);
        // FFmpeg writes the ID3 tag before the MP3 frames.
        expect(Array.from(bytes.slice(0,3))).toEqual([73,68,51]);
      }
    }
  });
});
