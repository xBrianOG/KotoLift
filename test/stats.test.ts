import { beforeEach,describe,expect,it,vi } from 'vitest';
const mocks=vi.hoisted(()=>({load:vi.fn(),meta:vi.fn(),events:vi.fn(),owner:vi.fn()}));
vi.mock('../src/services/studyLibrary',()=>({loadStudyLibrary:mocks.load}));
vi.mock('../src/services/studySync',()=>({currentStudyOwner:mocks.owner,scheduleStudySync:vi.fn()}));
vi.mock('../src/db',()=>({db:{studyMeta:{get:mocks.meta},studyEvents:{where:()=>({equals:()=>({toArray:mocks.events})})}}}));
import { getStats } from '../src/services/stats';
import {studyDay} from '../src/services/studyScheduling';
describe('account-scoped stats',()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.owner.mockReturnValue('alice');mocks.meta.mockResolvedValue({ownerId:'alice',serverDays:[studyDay()],serverPoints:10});mocks.events.mockResolvedValue([]);});
 it('unavailable is not zero',async()=>{mocks.load.mockRejectedValueOnce(Error('unavailable'));const stats=await getStats();expect(stats.streak).toBe(1);expect(stats.totalCards).toBeNull();});
 it('real zero from successful library; pending events count immediately',async()=>{mocks.load.mockResolvedValueOnce({cards:[],offline:false});mocks.events.mockResolvedValue([{rating:'easy',studyDay:studyDay()}]);const stats=await getStats();expect(stats.totalCards).toBe(0);expect(stats.stars).toBe(6);expect(stats.syncPending).toBe(1);});
 it('signed-out learner sees no other account stats',async()=>{mocks.owner.mockReturnValue(null);const s=await getStats();expect(s.stars).toBe(0);expect(mocks.meta).not.toHaveBeenCalled();});
});
