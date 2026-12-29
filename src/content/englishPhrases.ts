export type Phrase={id:string;en:string;ja:string;example:string;exampleJa:string;tip:string};
export type PhrasePack={id:string;level:'A1'|'A2'|'B1';title:string;subtitle:string;phrases:Phrase[]};
const p=(id:string,en:string,ja:string,example:string,exampleJa:string,tip:string):Phrase=>({id,en,ja,example,exampleJa,tip});
// Original examples. Level labels are approximate guides, not certification.
export const englishPacks:PhrasePack[]=[
{id:'daily',level:'A1',title:'毎日の英会話',subtitle:'あいさつ・気持ち・日常のひとこと',phrases:[
p('daily-1','How was your day?','今日はどうだった？','Hi! How was your day?','こんにちは！今日はどうだった？','過去の一日について聞くときは was を使います。'),
p('daily-2','I’m doing well.','元気だよ。','I’m doing well, thanks.','元気だよ、ありがとう。','How are you? への自然な返事です。'),
p('daily-3','See you later.','またあとでね。','I have to go. See you later!','もう行かなくちゃ。またあとでね！','別れ際のカジュアルな表現です。'),
p('daily-4','I’m a little tired.','少し疲れている。','I’m a little tired today.','今日は少し疲れている。','a little は「少し」という意味です。'),
p('daily-5','That sounds fun.','楽しそうだね。','A picnic? That sounds fun.','ピクニック？楽しそうだね。','sounds + 形容詞で、聞いた話への感想を伝えます。'),
p('daily-6','Take your time.','ゆっくりでいいよ。','No rush. Take your time.','急がなくていいよ。ゆっくりでいいよ。','相手を安心させる表現です。'),
p('daily-7','Let me know.','教えてね。','Let me know when you arrive.','着いたら教えてね。','let me know は「私に知らせる」という意味です。'),
p('daily-8','I’m looking forward to it.','楽しみにしているよ。','Thanks for inviting me. I’m looking forward to it.','誘ってくれてありがとう。楽しみにしているよ。','look forward to + 名詞／動名詞で使います。'),
p('daily-9','Don’t worry.','心配しないで。','Don’t worry. I can help.','心配しないで。手伝えるよ。','Don’t + 動詞の原形で「〜しないで」。'),
p('daily-10','Have a good night.','よい夜を。','Goodbye. Have a good night.','じゃあね。よい夜を。','夜の別れ際に使えます。寝る直前なら Good night. も自然です。')
]},
{id:'plans',level:'A2',title:'予定を立てよう',subtitle:'誘う・待ち合わせ・予定変更',phrases:[
p('plans-1','Are you free tomorrow?','明日は空いている？','Are you free tomorrow afternoon?','明日の午後は空いている？','free はここでは「予定がない」。'),
p('plans-2','What time works for you?','何時なら都合がいい？','I’m flexible. What time works for you?','何時でも大丈夫。何時なら都合がいい？','work for someone は「人にとって都合がよい」。'),
p('plans-3','Shall we meet at six?','6時に会おうか？','Shall we meet at six near the station?','駅の近くで6時に会おうか？','Shall we + 動詞の原形で提案します。'),
p('plans-4','I’m running late.','遅れそう。','Sorry, I’m running late.','ごめん、遅れそう。','run late は予定より遅れていること。'),
p('plans-5','Can we reschedule?','予定を変更できる？','Something came up. Can we reschedule?','急用ができた。予定を変更できる？','reschedule は予定の日時を変えることです。'),
p('plans-6','I’ll be there soon.','もうすぐ着くよ。','I’m on the train. I’ll be there soon.','電車に乗ってる。もうすぐ着くよ。','I’ll は I will の短縮形です。'),
p('plans-7','How about this weekend?','今週末はどう？','I’m busy on Friday. How about this weekend?','金曜は忙しい。今週末はどう？','How about + 名詞／動名詞で別の案を出せます。'),
p('plans-8','That works for me.','それで大丈夫だよ。','Seven? That works for me.','7時？それで大丈夫だよ。','予定や提案への自然な同意です。'),
p('plans-9','I haven’t decided yet.','まだ決めていない。','I haven’t decided yet where to eat.','どこで食べるかまだ決めていない。','haven’t + 過去分詞は現在までの未完了を表せます。'),
p('plans-10','I’ll get back to you.','あとで返事するね。','Let me check my schedule. I’ll get back to you.','予定を確認するね。あとで返事するよ。','すぐに答えられないときに便利な表現です。')
]},
{id:'conversation',level:'B1',title:'会話をもっと自然に',subtitle:'聞き返す・意見を伝える・会話を続ける',phrases:[
p('talk-1','Could you say that again?','もう一度言ってもらえますか？','Sorry, could you say that again?','すみません、もう一度言ってもらえますか？','Could you は丁寧なお願いです。'),
p('talk-2','What do you mean by that?','それはどういう意味？','I’m not sure. What do you mean by that?','よく分からない。それはどういう意味？','優しい口調で聞くと、確認する表現になります。'),
p('talk-3','That makes sense.','なるほど、納得できる。','Oh, that makes sense now.','ああ、今は納得できた。','説明や理由が理解できたときに使います。'),
p('talk-4','I see what you mean.','言いたいことは分かるよ。','I see what you mean, but I have a question.','言いたいことは分かるけど、質問があるよ。','相手の考えを理解したと伝えます。同意とは限りません。'),
p('talk-5','It depends on the situation.','状況によるね。','It depends on the situation, of course.','もちろん、状況によるね。','depend on + 名詞で何かによって変わることを表します。'),
p('talk-6','To be honest,','正直に言うと、','To be honest, I was a little nervous.','正直に言うと、少し緊張していた。','自分の気持ちや本音を柔らかく伝える前置きです。'),
p('talk-7','I’m not sure about that.','それについては確信がない。','I’m not sure about that. Let’s check.','それについては確信がない。確認しよう。','即答や強い否定を避けたいときに使えます。'),
p('talk-8','As far as I know,','私の知る限りでは、','As far as I know, the store is open.','私の知る限りでは、その店は開いている。','情報が確実ではないとき、知っている範囲を示します。'),
p('talk-9','I didn’t catch the last part.','最後の部分が聞き取れなかった。','Sorry, I didn’t catch the last part.','ごめん、最後の部分が聞き取れなかった。','catch は「聞き取る・理解する」という意味にもなります。'),
p('talk-10','Could you give me an example?','例を挙げてもらえますか？','Could you give me an example of that?','その例を挙げてもらえますか？','give someone an example は「人に例を示す」。')
]}
];
