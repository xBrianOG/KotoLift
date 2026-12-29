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
  {
    id: 'daily-routine', level: 'A1', title: 'Talking about your day', subtitle: 'Describe your routine and ask about someone else’s day.',
    phrases: [
      phrase('routine-1', 'I usually get up at seven.', '普段は7時に起きます。', 'I usually get up at seven on weekdays.', '平日は普段7時に起きます。', 'usually は頻度を表します。一般動詞の前に置くのが基本です。', ['I usually wake up at seven.']),
      phrase('routine-2', 'How was your day?', '今日はどうだった？', 'Hey! How was your day?', 'お疲れさま！今日はどうだった？', '終わった一日について聞くので、is ではなく過去形の was を使います。'),
      phrase('routine-3', 'I have a lot to do today.', '今日はやることがたくさんあります。', 'I have a lot to do today, so I’ll stay home.', '今日はやることがたくさんあるので、家にいます。', 'a lot to do は「やることが多い」という意味です。', ['I have lots to do today.']),
      phrase('routine-4', 'I’m going home now.', '今から家に帰ります。', 'I’m going home now. See you tomorrow!', '今から家に帰ります。また明日！', 'home はこの場合、副詞なので go to home ではなく go home と言います。'),
      phrase('routine-5', 'What are you doing tonight?', '今夜は何をする予定？', 'What are you doing tonight? Are you free?', '今夜は何をする予定？空いている？', '現在進行形は、近い将来の予定にも使えます。', ['What are you going to do tonight?']),
    ],
  },
  {
    id: 'food-and-shopping', level: 'A1', title: 'Eating out and shopping', subtitle: 'Ask for food, sizes and simple changes politely.',
    phrases: [
      phrase('food-1', 'Could I see the menu, please?', 'メニューを見せていただけますか？', 'Could I see the menu, please? Thank you.', 'メニューを見せていただけますか？ありがとうございます。', 'Could I …? は、自分が何かをしてもよいか丁寧に聞く表現です。', ['Can I see the menu, please?', 'May I see the menu, please?']),
      phrase('food-2', 'Is this spicy?', 'これは辛いですか？', 'Is this spicy? I don’t eat much spicy food.', 'これは辛いですか？辛いものはあまり食べません。', 'spicy は「香辛料などで辛い」。hot は温度が高い意味にもなるので、spicy が便利です。'),
      phrase('food-3', 'Without onions, please.', '玉ねぎ抜きでお願いします。', 'A sandwich without onions, please.', '玉ねぎ抜きのサンドイッチをお願いします。', 'without + 名詞で「〜なしで」を表します。', ['No onions, please.']),
      phrase('food-4', 'Do you have this in a smaller size?', 'これのもう少し小さいサイズはありますか？', 'Do you have this in a smaller size? This one is too big.', 'これのもう少し小さいサイズはありますか？これは大きすぎます。', 'in a smaller size は「より小さいサイズで」。smaller は small の比較級です。', ['Do you have a smaller size?']),
      phrase('food-5', 'Could I have the bill, please?', 'お会計をお願いします。', 'Could I have the bill, please? We’re ready to go.', 'お会計をお願いします。もう出る準備ができています。', 'イギリス英語では bill、アメリカ英語では check もよく使います。', ['Can I have the bill, please?', 'Could I have the check, please?', 'Can I have the check, please?']),
    ],
  },
  {
    id: 'feelings-opinions', level: 'A2', title: 'Sharing feelings and opinions', subtitle: 'Explain how you feel and disagree gently.',
    phrases: [
      phrase('feel-1', 'I’m looking forward to seeing you.', '会えるのを楽しみにしています。', 'I’m looking forward to seeing you this weekend.', '今週末に会えるのを楽しみにしています。', 'look forward to の to は前置詞なので、動詞は seeing のように -ing 形にします。', ['I look forward to seeing you.']),
      phrase('feel-2', 'I’m a little worried about it.', 'そのことが少し心配です。', 'I’m a little worried about it, but I’ll try.', '少し心配ですが、やってみます。', 'worried about + 名詞で「〜を心配している」。自分の気持ちには worried を使います。', ['I’m a bit worried about it.']),
      phrase('feel-3', 'That makes sense.', 'なるほど、納得できます。', 'Oh, that makes sense. Thanks for explaining!', 'ああ、なるほど。説明してくれてありがとう！', 'make sense は「意味が通る、納得できる」。相手の説明を理解した時に自然です。', ['That makes perfect sense.']),
      phrase('feel-4', 'I see your point, but I don’t see it that way.', '言いたいことは分かるけど、私は違う考えです。', 'I see your point, but I don’t see it that way.', '言いたいことは分かるけど、このことについて私は違う考えです。', 'I see your point. と先に相手の考えを受け止めると、意見の違いを柔らかく伝えられます。'),
      phrase('feel-5', 'I’m glad you told me.', '話してくれてうれしいです。', 'I’m glad you told me how you feel.', '気持ちを話してくれてうれしいです。', 'be glad + 文で「〜してくれてうれしい」。told は tell の過去形です。', ['I’m happy you told me.']),
    ],
  },
  {
    id: 'messages-and-calls', level: 'A2', title: 'Messages and phone calls', subtitle: 'Handle delays, bad connections and follow-ups.',
    phrases: [
      phrase('call-1', 'Sorry I missed your call.', '電話に出られなくてごめんね。', 'Sorry I missed your call. I was in class.', '電話に出られなくてごめんね。授業中でした。', 'miss a call は「電話に出られない」という意味。miss someone とは違います。', ['I’m sorry I missed your call.']),
      phrase('call-2', 'Can you hear me clearly?', '私の声ははっきり聞こえますか？', 'Can you hear me clearly now?', '今は私の声がはっきり聞こえますか？', 'clearly は hear を説明する副詞。通信状態を確認するときに使えます。'),
      phrase('call-3', 'The connection keeps cutting out.', '接続が何度も途切れます。', 'The connection keeps cutting out. Shall we try again?', '接続が何度も途切れます。もう一度試しましょうか？', 'keep + 動詞の -ing 形は「繰り返し〜する」。cut out は音声などが途切れることです。'),
      phrase('call-4', 'I’ll get back to you later.', '後でまた連絡します。', 'I’ll get back to you later when I’ve checked.', '確認してから後でまた連絡します。', 'get back to someone は「返事をする、改めて連絡する」という意味です。'),
      phrase('call-5', 'Thanks for letting me know.', '知らせてくれてありがとう。', 'Thanks for letting me know about the change.', '変更について知らせてくれてありがとう。', 'Thanks for + -ing で感謝を伝えます。let me know は「私に知らせる」です。', ['Thank you for letting me know.']),
    ],
  },
];
