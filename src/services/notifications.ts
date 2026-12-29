import { Capacitor } from '@capacitor/core';
import type { LocalNotificationsPlugin } from '@capacitor/local-notifications';
const DAILY_ID=31001;
export const remindersSupported=()=>Capacitor.isNativePlatform();
async function getLocalNotifications():Promise<LocalNotificationsPlugin|null>{if(!remindersSupported())return null;try{return (await import('@capacitor/local-notifications')).LocalNotifications;}catch{return null;}}
export async function requestNotificationPermission():Promise<boolean>{const local=await getLocalNotifications();if(!local)return false;try{return (await local.requestPermissions()).display==='granted';}catch{return false;}}
export async function scheduleDailyNotification(hour:number,minute:number):Promise<boolean>{if(!Number.isInteger(hour)||hour<0||hour>23||!Number.isInteger(minute)||minute<0||minute>59)return false;const local=await getLocalNotifications();if(!local)return false;try{if((await local.checkPermissions()).display!=='granted')return false;await local.cancel({notifications:[{id:DAILY_ID}]});await local.schedule({notifications:[{id:DAILY_ID,title:'Sumitomo Benkyō',body:'今日の英語を少しだけ練習しよう。 A little practice today?',schedule:{on:{hour,minute},repeats:true}}]});return true;}catch{return false;}}
export async function cancelDailyNotification():Promise<boolean>{const local=await getLocalNotifications();if(!local)return false;try{await local.cancel({notifications:[{id:DAILY_ID}]});return true;}catch{return false;}}
// Legacy callers are intentionally inert: only the learner's Settings action may request permission.
export async function initNotifications():Promise<void>{}
