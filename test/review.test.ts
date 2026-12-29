import { describe,it,expect } from 'vitest';
import { newStudyState,scheduleRating,currentStreak } from '../src/services/studyScheduling';
const now=1_798_511_000_000;const base=newStudyState('card-1','ja','en',now);
describe('deterministic SM-2 schedule',()=>{
  it('again resets with a ten-minute delay',()=>{const result=scheduleRating(base,'again',now);expect(result.intervalDays).toBe(0);expect(result.nextReviewAt).toBe(now+600000);});
  it('good uses one day, then six days, then ease factor',()=>{const first=scheduleRating(base,'good',now);expect(first.intervalDays).toBe(1);const second=scheduleRating(first,'good',now+86400000);expect(second.intervalDays).toBe(6);expect(scheduleRating(second,'good',now+7*86400000).intervalDays).toBeGreaterThan(6);});
  it('easy gets a longer initial interval than good',()=>{expect(scheduleRating(base,'easy',now).intervalDays).toBe(3);});
  it('late offline events never rewind base time',()=>{const latest=scheduleRating(base,'good',now+1000);expect(scheduleRating(latest,'again',now).updatedAt).toBe(now+1000);});
  it('ease floor, deterministic across retries',()=>{let s=base;for(let i=0;i<20;i++)s=scheduleRating(s,'again',now+i);expect(s.easeFactor).toBe(1.3);expect(scheduleRating(s,'good',now)).toEqual(scheduleRating(s,'good',now));});
  it('daily streak is current or yesterday; duplicates do not inflate',()=>{expect(currentStreak(['2026-12-27','2026-12-28','2026-12-28'],'2026-12-29')).toBe(2);expect(currentStreak(['2026-12-27'],'2026-12-29')).toBe(0);});
});
