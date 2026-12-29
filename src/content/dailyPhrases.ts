import {englishPacks,type Phrase} from './englishPhrases';
export type DailyLanguage='en'|'ja'|'es';
export type DailyPair={native:DailyLanguage;target:DailyLanguage};
export const LANGUAGE_NAME:Record<DailyLanguage,string>={en:'English',ja:'Japanese',es:'Spanish'};
export const DAILY_TITLE:Record<DailyLanguage,string>={en:'Daily English',ja:'Daily Japanese',es:'Daily Spanish'};
const supported=(value:unknown):value is DailyLanguage=>value==='en'||value==='ja'||value==='es';
export function getDailyPair(settings:{nativeLang?:unknown;secondaryLang?:unknown}):DailyPair{const native=supported(settings.nativeLang)?settings.nativeLang:'en';const target=supported(settings.secondaryLang)&&settings.secondaryLang!==native?settings.secondaryLang:native==='en'?'ja':'en';return {native,target};}
export type DailyPhrase=Phrase&{es:string;exampleEs:string;reading:string;jaTipEn:string};
// Original translations and Japanese reading/grammar notes; reference the existing phrase IDs
// so Japanese-native learners keep their previously recorded English practice history.
const extras:Record<string,[es:string,exampleEs:string,reading:string,jaTipEn:string]>={
 'daily-1':['¿Cómo te fue hoy?','¡Hola! ¿Cómo te fue hoy?','きょうはどうだった？','今日は (きょうは) means “as for today”; どうだった is a casual past-tense question.'],
 'daily-2':['Estoy bien.','Estoy bien, gracias.','げんきだよ。','だよ is a friendly, casual ending; 元気です is a more polite alternative.'],
 'daily-3':['Hasta luego.','Me tengo que ir. ¡Hasta luego!','またあとでね。','また means “again”; あとで means “later”; ね softens the farewell.'],
 'daily-4':['Estoy un poco cansado/a.','Hoy estoy un poco cansado/a.','すこしつかれている。','少し means “a little”; 疲れている describes the current state of being tired.'],
 'daily-5':['Suena divertido.','¿Un pícnic? Suena divertido.','たのしそうだね。','楽しそう comes from 楽しい + そう, meaning something sounds or looks fun.'],
 'daily-6':['Tómate tu tiempo.','No hay prisa. Tómate tu tiempo.','ゆっくりでいいよ。','ゆっくり means slowly or at your own pace; でいいよ reassures someone.'],
 'daily-7':['Avísame.','Avísame cuando llegues.','おしえてね。','教えて is the て-form of 教える (to tell/teach); ね makes this friendly.'],
 'daily-8':['Tengo muchas ganas.','Gracias por invitarme. ¡Tengo muchas ganas!','たのしみにしているよ。','楽しみにしている expresses looking forward to something, rather than simply enjoying it now.'],
 'daily-9':['No te preocupes.','No te preocupes. Puedo ayudarte.','しんぱいしないで。','心配する means to worry; しないで asks someone not to do it.'],
 'daily-10':['Que pases una buena noche.','Hasta luego. ¡Que pases una buena noche!','よいよるを。','よい夜を is a wish for a good evening. おやすみ is more natural before sleep.'],
 'plans-1':['¿Estás libre mañana?','¿Estás libre mañana por la tarde?','あしたはあいている？','空いている means being free or available; 明日は sets the time topic.'],
 'plans-2':['¿A qué hora te viene bien?','Me adapto. ¿A qué hora te viene bien?','なんじならつごうがいい？','なら introduces a condition: “if it is [a certain time]”; 都合がいい means convenient.'],
 'plans-3':['¿Nos vemos a las seis?','¿Nos vemos a las seis cerca de la estación?','ろくじにあおうか？','会おう is the casual volitional form of 会う, and か turns it into a suggestion.'],
 'plans-4':['Voy a llegar tarde.','Perdón, voy a llegar tarde.','おくれそう。','The verb stem 遅れ + そう means that it looks like you will be late.'],
 'plans-5':['¿Podemos cambiar la fecha?','Me ha surgido algo. ¿Podemos cambiar la fecha?','よていをへんこうできる？','変更する means to change; 変更できる asks whether changing is possible.'],
 'plans-6':['Llegaré pronto.','Estoy en el tren. Llegaré pronto.','もうすぐつくよ。','もうすぐ means very soon; 着く means arrive. よ adds gentle emphasis.'],
 'plans-7':['¿Qué tal este fin de semana?','El viernes estoy ocupado/a. ¿Qué tal este fin de semana?','こんしゅうまつはどう？','今週末 means this weekend; はどう？ is a concise way to suggest an option.'],
 'plans-8':['Me viene bien.','¿A las siete? Me viene bien.','それでだいじょうぶだよ。','それで means “with that arrangement”; 大丈夫 conveys that it is okay.'],
 'plans-9':['Aún no lo he decidido.','Aún no he decidido dónde comer.','まだきめていない。','まだ with a negative verb conveys “not yet”; 決めていない means not having decided.'],
 'plans-10':['Te responderé más tarde.','Déjame revisar mi agenda. Te responderé más tarde.','あとでへんじするね。','返事する means to reply; あとで means later.'],
 'talk-1':['¿Podrías repetirlo?','Perdona, ¿podrías repetirlo?','もういちどいってもらえますか？','〜てもらえますか is a polite way to ask someone to do something for you.'],
 'talk-2':['¿Qué quieres decir con eso?','No estoy seguro/a. ¿Qué quieres decir con eso?','それはどういういみ？','どういう modifies 意味, asking what kind of meaning the speaker intends.'],
 'talk-3':['Tiene sentido.','Ah, ahora tiene sentido.','なるほど、なっとくできる。','なるほど signals understanding; 納得できる means being able to accept or understand the reason.'],
 'talk-4':['Entiendo lo que quieres decir.','Entiendo lo que quieres decir, pero tengo una pregunta.','いいたいことはわかるよ。','言いたいこと literally means “the thing you want to say.” は marks it as the topic.'],
 'talk-5':['Depende de la situación.','Claro, depende de la situación.','じょうきょうによるね。','〜による means “depends on”; 状況 means the circumstances or situation.'],
 'talk-6':['Sinceramente,','Sinceramente, estaba un poco nervioso/a.','しょうじきにいうと、','正直に言うと introduces an honest opinion; the と form sets up what follows.'],
 'talk-7':['No estoy seguro/a de eso.','No estoy seguro/a de eso. Comprobémoslo.','それについてはかくしんがない。','〜について means “regarding”; 確信がない means lacking certainty.'],
 'talk-8':['Que yo sepa,','Que yo sepa, la tienda está abierta.','わたしのしるかぎりでは、','知る限りでは limits a statement to what you know.'],
 'talk-9':['No entendí la última parte.','Perdona, no entendí la última parte.','さいごのぶぶんがききとれなかった。','聞き取る means to catch or understand what is said; 聞き取れなかった is negative past potential.'],
 'talk-10':['¿Podrías darme un ejemplo?','¿Podrías darme un ejemplo de eso?','れいをあげてもらえますか？','例を挙げる means to give an example; てもらえますか makes it a polite request.']
};
const titles=[['Everyday conversation','Greetings, feelings and useful expressions'],['Making plans','Invitations, meeting and changing plans'],['Natural conversation','Clarifying, sharing opinions and keeping conversation going']];
export const dailyPacks=englishPacks.map((pack,i)=>({...pack,title:titles[i][0],subtitle:titles[i][1],phrases:pack.phrases.map(phrase=>{const [es,exampleEs,reading,jaTipEn]=extras[phrase.id];return {...phrase,es,exampleEs,reading,jaTipEn};})}));
export type DailyPack=typeof dailyPacks[number];
export function exampleFor(phrase:DailyPhrase,lang:DailyLanguage){return lang==='en'?phrase.example:lang==='ja'?phrase.exampleJa:phrase.exampleEs;}
export function noteFor(phrase:DailyPhrase,pair:DailyPair):string|undefined{if(pair.target==='en'&&pair.native==='ja')return phrase.tip;if(pair.target==='ja'&&pair.native==='en')return phrase.jaTipEn;return undefined;}
