import { describe, expect, it } from 'vitest';
import { speechMatch } from '../src/services/speechMatch';
import diagnostic from '../api/test';
import health from '../api/health';
import { vi } from 'vitest';
describe('speech transcript comparison',()=>{
 it('normalizes punctuation and case',()=>expect(speechMatch("I'm fine!","I’m fine",'en')).toBe(100));
 it('penalizes repetition and ordering',()=>{expect(speechMatch('hello','hello hello hello','en')).toBe(33);expect(speechMatch('you are','are you','en')).toBeLessThan(100);});
 it('does not accept substring matches or empty results',()=>{expect(speechMatch('station','at','en')).toBe(0);expect(speechMatch('hello','','en')).toBe(0);});
 it('supports Japanese without spaces',()=>expect(speechMatch('明日会おう。','明日会おう','ja')).toBe(100));
 it('handles width and kana script differences without ignoring voiced or reordered kana',()=>{
   expect(speechMatch('こんにちは！','ｺﾝﾆﾁﾊ','ja-JP')).toBe(100);
   expect(speechMatch('がっこう','ガッコウ','ja')).toBe(100);
   expect(speechMatch('もったいない','勿体ない','ja')).toBe(100);
   expect(speechMatch('もったいない','勿体無い','ja')).toBe(100);
   expect(speechMatch('がっこう','かっこう','ja')).toBe(75);
   expect(speechMatch('がっこう','こうがっ','ja')).toBeLessThan(100);
 });
 it('penalizes partial, extra, and missing Japanese text',()=>{
   expect(speechMatch('よろしく','よろ','ja')).toBe(50);
   expect(speechMatch('はい','はいはい','ja')).toBe(50);
   expect(speechMatch('ありがとう','。','ja')).toBe(0);
 });
});
describe('public health endpoints',()=>{
 it('diagnostic route never calls a paid provider or returns request data',()=>{const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};diagnostic({headers:{authorization:'Bearer fixture'}},res);expect(res.status).toHaveBeenCalledWith(410);expect(res.json).toHaveBeenCalledWith({error:'Diagnostics unavailable'});});
 it('health reveals no environment or request headers',()=>{const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};health({headers:{authorization:'Bearer fixture'}},res);expect(res.status).toHaveBeenCalledWith(200);expect(res.json).toHaveBeenCalledWith({status:'ok'});});
});
