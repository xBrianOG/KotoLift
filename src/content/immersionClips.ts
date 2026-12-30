import practice from './immersionPractice.json';
import moreClips from './immersionMore.json';
import entertainmentClips from './immersionEntertainment.json';
import type {Cue} from '../services/immersion';
import type {DailyLanguage} from './dailyPhrases';
import type {MediaSource} from '../components/ImmersionPlayer';
export type ImmersionClip={id:string;title:string;titleJa:string;level:'Beginner'|'Intermediate'|'Advanced';language:DailyLanguage;translationLanguage:DailyLanguage;topic:string;source:MediaSource;sourcePage?:string;poster?:string;credit:string;license?:string;captionSource?:string;startMs:number;endMs?:number;cues:Cue[];translations:Cue[];imported?:boolean;reviewOnly?:boolean;archived?:boolean;unavailable?:boolean;accent?:'American English';category?:ImmersionCategory;};
type Line=[number,number,string,string];
function rows(lines:Line[]){return {cues:lines.map(([startMs,endMs,text],i)=>({id:`cue-${i}`,startMs,endMs,text})),translations:lines.flatMap(([startMs,endMs,,text],i)=>text?[{id:`tr-${i}`,startMs,endMs,text}]:[])};}
const cakePage='https://commons.wikimedia.org/wiki/File:Day_5_Cheese_cake.webm';
const cakeSource:MediaSource={kind:'video',url:'https://upload.wikimedia.org/wikipedia/commons/4/45/Day_5_Cheese_cake.webm',external:true};
const cake={language:'en' as const,translationLanguage:'ja' as const,credit:'Bea Poey · Beautiful Kitchen (CC BY 3.0)',license:'https://creativecommons.org/licenses/by/3.0/',sourcePage:cakePage,captionSource:'https://commons.wikimedia.org/wiki/TimedText:Day_5_Cheese_cake.webm.en.srt',source:cakeSource,poster:'/assets/immersion/cake.jpg',topic:'Cooking',level:'Beginner' as const};
const sandraPage='https://commons.wikimedia.org/wiki/File:WIKITONGUES-_Sandra_speaking_English_and_Guyanese_Creole.webm';
const sandra={language:'en' as const,translationLanguage:'ja' as const,credit:'Wikitongues / Elise Lieberman (CC BY-SA 4.0)',license:'https://creativecommons.org/licenses/by-sa/4.0/',sourcePage:sandraPage,captionSource:'https://commons.wikimedia.org/wiki/TimedText:WIKITONGUES-_Sandra_speaking_English_and_Guyanese_Creole.webm.en.srt',source:{kind:'youtube' as const,id:'192WARvBmLg'},poster:'/assets/immersion/sandra.jpg',topic:'Travel & life',level:'Intermediate' as const};
const meetingPage='https://commons.wikimedia.org/wiki/File:MCDC_Onboarding_%22Ask_me_Anything%22_session_-_Japanese_language.webm';
const meetingSource:MediaSource={kind:'video',url:'https://upload.wikimedia.org/wikipedia/commons/0/0c/MCDC_Onboarding_%22Ask_me_Anything%22_session_-_Japanese_language.webm',external:true};
const meeting={language:'ja' as const,translationLanguage:'en' as const,credit:'TCappelletto (Wikimedia Foundation) · CC BY-SA 4.0',license:'https://creativecommons.org/licenses/by-sa/4.0/',sourcePage:meetingPage,captionSource:'https://commons.wikimedia.org/wiki/TimedText:MCDC_Onboarding_%22Ask_me_Anything%22_session_-_Japanese_language.webm.ja.srt',source:meetingSource,poster:'/assets/immersion/meeting.jpg',topic:'Work & meetings',level:'Advanced' as const};
// Caption timing from the attributed Wikimedia Commons TimedText sources;
// punctuation/whitespace normalized for readability. Japanese translations of English
// captions are original translations. Community captions may contain imperfections.
// These are short virtual ranges in the original player, not rehosted video files.
const authenticClips:ImmersionClip[]=[
 {...sandra,archived:true,id:'en-sandra-intro',title:'A childhood dream',titleJa:'子どもの頃の夢',startMs:550,endMs:11400,...rows([
  [600,1900,'My name is Sandra.','サンドラといいます。'],[2000,3100,'I came from Guyana','ガイアナから来ました。'],[3300,7100,'in 1995.','1995年のことです。'],[7500,11300,'And when I was little, I always wanted to come to America.','小さい頃から、ずっとアメリカに来たいと思っていました。']])},
 {...cake,id:'en-cake-intro',title:'Birthday cheesecake',titleJa:'誕生日のチーズケーキ',startMs:7200,endMs:17000,...rows([
  [7299,9090,'Hello, welcome to Beautiful Kitchen.','こんにちは。Beautiful Kitchenへようこそ。'],[9090,12800,'We are on September, and the 24th is my birthday!','9月ですね。24日は私の誕生日です！'],[12800,15260,"So I think it's the perfect moment for cooking",'だから料理をするのにぴったりのタイミングだと思います。'],[15260,16960,'a nice cheesecake!','おいしいチーズケーキを！']])},
 {...cake,id:'en-cake-method',title:'Mix and bake',titleJa:'混ぜて焼く',startMs:70450,endMs:92300,...rows([
  [70560,72260,'Now: the soft cheese.','次は柔らかいチーズです。'],[79940,81300,'Mix everything a bit.','全部を少し混ぜます。'],[81940,84140,"And pass the blender until it's smooth.",'なめらかになるまでミキサーにかけます。'],[87280,89780,'Pour the mixture into the mold.','混ぜた生地を型に流し入れます。'],[89780,92200,'And put in the oven 25 minutes.','オーブンで25分焼きます。']])},
 {...sandra,archived:true,id:'en-sandra-travel',title:'Flying to another country',titleJa:'飛行機で海外へ',startMs:13900,endMs:28000,...rows([
  [14000,16700,'And I came to America.','そしてアメリカに来ました。'],[16900,18000,'And when we was little,','私たちが小さかった頃、'],[18100,24000,'we always wanted to fly in a plane to come to America or go to a different country.','飛行機に乗ってアメリカや別の国に行きたいといつも思っていました。'],[24100,27900,'And it came true. It went through.','そして夢がかないました。実現したのです。']])},
 {...meeting,id:'ja-meeting-intro',title:'Opening a meeting',titleJa:'会議の始まり',startMs:69300,endMs:88100,...rows([
  [69380,77240,'では本日17名ということで始めたいと思います。皆さんこんにちは。','Now, we have 17 participants today, so I would like to begin. Hello everyone.'],[78900,81420,'運動憲章に関する','Regarding the Movement Charter,'],[81420,84659,'質問を受けるセッションを始めたいと思います。','I would like to start a session to take questions.'],[84659,88040,'私はビビアン・チャンと言います。','My name is Vivian Chang.']])},
 {...meeting,id:'ja-meeting-language',title:'Choosing a language channel',titleJa:'言語チャンネルの選び方',startMs:113350,endMs:132400,...rows([
  [113460,118020,'通訳チャンネルについては画面に出ていると思うんですけれども。','Regarding interpretation channels, I believe they appear on your screen.'],[118020,122399,'リスニングというツールバーの中の右の端に日本語というのがあります。','In the toolbar called “Listening”, on the far right you will see “Japanese”.'],[122399,128700,'それからその左側に英語というものがありますのでそれを切り替えますと、','And on the left there is English; when you switch it,'],[128700,132360,'チャンネルが変わります。','the channel changes.']])},
];

