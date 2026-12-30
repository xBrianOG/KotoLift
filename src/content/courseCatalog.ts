import { dailyPacks, DAILY_TITLE, LANGUAGE_NAME, type DailyPair } from './dailyPhrases';
import { japaneseLessons } from './japaneseCurriculum';
import { englishLearningPath } from './englishLearningPath';
import { additionalWorkVocabulary, additionalReadingLessons, grammarLessons } from './englishCurriculumExpansion';
import { secondWaveWorkVocabulary } from './englishCurriculumWave2';
import { englishListeningLessons } from './englishListeningWave2';
import { englishGrammarExplainers } from './englishGrammarExplainers';
import {everydayVocabularyDecks} from './everydayVocabularyDecks';

export type CourseId = 'daily' | 'work-vocabulary' | 'reading' | 'japanese-foundations' | 'listening' | 'everyday-vocabulary';
export type ExtraCourseId = Exclude<CourseId, 'daily'>;
export type VocabularyItem = {
  id: string; word: string; pronunciation: string; meaning: string; options: [string, string, string, string];
  example: string; exampleJa: string;
};
type ReadingItem = { id: string; question: string; options: [string,string,string,string]; answer: string; explanation: string; explanationJa: string };
export type ReadingLesson = { id: string; title: string; titleJa: string; passage: string; passageJa?: string; questions: ReadingItem[]; skill?: 'reading'|'grammar' };

function word(id: string, word: string, pronunciation: string, meaning: string, distractors: [string,string,string], example: string, exampleJa: string): VocabularyItem {
  return { id: 'work-'+id, word, pronunciation, meaning, options: [meaning,...distractors], example, exampleJa };
}
// Independently written study material. Not actual test questions, or an official test preparation course.
export const workVocabulary = [
  { id: 'appointments', title: 'Appointments & schedules', titleJa: '予約・スケジュール', items: [
    word('appointment', 'appointment', '/əˈpɔɪntmənt/', '予約', ['面接','紹介','変更'], 'I have a doctor’s appointment tomorrow.', '明日は病院の予約があります。'),
    word('schedule', 'schedule', '/ˈskedʒuːl/', '予定表', ['請求書','受付','倉庫'], 'Please check the schedule for next week.', '来週の予定表を確認してください。'),
    word('available', 'available', '/əˈveɪləbəl/', '利用できる・空いている', ['禁止されている','準備ができていない','完了した'], 'Is the conference room available at ten?', '会議室は10時に空いていますか？'),
    word('confirm', 'confirm', '/kənˈfɜːrm/', '確認する', ['延期する','購入する','辞退する'], 'Please confirm your reservation by Friday.', '金曜日までに予約を確認してください。'),
    word('postpone', 'postpone', '/poʊstˈpoʊn/', '延期する', ['提出する','参加する','発表する'], 'We need to postpone the meeting until Monday.', '会議を月曜日まで延期する必要があります。'),
    word('deadline', 'deadline', '/ˈdedlaɪn/', '締め切り', ['到着時刻','見積金額','入場料'], 'The deadline for applications is June 15.', '応募の締め切りは6月15日です。'),
    word('arrange', 'arrange', '/əˈreɪndʒ/', '手配する', ['拒否する','調査する','修理する'], 'Could you arrange a taxi for our guest?', 'お客様のためにタクシーを手配していただけますか？'),
    word('cancel', 'cancel', '/ˈkænsəl/', '取り消す', ['開始する','印刷する','記録する'], 'I have to cancel my booking.', '予約を取り消さなければなりません。'),
    word('attend', 'attend', '/əˈtend/', '出席する', ['受け取る','更新する','支払う'], 'All staff will attend the training session.', '全社員が研修に出席します。'),
    word('reschedule', 'reschedule', '/ˌriːˈskedʒuːl/', '日程を変更する', ['割引する','届ける','説明する'], 'Can we reschedule the interview for Thursday?', '面接の日程を木曜日に変更できますか？'),
  ]},
  { id: 'at-work', title: 'At work & customer service', titleJa: '職場・接客', items: [
    word('invoice', 'invoice', '/ˈɪnvɔɪs/', '請求書', ['領収書','履歴書','招待状'], 'We will send the invoice by email.', '請求書をメールで送付します。'),
    word('receipt', 'receipt', '/rɪˈsiːt/', '領収書', ['名刺','契約書','案内図'], 'Keep the receipt for your records.', '記録のために領収書を保管してください。'),
    word('inquiry', 'inquiry', '/ɪnˈkwaɪəri/', '問い合わせ', ['休暇','値下げ','通勤'], 'Thank you for your inquiry about our services.', '当社のサービスについてのお問い合わせ、ありがとうございます。'),
    word('shipment', 'shipment', '/ˈʃɪpmənt/', '発送品・出荷', ['見本','部署','申請'], 'The shipment will arrive on Tuesday.', '発送品は火曜日に到着します。'),
    word('inventory', 'inventory', '/ˈɪnvəntɔːri/', '在庫', ['人事','収入','価格'], 'We check our inventory every month.', '毎月在庫を確認します。'),
    word('refund', 'refund', '/ˈriːfʌnd/', '返金', ['給与','税金','保証'], 'You can request a refund within 30 days.', '30日以内に返金を申し込めます。'),
    word('supplier', 'supplier', '/səˈplaɪər/', '供給業者', ['応募者','乗客','来客'], 'Our supplier will deliver more paper tomorrow.', '仕入れ先は明日、追加の紙を届けます。'),
    word('department', 'department', '/dɪˈpɑːrtmənt/', '部署', ['出発','割引','設備'], 'Please contact our sales department.', '営業部にお問い合わせください。'),
    word('requirement', 'requirement', '/rɪˈkwaɪərmənt/', '要件・必要条件', ['見通し','注文','収益'], 'Language ability is one of the job requirements.', '語学力はその仕事の応募条件の一つです。'),
    word('maintenance', 'maintenance', '/ˈmeɪntənəns/', '保守・整備', ['昇進','展示','入金'], 'The elevator is closed for maintenance.', 'エレベーターは整備のため使用できません。'),
  ]},
  ...additionalWorkVocabulary,
  ...secondWaveWorkVocabulary,
] as const;

