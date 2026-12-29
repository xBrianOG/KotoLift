import {beforeEach,describe,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({native:vi.fn(()=>true),requestPermissions:vi.fn(),checkPermissions:vi.fn(),schedule:vi.fn(),cancel:vi.fn()}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:m.native}}));vi.mock('@capacitor/local-notifications',()=>({LocalNotifications:{requestPermissions:m.requestPermissions,checkPermissions:m.checkPermissions,schedule:m.schedule,cancel:m.cancel}}));
import {initNotifications,remindersSupported,requestNotificationPermission,scheduleDailyNotification,cancelDailyNotification} from '../src/services/notifications';
beforeEach(()=>{vi.clearAllMocks();m.native.mockReturnValue(true);m.requestPermissions.mockResolvedValue({display:'granted'});m.checkPermissions.mockResolvedValue({display:'granted'});m.cancel.mockResolvedValue(undefined);m.schedule.mockResolvedValue({});});
describe('explicit native-only reminders',()=>{
 it('does not request permission on startup',async()=>{await initNotifications();expect(m.requestPermissions).not.toHaveBeenCalled();expect(m.schedule).not.toHaveBeenCalled();});
 it('never pretends a web reminder was scheduled',async()=>{m.native.mockReturnValue(false);expect(remindersSupported()).toBe(false);expect(await scheduleDailyNotification(19,0)).toBe(false);expect(await requestNotificationPermission()).toBe(false);expect(m.requestPermissions).not.toHaveBeenCalled();});
 it('handles denied permission as false and never schedules',async()=>{m.requestPermissions.mockResolvedValue({display:'denied'});m.checkPermissions.mockResolvedValue({display:'denied'});expect(await requestNotificationPermission()).toBe(false);expect(await scheduleDailyNotification(19,0)).toBe(false);expect(m.schedule).not.toHaveBeenCalled();});
 it('schedules a numeric ID with valid daily hour and minute, and cancels same ID',async()=>{expect(await scheduleDailyNotification(19,30)).toBe(true);expect(m.schedule).toHaveBeenCalledWith({notifications:[expect.objectContaining({id:31001,schedule:{on:{hour:19,minute:30},repeats:true}})]});expect(await cancelDailyNotification()).toBe(true);expect(m.cancel).toHaveBeenCalledWith({notifications:[{id:31001}]});});
 it('rejects invalid time',async()=>{expect(await scheduleDailyNotification(24,60)).toBe(false);expect(m.schedule).not.toHaveBeenCalled();});
});
