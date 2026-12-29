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
});
describe('public health endpoints',()=>{
 it('diagnostic route never calls a paid provider or returns request data',()=>{const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};diagnostic({headers:{authorization:'Bearer fixture'}},res);expect(res.status).toHaveBeenCalledWith(410);expect(res.json).toHaveBeenCalledWith({error:'Diagnostics unavailable'});});
 it('health reveals no environment or request headers',()=>{const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};health({headers:{authorization:'Bearer fixture'}},res);expect(res.status).toHaveBeenCalledWith(200);expect(res.json).toHaveBeenCalledWith({status:'ok'});});
});
