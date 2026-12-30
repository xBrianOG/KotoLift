import {guidedExpansion} from './englishGuidedExpansion';
import type { Phrase } from './englishPhrases';

export type PathLevel = 'A1' | 'A2' | 'B1';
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

  {
    id: "at-home", level: "A1", title: "At home", subtitle: "Talk about everyday chores and things you need.",
    phrases: [
      phrase("at-home-1", "I’m making dinner.", "夕食を作っています。", "I’m making dinner. It’ll be ready soon.", "夕食を作っています。もうすぐできます。", "make dinner は「夕食を作る」。今していることは be + -ing で表します。", ["I’m cooking dinner."]),
      phrase("at-home-2", "Can you open the window?", "窓を開けてくれる？", "It’s warm in here. Can you open the window?", "ここは暖かいね。窓を開けてくれる？", "Can you + 動詞の原形で、身近な人に頼めます。", ["Could you open the window?"]),
      phrase("at-home-3", "I need to do the laundry.", "洗濯をしなければなりません。", "I need to do the laundry before lunch.", "お昼ご飯の前に洗濯をしなければなりません。", "do the laundry は「洗濯する」。need to は必要なことを表します。", ["I have to do the laundry."]),
      phrase("at-home-4", "Where did you put the keys?", "鍵をどこに置いたの？", "Where did you put the keys? I can’t find them.", "鍵をどこに置いたの？見つからないよ。", "did の後は原形 put。keys は複数形なので them で受けます。"),
      phrase("at-home-5", "We’re out of milk.", "牛乳がなくなりました。", "We’re out of milk. I’ll buy some later.", "牛乳がなくなりました。後で買ってきます。", "be out of + 名詞で「〜を切らしている」。", ["We have no milk left.", "We’ve run out of milk.", "We have run out of milk."]),
    ],
  },
  {
    id: "family-friends", level: "A1", title: "Family and friends", subtitle: "Introduce people and talk about time together.",
    phrases: [
      phrase("family-friends-1", "This is my older sister.", "こちらは私の姉です。", "This is my older sister, Yuki.", "こちらは私の姉のユキです。", "This is … は人を紹介する定番表現。older sister は姉、younger sister は妹です。", ["This is my big sister."]),
      phrase("family-friends-2", "How is your family?", "ご家族はお元気ですか？", "How is your family? I hope everyone is well.", "ご家族はお元気ですか？皆さん、お元気だといいです。", "How is …? は人の様子を聞きます。family を一つの集団として扱うと is を使います。", ["How are your family?", "How’s your family?"]),
      phrase("family-friends-3", "Do you want to come with us?", "私たちと一緒に来ない？", "We’re going to the park. Do you want to come with us?", "公園に行くよ。一緒に来ない？", "come with + 人は「〜と一緒に来る」。want to は希望を表します。", ["Would you like to come with us?"]),
      phrase("family-friends-4", "I had a great time.", "とても楽しかったです。", "Thanks for today. I had a great time.", "今日はありがとう。とても楽しかったです。", "have a great time は「楽しい時間を過ごす」。過去形は had です。", ["I had a wonderful time.", "I had a really good time."]),
      phrase("family-friends-5", "Say hello to your parents for me.", "ご両親によろしく伝えてね。", "Say hello to your parents for me. See you soon!", "ご両親によろしく伝えてね。またね！", "say hello to + 人 + for me で、自分の代わりにあいさつを伝えてもらいます。", ["Please say hello to your parents for me."]),
    ],
  },
  {
    id: "getting-around", level: "A1", title: "Getting around town", subtitle: "Ask about buses, trains and walking directions.",
    phrases: [
      phrase("getting-around-1", "Which bus goes to the city center?", "どのバスが街の中心部に行きますか？", "Excuse me, which bus goes to the city center?", "すみません、どのバスが街の中心部に行きますか？", "Which bus は主語なので、その後に goes を直接続けます。centre は英式のつづりです。", ["Which bus goes to the city centre?"]),
      phrase("getting-around-2", "Is it far from here?", "ここから遠いですか？", "I’m looking for the museum. Is it far from here?", "博物館を探しているのですが、ここから遠いですか？", "far from は「〜から遠い」。from here は「ここから」です。", ["Is it a long way from here?"]),
      phrase("getting-around-3", "Turn left at the next corner.", "次の角を左に曲がってください。", "Go straight, then turn left at the next corner.", "まっすぐ進んで、それから次の角を左に曲がってください。", "turn left/right は左・右に曲がる。角などの地点には at を使います。", ["Take a left at the next corner."]),
      phrase("getting-around-4", "What time does the train leave?", "電車は何時に出発しますか？", "What time does the train leave? I need to check my ticket.", "電車は何時に出発しますか？切符を確認しないと。", "時刻表の予定は現在形で表せます。does の後は原形 leave を使います。", ["When does the train leave?"]),
      phrase("getting-around-5", "I’d like a ticket to the airport.", "空港までの切符をお願いします。", "I’d like a ticket to the airport, please.", "空港までの切符をお願いします。", "a ticket to + 行き先で「〜までの切符」。I’d like は丁寧な注文です。", ["I would like a ticket to the airport.", "I’d like a ticket to the airport, please.", "Can I have a ticket to the airport?"]),
    ],
  },
  {
    id: "weather-clothes", level: "A1", title: "Weather and clothes", subtitle: "Describe the weather and choose what to wear.",
    phrases: [
      phrase("weather-clothes-1", "It’s raining outside.", "外は雨が降っています。", "It’s raining outside. Take an umbrella.", "外は雨が降っています。傘を持っていってね。", "天気の文では it を主語にします。raining は今降っている雨です。", ["It is raining outside."]),
      phrase("weather-clothes-2", "It’s colder than yesterday.", "昨日より寒いです。", "It’s colder than yesterday, so wear a coat.", "昨日より寒いので、コートを着てね。", "colder than … で「〜より寒い」。than の後に比べる対象を置きます。", ["It is colder than yesterday."]),
      phrase("weather-clothes-3", "Do I need a jacket?", "上着は必要ですか？", "Do I need a jacket, or is a sweater enough?", "上着は必要ですか？それともセーターで十分ですか？", "Do I need …? は自分に必要かを尋ねる表現です。", ["Do I need to wear a jacket?"]),
      phrase("weather-clothes-4", "It’s going to be sunny tomorrow.", "明日は晴れそうです。", "The weather forecast says it’s going to be sunny tomorrow.", "天気予報では明日は晴れそうです。", "be going to は予想される未来にも使います。", ["It is going to be sunny tomorrow.", "It will be sunny tomorrow.", "It’ll be sunny tomorrow."]),
      phrase("weather-clothes-5", "These shoes are comfortable.", "この靴は履き心地がいいです。", "These shoes are comfortable. I can walk all day in them.", "この靴は履き心地がいいです。一日中歩けます。", "shoes は複数形。these と are を使います。comfortable は「快適な」です。", ["These shoes feel comfortable."]),
    ],
  },
  {
    id: "school-work", level: "A1", title: "School and work", subtitle: "Talk about your schedule, tasks and breaks.",
    phrases: [
      phrase("school-work-1", "I have class at nine.", "9時から授業があります。", "I have class at nine, so I need to leave soon.", "9時から授業があるので、もうすぐ出なければなりません。", "時刻には at。have class は授業があるという意味です。", ["I have a class at nine.", "My class starts at nine.", "I have class at 9."]),
      phrase("school-work-2", "What time do you finish work?", "仕事は何時に終わりますか？", "What time do you finish work today?", "今日は仕事は何時に終わりますか？", "finish work は仕事が終わることです。What time do you …? の語順を覚えましょう。", ["What time do you get off work?", "When do you finish work?"]),
      phrase("school-work-3", "I’m working on a new project.", "新しいプロジェクトに取り組んでいます。", "I’m working on a new project with my team.", "チームと新しいプロジェクトに取り組んでいます。", "work on + 名詞で「〜に取り組む」。work at は勤務先などに使います。"),
      phrase("school-work-4", "Let’s take a short break.", "少し休憩しましょう。", "We’ve been studying for an hour. Let’s take a short break.", "1時間勉強しているね。少し休憩しましょう。", "take a break は「休憩する」。Let’s で一緒に行うことを提案します。", ["Let’s have a short break.", "Let’s take a little break."]),
      phrase("school-work-5", "Can I ask you a question?", "質問してもいいですか？", "Can I ask you a question about this exercise?", "この練習問題について質問してもいいですか？", "ask + 人 + 質問で「人に質問する」。ask a question もセットで覚えましょう。", ["May I ask you a question?", "Could I ask you a question?"]),
    ],
  },
  {
    id: "health-help", level: "A1", title: "Feeling unwell", subtitle: "Explain simple symptoms and ask for help.",
    phrases: [
      phrase("health-help-1", "I don’t feel well.", "体調がよくありません。", "I don’t feel well, so I’m going to rest.", "体調がよくないので、休みます。", "feel well は体調がよいという意味。否定は don’t feel well です。", ["I’m not feeling well.", "I feel unwell."]),
      phrase("health-help-2", "I have a headache.", "頭が痛いです。", "I have a headache today.", "今日は頭が痛いです。", "頭痛は a headache。have + 症状で説明できます。", ["My head hurts."]),
      phrase("health-help-3", "Where is the nearest pharmacy?", "一番近い薬局はどこですか？", "Excuse me, where is the nearest pharmacy?", "すみません、一番近い薬局はどこですか？", "nearest は near の最上級で「一番近い」。the nearest + 名詞で使います。", ["Where’s the nearest pharmacy?"]),
      phrase("health-help-4", "I need to see a doctor.", "医師に診てもらう必要があります。", "I need to see a doctor. Is there a clinic nearby?", "医師に診てもらう必要があります。近くに診療所はありますか？", "see a doctor は「医師に診てもらう」。診察が必要なときの表現です。", ["I need to go to the doctor."]),
      phrase("health-help-5", "I hope you feel better soon.", "早くよくなるといいね。", "I hope you feel better soon. Take care.", "早くよくなるといいね。お大事に。", "I hope + 文で願いを伝えます。feel better は体調がよくなることです。", ["I hope you get well soon.", "Get well soon."]),
    ],
  },
  {
    id: "staying-in-touch", level: "A2", title: "Staying close across distance", subtitle: "Share everyday moments and make time to connect.",
    phrases: [
      phrase("staying-in-touch-1", "I wish you were here.", "あなたがここにいてくれたらいいのに。", "The view is beautiful. I wish you were here.", "景色がきれいだよ。あなたがここにいてくれたらいいのに。", "I wish + 過去形は現実とは違う現在の願い。were は仮定の表現です。"),
      phrase("staying-in-touch-2", "What have you been up to lately?", "最近は何をして過ごしているの？", "We haven’t talked much this week. What have you been up to lately?", "今週はあまり話せていないね。最近は何をして過ごしているの？", "be up to はここでは「何をしているか」という日常表現です。", ["What have you been doing lately?", "What have you been up to recently?"]),
      phrase("staying-in-touch-3", "I’ll make time for you.", "あなたのために時間を作るね。", "This week is busy, but I’ll make time for you.", "今週は忙しいけど、あなたのために時間を作るね。", "make time for + 人・物で「〜のために時間を作る」。find time for も似た表現です。", ["I’ll find time for you."]),
      phrase("staying-in-touch-4", "Let me know when you get home.", "家に着いたら連絡してね。", "Let me know when you get home safely.", "無事に家に着いたら連絡してね。", "when の後は未来のことでも現在形 get を使います。", ["Please let me know when you get home.", "Tell me when you get home."]),
      phrase("staying-in-touch-5", "It means a lot to me.", "私にとってとても大切なことです。", "Thanks for making time for me. It means a lot to me.", "時間を作ってくれてありがとう。私にとってとても大切なことです。", "mean a lot to + 人は「〜にとって大きな意味がある」。感謝の気持ちも伝えられます。", ["That means a lot to me."]),
    ],
  },
  {
    id: "travel-problems", level: "A2", title: "Travel problems and solutions", subtitle: "Explain delays and ask staff for practical help.",
    phrases: [
      phrase("travel-problems-1", "My flight has been delayed.", "飛行機が遅れています。", "My flight has been delayed by two hours.", "飛行機が2時間遅れています。", "has been delayed は「遅れた状態にある」。by + 時間で遅れの長さを表します。", ["My flight is delayed."]),
      phrase("travel-problems-2", "I think I’ve lost my ticket.", "切符をなくしたみたいです。", "I think I’ve lost my ticket. Can you help me?", "切符をなくしたみたいです。手伝っていただけますか？", "I think + 文で確信がないことを柔らかく伝えます。lost は lose の過去分詞です。", ["I think I lost my ticket."]),
      phrase("travel-problems-3", "Is there another way to get there?", "そこへ行く別の方法はありますか？", "The train isn’t running. Is there another way to get there?", "電車が運行していません。そこへ行く別の方法はありますか？", "another way to + 動詞で「〜する別の方法」。get there は到着することです。", ["Is there another way of getting there?"]),
      phrase("travel-problems-4", "Where can I pick up my luggage?", "荷物はどこで受け取れますか？", "Where can I pick up my luggage after landing?", "到着後、荷物はどこで受け取れますか？", "pick up は受け取りに行くこと。luggage は不可算名詞です。", ["Where can I collect my luggage?", "Where can I pick up my baggage?"]),
      phrase("travel-problems-5", "Could you show me on the map?", "地図で示していただけますか？", "I’m not sure where we are. Could you show me on the map?", "今どこにいるのかよく分かりません。地図で示していただけますか？", "show + 人 + 物は「人に物を見せる」。地図上では on the map を使います。", ["Can you show me on the map?"]),
    ],
  },
  {
    id: "appointments-services", level: "A2", title: "Appointments and services", subtitle: "Book a service, explain your availability and reschedule politely.",
    phrases: [
      phrase("appointments-services-1", "I’d like to make an appointment.", "予約を取りたいです。", "I’d like to make an appointment for next week.", "来週の予約を取りたいです。", "make an appointment は「予約を取る」。I’d like to は丁寧な希望を表します。", ["I would like to make an appointment.", "I’d like to book an appointment.", "I would like to book an appointment."]),
      phrase("appointments-services-2", "Do you have any openings tomorrow?", "明日空いている時間はありますか？", "Do you have any openings tomorrow afternoon?", "明日の午後に空いている時間はありますか？", "openings は空いている予約枠。any は疑問文でよく使います。", ["Do you have any availability tomorrow?", "Are there any available appointments tomorrow?"]),
      phrase("appointments-services-3", "Could I reschedule my appointment?", "予約の日時を変更していただけますか？", "Something came up. Could I reschedule my appointment?", "急用ができました。予約の日時を変更していただけますか？", "reschedule は予定の日時を変更することです。cancel は取り消す意味です。", ["Can I reschedule my appointment?", "Could I change my appointment?"]),
      phrase("appointments-services-4", "How long will it take?", "どのくらい時間がかかりますか？", "How long will it take to fix my phone?", "携帯電話を直すのにどのくらい時間がかかりますか？", "時間の長さを聞くには How long。take は時間がかかるという意味です。", ["How much time will it take?"]),
      phrase("appointments-services-5", "Could you send me a confirmation?", "確認の連絡を送っていただけますか？", "Could you send me a confirmation by email?", "メールで確認の連絡を送っていただけますか？", "confirmation は確認や予約の確定を知らせるもの。send me は私に送ることです。", ["Can you send me a confirmation?"]),
    ],
  },
  {
    id: "telling-stories", level: "A2", title: "Telling a short story", subtitle: "Describe what happened and how it turned out.",
    phrases: [
      phrase("telling-stories-1", "I was waiting when it started raining.", "待っていたら雨が降り始めました。", "I was waiting for my friend when it started raining.", "友達を待っていたら雨が降り始めました。", "was + -ing は過去の途中の動作。when + 過去形で起きた出来事をつなぎます。", ["I was waiting when it began to rain."]),
      phrase("telling-stories-2", "At first, I didn’t know what to do.", "最初はどうすればいいか分かりませんでした。", "At first, I didn’t know what to do, but then I called a friend.", "最初はどうすればいいか分かりませんでしたが、それから友達に電話しました。", "at first は最初の状態、but then はその後の変化を表します。"),
      phrase("telling-stories-3", "Luckily, everything went well.", "幸い、すべてうまくいきました。", "Luckily, everything went well at the interview.", "幸い、面接はすべてうまくいきました。", "luckily は「幸いにも」、go well はうまくいくこと。went は go の過去形です。", ["Fortunately, everything went well."]),
      phrase("telling-stories-4", "It turned out to be easier than I expected.", "思っていたより簡単でした。", "The test turned out to be easier than I expected.", "試験は思っていたより簡単でした。", "turn out to be … は結果として〜だと分かること。than I expected で予想と比べます。", ["It was easier than I expected.", "It turned out to be easier than I thought."]),
      phrase("telling-stories-5", "That’s why I was late.", "だから遅れたんです。", "I missed the bus. That’s why I was late.", "バスに乗り遅れました。だから遅れたんです。", "That’s why + 文で、前に述べたことが理由だと説明します。", ["That is why I was late."]),
    ],
  },
  {
    id: "making-choices", level: "A2", title: "Making everyday choices", subtitle: "Compare options and express your preferences clearly.",
    phrases: [
      phrase("making-choices-1", "I’d rather stay in tonight.", "今夜は外出せず家にいたいです。", "I’m tired. I’d rather stay in tonight.", "疲れています。今夜は家にいたいです。", "would rather + 動詞の原形で「むしろ〜したい」。stay in は外出しないことです。", ["I would rather stay in tonight.", "I’d rather stay home tonight.", "I would rather stay home tonight."]),
      phrase("making-choices-2", "Which do you prefer, tea or coffee?", "紅茶とコーヒーならどちらが好きですか？", "Which do you prefer, tea or coffee in the morning?", "朝は紅茶とコーヒーならどちらが好きですか？", "prefer は二つ以上を比べて「どちらを好むか」を伝える動詞です。", ["Do you prefer tea or coffee?", "Which do you like better, tea or coffee?"]),
      phrase("making-choices-3", "It depends on the price.", "値段によります。", "I might buy it. It depends on the price.", "買うかもしれません。値段によります。", "depend on + 名詞で「〜次第である」。depends は三人称単数の形です。", ["That depends on the price."]),
      phrase("making-choices-4", "Either option is fine with me.", "どちらの選択肢でも私は大丈夫です。", "We can go by bus or train. Either option is fine with me.", "バスでも電車でも行けるね。どちらでも私は大丈夫です。", "either + 単数名詞は二つのうちどちらでも。fine with me は自分が同意できることです。", ["Either is fine with me.", "Either one is fine with me.", "Both options are fine with me."]),
      phrase("making-choices-5", "Neither of them is what I’m looking for.", "どちらも私が探しているものではありません。", "Thanks for showing me both. Neither of them is what I’m looking for.", "両方を見せてくれてありがとう。どちらも私が探しているものではありません。", "neither of them は「二つのうちどちらも〜ない」。looking for は探していることです。", ["Neither one is what I’m looking for.", "Neither is what I’m looking for."]),
    ],
  },
  {
    id: "support-and-boundaries", level: "A2", title: "Kind requests and boundaries", subtitle: "Offer support, say no politely and communicate needs.",
    phrases: [
      phrase("support-and-boundaries-1", "Is there anything I can do to help?", "何か私にできることはありますか？", "You look stressed. Is there anything I can do to help?", "ストレスがたまっているみたいだね。何か私にできることはある？", "anything I can do は「私にできること」。to help は助ける目的を表します。", ["Can I do anything to help?", "Is there anything I can do for you?"]),
      phrase("support-and-boundaries-2", "I’m sorry, but I can’t make it today.", "ごめんなさい、今日は行けません。", "I’m sorry, but I can’t make it today. Can we meet tomorrow instead?", "ごめんなさい、今日は行けません。代わりに明日会えますか？", "make it はここでは予定の場所に行けること。can’t make it は都合がつかないことです。", ["Sorry, but I can’t make it today.", "I’m sorry I can’t make it today."]),
      phrase("support-and-boundaries-3", "Would you mind giving me a minute?", "少し時間をもらってもいいですか？", "Would you mind giving me a minute? I need to think.", "少し時間をもらってもいいですか？考える必要があります。", "Would you mind + -ing? は丁寧な依頼。give me a minute は少し待ってもらうことです。", ["Could you give me a minute?", "Can you give me a minute?"]),
      phrase("support-and-boundaries-4", "I need some time to myself.", "一人で過ごす時間が少し必要です。", "I’m not upset with you. I just need some time to myself.", "あなたに怒っているわけじゃないよ。ただ一人で過ごす時間が少し必要なんだ。", "time to myself は自分だけの時間。相手を責めずに自分に必要なことを説明できます。", ["I need a little time to myself.", "I need some time alone."]),
      phrase("support-and-boundaries-5", "I appreciate your patience.", "辛抱強く待ってくれてありがとう。", "I’m still learning. I appreciate your patience.", "まだ勉強中です。辛抱強く待ってくれてありがとう。", "appreciate + 名詞で「〜に感謝する」。patience は忍耐や辛抱強さです。", ["Thank you for your patience.", "Thanks for your patience."]),
    ],
  },
  ...guidedExpansion,
];
