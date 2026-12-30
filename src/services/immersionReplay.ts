import {immersionClips} from '../content/immersionClips';
import {youtubeId} from './immersion';
export type ImmersionReplay={clipId:string;startMs:number};
export function readImmersionReplay(notes?:string):ImmersionReplay|null{
 const m=/^Immersion clip: ([a-z0-9-]+) @ (\d{1,9})$/m.exec(notes??'');if(!m)return null;
 const clip=immersionClips.find(c=>c.id===m[1]);const startMs=Number(m[2]);return clip&&!clip.unavailable&&startMs>=clip.startMs&&startMs<(clip.endMs??Infinity)?{clipId:clip.id,startMs}:null;
}
export function readImmersionYouTube(notes?:string):string|null{
 const match=/^Video source: (https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s)$/m.exec(notes??'');return match&&youtubeId(match[1])?match[1]:null;
}
