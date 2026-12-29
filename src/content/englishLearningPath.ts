import type { Phrase } from './englishPhrases';

export type PathLevel = 'A1' | 'A2';
export type PathPhrase = Phrase & {
  /** Additional, explicitly authored English equivalents for this exercise. */
  accepted: string[];
};
export type PathLesson = {
  id: string;
  level: PathLevel;
  title: string;
  subtitle: string;
  phrases: PathPhrase[];
};

function phrase(id: string, en: string, ja: string, example: string, exampleJa: string, tip: string, accepted: string[] = []): PathPhrase {
  return { id: `path-${id}`, en, ja, example, exampleJa, tip, accepted };
}

// Original conversation material for Japanese-speaking English learners.
// Levels are approximate guides; no claim of official CEFR assessment or certification.
export const englishLearningPath: PathLesson[] = [
  {
    id: 'introductions', level: 'A1', title: 'Meeting someone new', subtitle: 'Introduce yourself and ask simple questions.',
    phrases: [
      phrase('intro-1', 'Nice to meet you.', 'はじめまして。', 'Hi, I’m Emi. Nice to meet you!', 'こんにちは、エミです。はじめまして！', '初対面のあいさつです。別れ際は It was nice to meet you. と言えます。', ['Pleased to meet you.']),
      phrase('intro-2', 'I’m from Japan.', '日本出身です。', 'I’m from Japan, but I live in Germany now.', '日本出身ですが、今はドイツに住んでいます。', 'from は出身地、live in は現在住んでいる場所を表します。', ['I come from Japan.']),
      phrase('intro-3', 'Where are you from?', 'どちらの出身ですか？', 'And where are you from?', 'あなたはどちらの出身ですか？', 'Where + are you + from? の語順で覚えましょう。'),
      phrase('intro-4', 'I’m learning English.', '英語を勉強しています。', 'I’m learning English at home.', '家で英語を勉強しています。', '今取り組んでいることには be + 動詞の -ing 形が使えます。', ['I’m studying English.']),
      phrase('intro-5', 'What do you like to do?', '何をするのが好きですか？', 'What do you like to do on weekends?', '週末は何をするのが好きですか？', 'like to + 動詞の原形で「〜するのが好き」と表せます。', ['What do you like doing?']),
    ],
  },
  {
    id: 'travel', level: 'A1', title: 'Out and about', subtitle: 'Order a drink, shop and find your way.',
    phrases: [
      phrase('travel-1', 'I’d like a cup of tea, please.', '紅茶を一杯お願いします。', 'I’d like a cup of tea, please. No sugar.', '紅茶を一杯お願いします。砂糖はなしで。', 'I’d like は I would like の短縮形で、丁寧な注文に使えます。', ['I would like a cup of tea, please.', 'Can I have a cup of tea, please?', 'Could I have a cup of tea, please?']),
      phrase('travel-2', 'Where is the station?', '駅はどこですか？', 'Excuse me, where is the station?', 'すみません、駅はどこですか？', 'Excuse me. を先に言うと、知らない人にも丁寧に話しかけられます。'),
      phrase('travel-3', 'How much is this?', 'これはいくらですか？', 'How much is this bag?', 'このかばんはいくらですか？', '値段には How much、数には How many を使います。'),
      phrase('travel-4', 'Can I pay by card?', 'カードで払えますか？', 'Can I pay by card, or do I need cash?', 'カードで払えますか？現金が必要ですか？', 'by card は支払方法、cash は現金です。', ['Can I pay with a card?', 'Can I use a card?']),
      phrase('travel-5', 'Could you help me, please?', '手伝っていただけますか？', 'Could you help me with this ticket, please?', 'この切符について手伝っていただけますか？', 'Could you は Can you よりも丁寧なお願いに使えます。', ['Can you help me, please?']),
    ],
  },
  {
    id: 'arrangements', level: 'A2', title: 'Making arrangements', subtitle: 'Agree on a time and keep someone updated.',
    phrases: [
      phrase('arrange-1', 'Would Friday work for you?', '金曜日は都合がいいですか？', 'I’m free after work. Would Friday work for you?', '仕事の後は空いています。金曜日は都合がいいですか？', 'work for you はここでは「都合がいい」という意味です。', ['Does Friday work for you?', 'Is Friday good for you?']),
      phrase('arrange-2', 'Could we meet a little later?', 'もう少し遅い時間に会えますか？', 'Could we meet a little later, around eight?', 'もう少し遅い時間、8時ごろに会えますか？', 'a little later は「もう少し遅い時間」です。', ['Can we meet a little later?']),
      phrase('arrange-3', 'I’ll check and let you know.', '確認して連絡するね。', 'I’ll check my schedule and let you know.', '予定を確認して連絡するね。', 'let you know は「あなたに知らせる」。I’ll は I will の短縮形です。'),
      phrase('arrange-4', 'I’m on my way.', '今向かっているところです。', 'I’m on my way. See you soon!', '今向かっています。もうすぐ会おうね！', 'on my way は「目的地に向かっている途中」です。'),
      phrase('arrange-5', 'Let’s meet at the entrance.', '入口で会いましょう。', 'Let’s meet at the entrance at seven.', '7時に入口で会いましょう。', 'Let’s + 動詞の原形で誘えます。at は待ち合わせ場所の一点を表します。'),
    ],
  },
  {
    id: 'clarification', level: 'A2', title: 'Keeping a conversation going', subtitle: 'Ask for clarification when you do not understand.',
    phrases: [
      phrase('clarify-1', 'Could you speak a little more slowly?', 'もう少しゆっくり話していただけますか？', 'Sorry, could you speak a little more slowly?', 'すみません、もう少しゆっくり話していただけますか？', 'slowly は動詞 speak を説明する副詞です。more slowly は「よりゆっくり」。', ['Can you speak a little more slowly?']),
      phrase('clarify-2', 'Did you mean today or tomorrow?', '今日という意味ですか、それとも明日ですか？', 'Did you mean today or tomorrow for the meeting?', '会議は今日という意味ですか、それとも明日ですか？', 'Did you mean …? で相手が先ほど言ったことを確認できます。', ['Do you mean today or tomorrow?']),
      phrase('clarify-3', 'I haven’t heard that word before.', 'その単語は今まで聞いたことがありません。', 'I haven’t heard that word before. What does it mean?', 'その単語は今まで聞いたことがありません。どういう意味ですか？', 'have not + 過去分詞で、今までの経験がないことを表します。', ['I’ve never heard that word before.']),
      phrase('clarify-4', 'Let me make sure I understand.', '理解できているか確認させてください。', 'Let me make sure I understand. We’re meeting at noon, right?', '理解できているか確認させてください。正午に会うんですよね？', 'make sure は「確かめる」。Let me は自分が行うことへの許可を求める表現です。'),
      phrase('clarify-5', 'Could you put that another way?', '別の言い方で説明していただけますか？', 'I’m not sure I follow. Could you put that another way?', 'よく理解できません。別の言い方で説明していただけますか？', 'put something another way は「別の言い方で表現する」という意味です。', ['Could you say that another way?', 'Can you say that another way?']),
    ],
  },
];