export const readingLessons: ReadingLesson[] = [
  {
    id:'library', title:'A library notice', titleJa:'図書館のお知らせ',
    passage:'The city library will close at 5 p.m. on Friday for a staff meeting. It will open again at 10 a.m. on Saturday. Books can still be returned using the box near the entrance. The children’s reading event on Saturday will start at 11 a.m. as usual.',
    questions:[
      {id:'read-library-1', question:'Why will the library close early on Friday?',options:['A staff meeting','A holiday','A reading event','Repairs'],answer:'A staff meeting',explanation:'The first sentence gives both the time and the reason: “for a staff meeting.”',explanationJa:'最初の文に「職員会議のため」と理由が書かれています。'},
      {id:'read-library-2', question:'Where can people return books when it is closed?',options:['At the front desk','In a box near the entrance','At city hall','At the reading event'],answer:'In a box near the entrance',explanation:'The third sentence explains where to return books even while the library is closed.',explanationJa:'3文目に、閉館中も入口近くの返却箱を使えると書かれています。'},
      {id:'read-library-3', question:'When does the reading event begin?',options:['Friday at 5 p.m.','Saturday at 10 a.m.','Saturday at 11 a.m.','Sunday at 11 a.m.'],answer:'Saturday at 11 a.m.',explanation:'Check the final sentence; the event begins one hour after the library opens.',explanationJa:'最後の文では、土曜日の開館1時間後の11時に始まると書かれています。'},
    ]
  },
  {
    id:'cafe', title:'A message from a café', titleJa:'カフェからのメッセージ',
    passage:'Hi Nora, thank you for booking a table for four at River Café this Sunday. We have moved your booking from 2 p.m. to 2:30 p.m., as requested. We can prepare a dairy-free dessert if you let us know by Saturday afternoon. Please reply to this message if the number of guests changes.',
    questions:[
      {id:'read-cafe-1',question:'What time is the new booking?',options:['2 p.m.','2:30 p.m.','4 p.m.','Saturday afternoon'],answer:'2:30 p.m.',explanation:'“Moved ... from ... to ...” shows that 2:30 p.m. is the new time.',explanationJa:'「from ～ to ～」の後半に、新しい時間の午後2時30分が示されています。'},
      {id:'read-cafe-2',question:'What can the café prepare on request?',options:['A dairy-free dessert','A larger table','A free lunch','A birthday cake'],answer:'A dairy-free dessert',explanation:'The café can make a dessert without dairy products if told by Saturday afternoon.',explanationJa:'土曜日の午後までに知らせれば、乳製品を使わないデザートを用意してもらえます。'},
      {id:'read-cafe-3',question:'When should Nora reply about the number of guests?',options:['If it changes','Every morning','After the meal','Only when paying'],answer:'If it changes',explanation:'The final sentence says to reply if the guest number changes.',explanationJa:'最後の文に、人数が変わった場合は返信するように書かれています。'},
    ]
  },
  {
    id:'office',title:'An office training email',titleJa:'職場の研修メール',
    passage:'To all team members: Our new time-tracking system will be introduced next month. Training sessions are scheduled for Tuesday and Thursday from 9 to 10 a.m. Please choose one session on the staff website before Monday. Bring your laptop and your staff ID. A recording will be available for anyone who cannot attend.',
    questions:[
      {id:'read-office-1',question:'What should staff do before Monday?',options:['Choose a training session','Watch a recording','Buy a new laptop','Start the new system'],answer:'Choose a training session',explanation:'Staff must choose one of the two training sessions on the website.',explanationJa:'月曜日までにウェブサイトで研修の日程を1つ選ぶ必要があります。'},
      {id:'read-office-2',question:'What should staff bring to the training?',options:['A paper schedule','A laptop and staff ID','A phone and headphones','A notebook only'],answer:'A laptop and staff ID',explanation:'The email explicitly asks them to bring a laptop and staff ID.',explanationJa:'メールに、ノートパソコンと社員証を持参するよう明記されています。'},
      {id:'read-office-3',question:'What can someone who misses training do?',options:['Wait until next year','Ask for a refund','Watch a recording','Attend on Monday'],answer:'Watch a recording',explanation:'The final sentence says that recordings will be available.',explanationJa:'出席できない人のために、最後の文で録画が用意されると伝えています。'}
    ]
  },
  {
    id:'delivery',title:'A delivery update',titleJa:'配送状況のお知らせ',
    passage:'Order update: Your office chair was due to arrive on Wednesday. Because of bad weather, we now expect delivery between 10 a.m. and 2 p.m. on Friday. You do not need to be at home if you have selected a safe place in your account. If Friday is inconvenient, you can choose a different delivery date online at no additional cost.',
    questions:[
      {id:'read-delivery-1',question:'Why has the delivery date changed?',options:['The address was wrong','There was bad weather','The order was cancelled','The chair was damaged'],answer:'There was bad weather',explanation:'The second sentence introduces the reason with “Because of”.',explanationJa:'2文目の「Because of bad weather」に遅れた理由が書かれています。'},
      {id:'read-delivery-2',question:'When is the new expected delivery window?',options:['Wednesday, 10 a.m.–2 p.m.','Friday, 2–5 p.m.','Friday, 10 a.m.–2 p.m.','Thursday morning'],answer:'Friday, 10 a.m.–2 p.m.',explanation:'The new window is Friday from 10 in the morning until 2 in the afternoon.',explanationJa:'新しい配送時間帯は金曜日の午前10時から午後2時までです。'},
      {id:'read-delivery-3',question:'How much does choosing another delivery date cost?',options:['Nothing extra','A delivery fee','The price of the chair','The notice does not say'],answer:'Nothing extra',explanation:'“At no additional cost” means there is no extra charge.',explanationJa:'「at no additional cost」は追加料金がかからないという意味です。'}
    ]
  },
  ...additionalReadingLessons,
  ...grammarLessons,
  ...englishGrammarExplainers,
];