// The original catalogue is retained for existing saved-card context, not discovery.
// Brian requested a fresh entertainment-first catalogue, without the repetitive lessons.
export const legacyImmersionClips:ImmersionClip[]=[...authenticClips,...(moreClips as ImmersionClip[]),...(practice as ImmersionClip[])];
export const immersionClips:ImmersionClip[]=[...legacyImmersionClips.map(clip=>({...clip,archived:true})),...(entertainmentClips as ImmersionClip[])];


// Keep recommended clips varied as the library grows. Local, authentic excerpts
// and the preferred American accent lead; source groups rotate within each tier.
export function orderImmersionCatalogue(clips:ImmersionClip[],target:DailyLanguage):ImmersionClip[]{
 const levelOrder:Record<ImmersionClip['level'],number>={Beginner:0,Intermediate:1,Advanced:2};
 const priority=(clip:ImmersionClip)=>(target==='en'?(clip.accent==='American English'?0:100)+(clip.source.kind==='video'&&clip.source.sourceOffsetMs!==undefined?0:10):0)+levelOrder[clip.level];
 const tiers=new Map<number,Map<string,ImmersionClip[]>>();
 for(const clip of clips){if(clip.language!==target||clip.archived||clip.unavailable)continue;const rank=priority(clip),source=clip.sourcePage??clip.id;const groups=tiers.get(rank)??new Map<string,ImmersionClip[]>();const group=groups.get(source)??[];group.push(clip);groups.set(source,group);tiers.set(rank,groups);}
 const ordered:ImmersionClip[]=[];
 for(const rank of [...tiers.keys()].sort((a,b)=>a-b)){const groups=[...tiers.get(rank)!.values()];const count=Math.max(...groups.map(group=>group.length));for(let i=0;i<count;i++)for(const group of groups)if(group[i])ordered.push(group[i]);}
 return ordered;
}


export const immersionCategories=['Horror games','Gaming','VTubers','Anime','Comedy & TV','Lifestyle','Food & cooking','Travel','Interests & hobbies','People & conversation','Work & school','Daily life'] as const;
export type ImmersionCategory=typeof immersionCategories[number];
export function immersionCategory(clip:ImmersionClip):ImmersionCategory{
 if(clip.category&&immersionCategories.includes(clip.category))return clip.category;
 return immersionTopicGroup(clip.topic);
}
export function immersionTopicGroup(topic:string):ImmersionCategory{
 if(/horror.*gam|gam.*horror/i.test(topic))return 'Horror games';
 if(/vtuber|nijisanji|hololive/i.test(topic))return 'VTubers';
 if(/gam(?:ing|eplay|es?)\b/i.test(topic))return 'Gaming';
 if(/comedy|sitcom|\btv\b|television|funny/i.test(topic))return 'Comedy & TV';
 if(/lifestyle|vlog/i.test(topic))return 'Lifestyle';
 if(/anime/i.test(topic))return 'Anime';
 if(/food|cook/i.test(topic))return 'Food & cooking';
 if(/travel/i.test(topic))return 'Travel';
 if(/work|career|school|campus|meetings/i.test(topic))return 'Work & school';
 if(/friend|family|relationship|personalit|conversation|introduction|languages|communication/i.test(topic))return 'People & conversation';
 if(/hobb|sport|fitness|nature|movies|techno/i.test(topic))return 'Interests & hobbies';
 return 'Daily life';
}