export const supportsEnglishCourses = (pair?: DailyPair) => pair?.native === 'ja' && pair.target === 'en';
export const COURSE_COVERS = {daily:'coral','work-vocabulary':'blue',reading:'yellow','japanese-foundations':'blue',listening:'coral','everyday-vocabulary':'yellow'} as const;
export type CourseCard = { id: CourseId; title: string; level: string; total: number; unit: 'lessons'|'words'|'questions'|'passages'; description: string; eyebrow: string; coverTitle: string; coverSubtitle: string; route:string };
export function coursesFor(pair: DailyPair): CourseCard[] {
  const guided = supportsEnglishCourses(pair);
  const daily: CourseCard = {id:'daily',title:guided?'Everyday English':DAILY_TITLE[pair.target],level:guided?'A1–B1':'A1–B1',total:guided?englishLearningPath.length:dailyPacks.length,unit:'lessons',description:guided?'Real conversations, listening and recall.':'Practical phrases for everyday conversations.',eyebrow:guided?'Guided lessons':'Phrase practice',coverTitle:guided?'EVERYDAY ENGLISH':`EVERYDAY ${LANGUAGE_NAME[pair.target].toUpperCase()}`,coverSubtitle:guided?'A1–B1':'PHRASES',route:'english'};
  if(pair.native==='en' && pair.target==='ja') return [daily,{id:'japanese-foundations',title:'Japanese foundations',level:'N5–N4',total:japaneseLessons.length+2,unit:'lessons',description:'Original grammar, kana, kanji, listening, recall and reading.',eyebrow:'Guided lessons',coverTitle:'JAPANESE',coverSubtitle:'N5–N4',route:'japaneseFoundations'}];
  if(!guided) return [daily];
  return [
    daily,
    {id:'everyday-vocabulary',title:'Vocabulary decks',level:'A1–B1',total:everydayVocabularyDecks.reduce((n,d)=>n+d.items.length,0),unit:'words',description:'Themed everyday word decks with examples and usage explanations.',eyebrow:'Ready-made vocabulary decks',coverTitle:'VOCABULARY',coverSubtitle:'EVERYDAY ENGLISH',route:'everydayVocabulary'},
    {id:'work-vocabulary',title:'TOEIC-style vocabulary',level:'A2–B1',total:workVocabulary.reduce((n,l)=>n+l.items.length,0),unit:'words',description:'Original work and travel vocabulary, with meanings in context.',eyebrow:'Vocabulary quiz',coverTitle:'WORK ENGLISH',coverSubtitle:'TOEIC-STYLE VOCAB',route:'workVocabulary'},
    {id:'reading',title:'English reading & grammar',level:'A2–B1',total:readingLessons.length,unit:'lessons',description:'Read practical texts and practise grammar in context.',eyebrow:'Reading & sentence completion',coverTitle:'READING',coverSubtitle:'READING & GRAMMAR',route:'reading'},
    {id:'listening',title:'English listening',level:'A2–B1',total:englishListeningLessons.length,unit:'lessons',description:'Understand everyday messages, workplace notices and announcements.',eyebrow:'Listening comprehension',coverTitle:'LISTENING',coverSubtitle:'REAL-LIFE ENGLISH',route:'englishListening'},
  ];
}
