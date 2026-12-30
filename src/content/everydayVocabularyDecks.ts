/** Independently authored, practical situational vocabulary for Japanese learners of English.
 * Each line contains a headword, its context-specific Japanese meaning, a natural example,
 * the Japanese translation, and one usage note. IDs are stable and independent of ordering.
 */
export type EverydayWord={id:string;word:string;meaning:string;example:string;exampleJa:string;tip:string};
export type EverydayDeck={id:string;title:string;titleJa:string;level:'A1–A2'|'A2–B1';items:EverydayWord[]};
const deck=(id:string,title:string,titleJa:string,rows:string):EverydayDeck=>({id,title,titleJa,level:['feelings','relationships','planning','learning','school-work','tech-life','spending','conversation'].includes(id)?'A2–B1':'A1–A2',items:rows.trim().split('\n').map(line=>{
 const [word,meaning,example,exampleJa,tip,...rest]=line.trim().split('|');
 if(!word||!meaning||!example||!exampleJa||!tip||rest.length)throw Error('Invalid original vocabulary row: '+line);
 const slug=word.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 return {id:`ev-${id}-${slug}`,word,meaning,example,exampleJa,tip};
})});

export const everydayVocabularyDecks:EverydayDeck[]=[
 deck('home','Home and chores','家・家事',`
tidy up|片付ける|I need to tidy up before our friends come over.|友達が遊びに来る前に片付けなきゃ。|tidy up は物を整理してきれいにすること。掃除全般は clean。
do the laundry|洗濯する|I'll do the laundry this evening.|今晩洗濯するね。|laundry は洗濯物や洗濯という作業。do と一緒に覚えよう。
hang out the washing|洗濯物を干す|Can you hang out the washing while I cook?|私が料理している間に洗濯物を干してくれる？|washing はここでは洗濯物。hang out は干して外に出す意味。
fold|たたむ|Could you fold these towels?|このタオルをたたんでくれる？|fold clothes や fold a towel のように使う。
sweep|ほうきで掃く|I'll sweep the kitchen floor.|台所の床を掃くね。|sweep はほうきで掃く。モップをかける場合は mop。
wipe|拭く|Please wipe the table after dinner.|夕食の後にテーブルを拭いてね。|wipe は布などで表面を拭くこと。wipe off は汚れなどを拭き取る。
take out the rubbish|ごみを出す|It's your turn to take out the rubbish.|ごみ出しはあなたの番だよ。|rubbish は主に英式。米式では take out the trash が自然。
make the bed|ベッドを整える|I always make the bed after I wake up.|起きた後はいつもベッドを整える。|make はここでシーツや布団を整える意味。
clutter|散らかった物|There's too much clutter on my desk.|机の上に物が散らかりすぎている。|clutter はごちゃごちゃした物の集まり。不可算名詞。
shelf|棚|Put the books back on the shelf.|本を棚に戻してね。|複数形は shelves。on the shelf で棚の上。
drawer|引き出し|The scissors are in the top drawer.|はさみは一番上の引き出しにあるよ。|in a drawer と言う。wardrobe は衣類を入れる大きな収納。
light bulb|電球|The light bulb in the hallway has burned out.|廊下の電球が切れた。|burn out は電球が切れる場合にも使える。
`),
 deck('cooking','Cooking at home','料理・台所',`
chop|刻む|Chop the onions into small pieces.|玉ねぎを小さく刻んで。|chop はざく切りや細かく切ること。薄く切るなら slice。
slice|薄く切る|Slice the cucumber for the salad.|サラダ用にきゅうりを薄く切って。|slice は薄い一片に切る動詞。a slice of bread はパン一切れ。
stir|かき混ぜる|Stir the soup slowly.|スープをゆっくりかき混ぜて。|液体などをぐるぐる混ぜるときに使う。
pour|注ぐ|Pour some milk into the bowl.|ボウルに牛乳を少し注いで。|pour A into B でAをBに注ぐ。
boil|沸騰させる・ゆでる|Boil the eggs for eight minutes.|卵を8分間ゆでて。|boil water はお湯を沸かす。boil an egg は卵をゆでる。
simmer|弱火で煮る|Let the sauce simmer for ten minutes.|ソースを弱火で10分煮て。|simmer は小さな泡が出る程度の弱い火で煮ること。
grate|すりおろす|Grate some cheese over the pasta.|パスタの上にチーズをすりおろして。|grate cheese や grate ginger のように使う。
peel|皮をむく|Can you peel these potatoes?|このじゃがいもの皮をむいてくれる？|peel は果物や野菜の皮を取り除くこと。
season|味を調える|Season the soup with salt and pepper.|塩こしょうでスープの味を調えて。|season A with B でAにBを加えて味付けする。
leftovers|残り物|We can eat the leftovers for lunch.|昼ごはんは残り物でいいね。|食べ残した料理をまとめて leftovers と複数形で言う。
recipe|レシピ・作り方|This recipe is easy to follow.|このレシピは分かりやすい。|recipe は材料と作り方。receipt は領収書で別の単語。
ripe|熟した|These bananas are ripe enough to eat.|このバナナはもう食べごろだ。|果物などが熟している状態。ready to eat と組み合わせても自然。
`),
 deck('groceries','Grocery shopping','食料品の買い物',`
aisle|売り場の通路|The rice is in aisle five.|お米は5番通路にあります。|aisle は物の間の通路。発音では s を発音しない。
basket|買い物かご|I only need a basket today.|今日は買い物かごだけでいい。|店の買い物かごは shopping basket。
shopping cart|買い物カート|Could you get a shopping cart?|買い物カートを持ってきてくれる？|米式で shopping cart。英式は shopping trolley。
dairy|乳製品|Let's check the dairy section.|乳製品売り場を見よう。|dairy products で牛乳・チーズなど。diary（日記）と語順が違う。
fresh produce|青果・新鮮な野菜や果物|This store has fresh produce.|この店には新鮮な青果がある。|名詞の produce は青果。動詞 produce は生産する。
whole grain|全粒穀物の|I prefer whole grain bread.|全粒穀物のパンのほうが好き。|whole grain bread は穀物を丸ごと使ったパン。
pick up|ついでに買う・取りに行く|I'll pick up some eggs on my way home.|帰りに卵を買ってくるね。|pick up は買い物なら立ち寄って買うという自然な表現。
run out of|〜を切らす|We've run out of coffee.|コーヒーを切らしちゃった。|run out of ＋物。物自体がなくなるなら Coffee ran out.
sell-by date|販売期限|Check the sell-by date on the carton.|パックの販売期限を確認して。|sell-by date は店頭販売の目安。use-by date（消費期限）と混同しない。
reusable|繰り返し使える|I brought a reusable shopping bag.|繰り返し使える買い物袋を持ってきた。|reusable bag のように名詞の前に置ける。
frozen|冷凍の|I bought frozen vegetables.|冷凍野菜を買った。|frozen food は冷凍食品。cold は単に冷たいこと。
fresh|新鮮な|These strawberries look fresh.|このいちご、新鮮そうだね。|look fresh で見た目が新鮮そうだと伝えられる。
`),
 deck('clothing','Clothes and getting ready','服・身支度',`
fit|サイズが合う|These jeans fit me well.|このジーンズはサイズがぴったり。|服のサイズは fit。服が似合うなら suit。
suit|似合う|That color really suits you.|その色、すごく似合うね。|suit 人で色や服がその人に似合う。fit はサイズ。
try on|試着する|Can I try on these shoes?|この靴を試着してもいいですか？|try on ＋服や靴。代名詞なら try them on。
get dressed|服を着る・身支度する|I need to get dressed before seven.|7時までに着替えないと。|get dressed は服を着る動作。be dressed は着ている状態。
take off|脱ぐ|Please take off your shoes here.|ここで靴を脱いでください。|服や靴を脱ぐとき。飛行機が離陸する意味もある。
put on|身に着ける|Put on a jacket before you go out.|出かける前に上着を着てね。|put on は着る動作。wear は着ている状態。
sleeve|袖|The sleeves are too long.|袖が長すぎる。|long sleeves は長袖。片方なら a sleeve。
collar|襟|The collar of my shirt is dirty.|シャツの襟が汚れている。|collar はシャツの襟や動物の首輪。
zip up|ファスナーを閉める|Zip up your coat. It's cold outside.|コートのファスナーを閉めて。外は寒いよ。|zip up ＋服。反対は unzip。
stain|染み・汚れ|There's a stain on my white shirt.|白いシャツに染みがついている。|stain は染みついた汚れ。mud は泥。
wrinkle|しわ|This dress has a few wrinkles.|このワンピースに少ししわがある。|服や肌のしわに使える。動詞 iron はアイロンをかける。
outfit|服装・コーディネート|I love your outfit today.|今日の服装すごく素敵だね。|outfit はその日に着ている服の組み合わせ。
`),
 deck('streets','Around town and directions','街・道案内',`
crosswalk|横断歩道|Use the crosswalk to get across the road.|道路を渡るには横断歩道を使って。|米式 crosswalk、英式 pedestrian crossing。
intersection|交差点|Turn left at the next intersection.|次の交差点で左に曲がって。|at an intersection で交差点の位置を表す。
corner|角|The bakery is just around the corner.|パン屋は角を曲がったすぐ先にある。|around the corner はすぐ近くという比喩にも使う。
sidewalk|歩道|Please walk on the sidewalk.|歩道を歩いてね。|米式 sidewalk、英式 pavement。
across from|〜の向かい側に|The post office is across from the bank.|郵便局は銀行の向かいにある。|across from ＋場所で向かい側。next to は隣。
go straight|まっすぐ進む|Go straight for two blocks.|2区画分まっすぐ進んでください。|道案内の基本表現。straight はまっすぐ。
block|街区・区画|The station is two blocks away.|駅は2区画先にあります。|街の道路に囲まれた区画。米国の道案内でよく使う。
shortcut|近道|I know a shortcut to the station.|駅への近道を知ってるよ。|take a shortcut で近道をする。
get lost|道に迷う|We got lost near the park.|公園の近くで道に迷った。|get lost は迷子になる。過去形 got lost。
crowded|混んでいる|The shopping street is crowded today.|今日は商店街が混んでいる。|be crowded with ＋人・物で混雑の内容を示せる。
pedestrian|歩行者|Cars must stop for pedestrians here.|ここでは車は歩行者のために止まらなければならない。|pedestrian は歩いている人。pedestrian area は歩行者専用区域。
landmark|目印・ランドマーク|Use the tall clock tower as a landmark.|高い時計塔を目印にして。|道案内で分かりやすい建物などを指す。
`),
 deck('body','Body and health','体・体調',`
headache|頭痛|I've had a headache since this morning.|今朝から頭が痛い。|have a headache と言う。head が名詞でも ache と合わせて一語。
stomachache|腹痛|I have a stomachache after lunch.|昼食後、お腹が痛い。|腹痛全般に使う。have a stomachache。
dizzy|めまいがする|I feel dizzy when I stand up.|立ち上がるとめまいがする。|feel dizzy が自然。dizzy は形容詞。
nauseous|吐き気がする|I feel a little nauseous.|少し吐き気がする。|体調を説明する形容詞。sick も文脈によって吐き気を表す。
sore|痛い・ひりひりする|My throat is sore.|喉が痛い。|sore throat は喉の痛み。sore muscles は筋肉痛。
cough|せき|I've had a cough for three days.|3日間せきが続いている。|have a cough でせきが出る。動詞 cough はせきをする。
fever|熱・発熱|She has a fever and needs to rest.|彼女は熱があるので休む必要がある。|have a fever で発熱している。温度一般は temperature。
bruise|あざ|I have a bruise on my knee.|膝にあざがある。|bruise は打撲でできるあざ。傷口は cut など。
swollen|腫れている|My ankle is swollen.|足首が腫れている。|swell の過去分詞が形容詞として使われる。
recover|回復する|I hope you recover soon.|早く回復するといいね。|recover from ＋病気など。get well soon もお見舞いで自然。
exhausted|へとへとに疲れた|I'm exhausted after the long trip.|長旅でへとへとだよ。|very tired より強い疲れを表す。
rest|休息・休むこと|You should get some rest.|少し休んだほうがいいよ。|get some rest は休息をとる自然な表現。
`),
 deck('feelings','Feelings and mood','気持ち・感情',`
relieved|ほっとした|I'm relieved that everything went well.|すべてうまくいってほっとした。|心配事が解決して安心したときに使う。
frustrated|もどかしい・いらいらした|I feel frustrated when I can't explain myself.|自分の言いたいことを説明できないともどかしい。|物事が思い通りにいかず不満を感じる状態。
embarrassed|恥ずかしい|I was embarrassed when I forgot her name.|彼女の名前を忘れて恥ずかしかった。|embarrassed は自分が感じる。embarrassing は恥ずかしい出来事。
confused|混乱した|I'm confused about the directions.|道順がよく分からなくて混乱している。|confused about ＋内容。confusing は分かりにくい物事。
disappointed|がっかりした|I was disappointed with the result.|結果にがっかりした。|disappointed with/in ＋対象。disappointing は期待外れなもの。
grateful|感謝している|I'm grateful for your help.|手伝ってくれて感謝しているよ。|grateful for ＋物事、grateful to ＋人。
proud|誇らしい|I'm proud of you.|あなたのことを誇りに思う。|be proud of ＋人や成果。
jealous|嫉妬している・うらやましい|I felt jealous when I saw their holiday photos.|彼らの旅行の写真を見てうらやましく感じた。|jealous of ＋人・物。文脈によって軽いうらやましさにもなる。
overwhelmed|圧倒されて余裕がない|I feel overwhelmed by all these tasks.|このたくさんの作業に圧倒されている。|by/with ＋原因で負担が大きいことを表せる。
lonely|寂しい|I get lonely when I spend too much time alone.|一人で過ごす時間が長すぎると寂しくなる。|alone は一人の状態、lonely は寂しさという感情。
nervous|緊張している|I'm nervous about tomorrow's interview.|明日の面接が緊張する。|nervous about ＋予定。nervous は怖さや緊張を表す。
comfortable|心地よい・気楽な|I feel comfortable talking with you.|あなたとは気楽に話せる。|comfortable は物理的な快適さのほか、安心してできることにも使う。
`),
 deck('habits','Habits and routines','習慣・日課',`
wake up|目を覚ます|I wake up at six on weekdays.|平日は6時に目を覚ます。|wake up は目覚めること。get up はベッドから起き上がること。
oversleep|寝坊する|I overslept and missed the bus.|寝坊してバスに乗り遅れた。|過去形は overslept。sleep in は意図的に遅くまで寝る場合もある。
get ready|準備をする|Give me ten minutes to get ready.|準備するのに10分ちょうだい。|get ready for ＋予定、get ready to ＋動詞。
head out|出かける|I'm heading out in a few minutes.|数分後に出かけるね。|口語で家や場所を出るときに使う。
commute|通勤する|I commute to work by train.|電車で通勤している。|commute to work/school で日常的な移動。名詞なら my commute。
take a break|休憩する|Let's take a break after this lesson.|このレッスンの後に休憩しよう。|take a short break は短い休憩。
stay up|夜更かしする・起きている|I stayed up until midnight.|夜中の12時まで起きていた。|stay up late で夜更かしする。
fall asleep|眠りにつく|I fell asleep while watching TV.|テレビを見ている間に寝落ちした。|fall asleep は眠りに入ること。sleep は眠っていること。
habit|習慣|Reading before bed is a good habit.|寝る前に読書するのはいい習慣だ。|get into the habit of ＋動名詞で習慣をつける。
stick to|〜を守る・続ける|I want to stick to my study plan.|勉強計画を守って続けたい。|stick to a plan で計画を守る。stick to it もよく使う。
skip|飛ばす・省く|I skipped breakfast this morning.|今朝は朝食を抜いた。|skip breakfast/a lesson で食事や授業を飛ばす。
unwind|くつろぐ・緊張をほぐす|I listen to music to unwind after work.|仕事の後は音楽を聴いてくつろぐ。|一日の終わりに気持ちを落ち着かせるときに自然。
`),
 deck('relationships','Relationships and kindness','人間関係・思いやり',`
get along|仲良くやっていく|I get along well with my coworkers.|同僚とはうまくやっている。|get along with ＋人で仲良く付き合う。
keep in touch|連絡を取り続ける|Let's keep in touch after graduation.|卒業後も連絡を取り合おう。|keep in touch with ＋人。別れ際によく使う。
catch up|近況を話し合う|Let's catch up over coffee.|コーヒーを飲みながら近況を話そう。|久しぶりに会って互いの近況を知ること。
hang out|一緒に過ごす・遊ぶ|We usually hang out on Sundays.|私たちは普段日曜日に遊ぶ。|hang out with friends は友達と気軽に過ごすこと。
look after|世話をする|Could you look after my cat this weekend?|今週末、猫の世話をしてくれる？|look after ＋人や動物。take care of も自然。
cheer up|元気づける・元気になる|I brought flowers to cheer you up.|元気になってほしくて花を持ってきたよ。|cheer someone up で相手を励ます。
count on|頼りにする|You can count on me.|私を頼りにしてね。|count on ＋人で信頼して頼ること。
put up with|〜を我慢する|I don't want to put up with the noise any longer.|もうその騒音を我慢したくない。|put up with ＋不快なことを耐える。support とは違う。
make up|仲直りする|We made up after the argument.|けんかの後、仲直りした。|make up with ＋人。make up a story は作り話をする別の意味。
supportive|支えてくれる・理解のある|My family has been very supportive.|家族はとても支えてくれている。|helpful よりも気持ちや成長を支える意味で使いやすい。
thoughtful|思いやりのある|That was a thoughtful gift.|思いやりのある贈り物だったね。|相手のことを考えて行動する様子を表す。
trust|信頼する|I trust you to make the right decision.|あなたが正しい決断をすると信じている。|trust ＋人、trust someone to do で任せて信頼する。
`),
 deck('planning','Plans and time','予定・時間',`
in advance|事前に|We should book the tickets in advance.|前もって切符を予約したほうがいい。|in advance は必要な時より前に、という副詞句。
on time|時間通りに|The bus arrived on time.|バスは時間通りに到着した。|on time は予定時刻通り。in time は間に合うこと。
in time|間に合って|We arrived in time for the movie.|映画に間に合った。|in time for ＋行事、in time to ＋動詞。
sooner or later|遅かれ早かれ|Sooner or later, we'll need to decide.|遅かれ早かれ、決める必要がある。|いつか必ず起こることを表す自然なフレーズ。
last minute|直前の|There was a last-minute change to our plans.|予定が直前に変わった。|名詞を修飾すると last-minute とハイフンを付けることが多い。
free up|時間・空きを作る|Can you free up an hour tomorrow?|明日1時間空けられる？|free up time で時間を確保する。
set aside|取っておく|I set aside thirty minutes for English every day.|毎日英語のために30分を確保している。|set aside time/money で時間やお金を別に取っておく。
in the meantime|その間に|The food will be ready soon. In the meantime, let's set the table.|料理はもうすぐできるよ。その間に食卓を準備しよう。|待っている間に別のことをするときに使う。
eventually|最終的に・いずれ|We eventually found a place to park.|結局、駐車できる場所を見つけた。|時間や試行を経た結果。finally と近いが焦点は経過の末。
ahead of time|予定より前に|I'll prepare everything ahead of time.|前もって全部準備しておくね。|ahead of time は予定や締め切りより前。
make time for|〜のための時間を作る|I try to make time for exercise.|運動のための時間を作るようにしている。|忙しくても優先して時間を作る意味。
take turns|交代で行う|Let's take turns cooking dinner.|交代で夕食を作ろう。|take turns ＋動名詞、take turns doing で交互に行う。
`),
 deck('learning','Studying and language learning','勉強・語学',`
memorize|暗記する|I want to memorize these ten words.|この10個の単語を暗記したい。|memorize は意識して覚え込む。remember は覚えている・思い出す。
recall|思い出す・呼び起こす|Can you recall the word we learned yesterday?|昨日習った単語を思い出せる？|recall は記憶から取り出すこと。remember よりやや形式的。
look up|調べる|I often look up words in a dictionary.|辞書でよく単語を調べる。|look up a word。代名詞なら look it up。
highlight|目立たせる・マーカーで印を付ける|Highlight the unfamiliar words in the text.|文章で知らない単語にマーカーを引いて。|highlight key points で重要点を強調する。
take notes|メモを取る|I take notes during online lessons.|オンラインレッスン中にメモを取る。|take notes は授業などの内容を記録すること。
figure out|理解する・解決方法を見つける|I finally figured out the grammar rule.|ようやく文法のルールが理解できた。|figure out how/why で考えて分かるという意味。
pronunciation|発音|I want to improve my pronunciation.|発音を上達させたい。|pronunciation は名詞。動詞は pronounce。
fluent|流ちょうな|I'd like to become fluent in English.|英語を流ちょうに話せるようになりたい。|fluent in ＋言語。fluency は名詞。
mistake|間違い|It's normal to make mistakes while learning.|学習中に間違えるのは普通のことだよ。|make a mistake と組み合わせよう。do a mistake とは言わない。
focus|集中する|It's hard to focus when I'm tired.|疲れていると集中するのが難しい。|focus on ＋対象。集中力も focus と言う。
review|復習する・見直す|I'll review the lesson tomorrow.|明日そのレッスンを復習する。|勉強では review a lesson/vocabulary が自然。
improve|上達する・改善する|My listening skills are improving.|リスニング力が上達している。|自動詞・他動詞どちらにも使える。improve my English。
`),
 deck('school-work','School and daily work','学校・毎日の仕事',`
hand in|提出する|Please hand in your assignment on Friday.|金曜日に課題を提出してください。|hand in は物や課題を提出する。hand it in の語順。
assignment|課題・担当の仕事|I finished my writing assignment.|作文の課題を終えた。|学校の課題や仕事で割り当てられた作業に使う。
worksheet|学習プリント|The teacher gave us a grammar worksheet.|先生が文法の学習プリントをくれた。|練習用の用紙を指す。workbook は問題集。
lecture|講義|The lecture starts at nine.|講義は9時に始まる。|大学などで講師が説明する形式の授業。
participate|参加する|Everyone can participate in the discussion.|全員がディスカッションに参加できる。|participate in ＋活動。take part in と同様。
hand over|引き渡す・引き継ぐ|I'll hand over the task to my colleague.|その作業を同僚に引き継ぐ。|hand over A to B でAをBに引き渡す。
workload|仕事量|My workload is heavy this week.|今週は仕事量が多い。|a heavy/light workload で多い・少ない仕事量を表す。
keep track of|〜を把握し続ける|I use a notebook to keep track of my tasks.|仕事を把握するためにノートを使っている。|keep track of ＋情報や進捗で管理・把握する。
follow up|後で確認・対応する|I'll follow up with the supplier tomorrow.|明日仕入れ先に改めて確認します。|follow up with 人 / on 件で追加確認する。
take responsibility|責任を負う|I'll take responsibility for the mistake.|その間違いの責任は私が取る。|take responsibility for ＋行動や結果。
flexible|柔軟な・融通が利く|My working hours are flexible.|勤務時間には融通が利く。|flexible hours で柔軟な勤務時間。
productive|生産的な・充実した|I had a productive morning.|午前中は充実していた。|作業を進めて成果があったときに使う。
`),
 deck('tech-life','Phones and digital life','スマホ・デジタル生活',`
scroll|スクロールする|Scroll down to see the rest of the message.|下にスクロールするとメッセージの続きが見られるよ。|scroll down/up で画面を下・上へ動かす。
tap|軽くタップする|Tap the button to open the menu.|ボタンをタップしてメニューを開いて。|スマホ画面は tap。パソコンのマウスなら click。
swipe|指でスワイプする|Swipe left to see the next photo.|左にスワイプして次の写真を見て。|swipe left/right で指を左右に動かす。
screenshot|スクリーンショット|I'll send you a screenshot of the error.|エラーのスクリーンショットを送るね。|take a screenshot で画面を撮る。
mute|消音にする|Please mute your microphone during the meeting.|会議中はマイクをミュートしてください。|mute/unmute the microphone で消音・解除。
notification|通知|I got a notification from the app.|アプリから通知が来た。|get a notification で通知を受け取る。
charger|充電器|I forgot my phone charger.|スマホの充電器を忘れた。|charger は充電器。charge は充電する動詞。
battery|バッテリー・電池|My battery is almost dead.|バッテリーがもうすぐ切れそう。|almost dead は電池残量がほとんどないという口語。
signal|電波・通信の信号|There's no signal in this room.|この部屋は電波が入らない。|no signal は携帯電話の電波がないときに使える。
log in|ログインする|I can't log in to my account.|アカウントにログインできない。|log in to ＋サービス。名詞 login は一語。
freeze|画面やアプリが固まる|Sometimes the app will freeze when I open a photo.|写真を開くとアプリが固まることがある。|過去形 froze。stop responding も同じ状況に使える。
share your screen|画面共有をする|Can you share your screen for a moment?|少し画面共有してくれる？|share your screen が自然な完成形。画面共有は screen sharing。
`),
 deck('hobbies','Hobbies and leisure','趣味・余暇',`
go hiking|ハイキングに行く|Let's go hiking this weekend.|今週末ハイキングに行こう。|go ＋活動の動名詞。go shopping/swimming も同じ形。
work out|運動する・トレーニングする|I work out three times a week.|週に3回運動している。|work out は体を鍛えること。名詞 workout は一語。
stretch|ストレッチする|Stretch your legs before running.|走る前に脚のストレッチをして。|stretch a muscle で筋肉を伸ばす。
draw|絵を描く|I like to draw in my free time.|暇な時間に絵を描くのが好き。|draw は線などで描く。paint は絵の具で描く。
knit|編み物をする|My grandmother taught me how to knit.|祖母が編み物を教えてくれた。|knit a scarf でマフラーを編む。knitting は趣味の名詞。
plant|植える|We planted tomatoes in the garden.|庭にトマトを植えた。|動詞 plant は植える。名詞は植物。
collect|集める|She likes to collect postcards.|彼女はポストカードを集めるのが好き。|collect stamps など趣味で収集する場合に使う。
listen to|〜を聴く|I listen to podcasts on the train.|電車ではポッドキャストを聴いている。|listen to ＋対象。hear は自然に音が聞こえること。
playlist|再生リスト|I made a playlist for our trip.|旅行用にプレイリストを作った。|make/create a playlist で再生リストを作る。
take photos|写真を撮る|I love to take photos of nature.|自然の写真を撮るのが大好き。|take a photo/picture of ＋対象。
practice|練習する|I practice the piano every evening.|毎晩ピアノを練習する。|米式は practice が名詞・動詞。英式動詞は practise。
challenge|挑戦・難しい課題|Learning to dance is a fun challenge.|ダンスを習うのは楽しい挑戦だ。|a challenge は努力が必要な課題。challenge yourself で自分に挑戦する。
`),
 deck('weather','Weather and seasons','天気・季節',`
humid|湿度が高い・蒸し暑い|It's very humid today.|今日はとても蒸し暑い。|humid は空気に水分が多いこと。hot は気温が高い。
breezy|そよ風がある|It's sunny and breezy at the beach.|ビーチは晴れていてそよ風がある。|breezy は心地よい風があること。windy は風が強い。
chilly|肌寒い|It's getting chilly in the evenings.|夕方は肌寒くなってきた。|chilly は少し寒く感じる状態。cold より軽い。
freezing|凍えるほど寒い|It's freezing outside.|外は凍えるほど寒い。|口語で非常に寒いことを強調できる。
shower|にわか雨|There's a chance of showers this afternoon.|午後はにわか雨の可能性がある。|天気の shower は短時間の雨。浴びるシャワーも同じ単語。
drizzle|霧雨・小雨|It's only a light drizzle.|ほんの小雨だよ。|drizzle は細かい弱い雨。heavy rain は大雨。
thunder|雷鳴|I heard thunder in the distance.|遠くで雷の音が聞こえた。|thunder は音。lightning は雷の光。
puddle|水たまり|Be careful not to step in the puddle.|水たまりを踏まないように気をつけて。|step in a puddle で水たまりに足を入れる。
foggy|霧がかかっている|It was foggy this morning.|今朝は霧がかかっていた。|fog は名詞、foggy は形容詞。
forecast|予報|The forecast says it will rain tomorrow.|予報では明日雨が降るそうだ。|weather forecast で天気予報。
shade|日陰|Let's sit in the shade.|日陰に座ろう。|shade は光を遮った日陰。shadow は影そのもの。
sunrise|日の出|We watched the sunrise from the hill.|丘から日の出を見た。|watch the sunrise は日の出を見る。夕日は sunset。
`),
 deck('spending','Everyday money and bargains','日常のお金・買い物',`
save up|貯める|I'm saving up for a new laptop.|新しいノートパソコンのために貯金している。|save up for ＋目的で特定の目標のために貯める。
pay back|返す・返済する|I'll pay you back tomorrow.|明日お金を返すね。|pay someone back で借りた相手に返済する。
borrow|借りる|Can I borrow your umbrella?|傘を借りてもいい？|borrow A from B でBからAを借りる。lend は貸す側。
lend|貸す|Could you lend me five dollars?|5ドル貸してくれる？|lend someone something で人に物を貸す。borrow と方向が逆。
cost|費用がかかる|How much does this cost?|これはいくらですか？|物が主語の cost。buy は人が主語で購入する。
worth|〜の価値がある|This book is worth reading.|この本は読む価値がある。|be worth ＋名詞・動名詞。worth to read とは通常言わない。
bargain|お買い得品|This coat was a real bargain.|このコートは本当にお買い得だった。|a bargain は価値に対して安い買い物。
change|おつり|Keep the change.|おつりは取っておいてください。|買い物の change はおつり。変更の意味とは文脈で区別。
cash|現金|Do you accept cash?|現金は使えますか？|pay in cash と言う。カードなら pay by card。
split the bill|割り勘にする|Shall we split the bill?|割り勘にしようか？|split the bill は代金を分けて払うこと。
spend|お金・時間を使う|I spend too much on coffee.|コーヒーにお金を使いすぎる。|spend money on ＋物、spend time doing ＋動作。
set a limit|上限を決める|I set a limit on how much I spend each week.|毎週使う金額の上限を決めている。|set a limit on ＋対象で制限する。
`),
 deck('travel-life','Travel situations','旅行中の場面',`
carry-on|機内持ち込み手荷物|My carry-on is under the seat.|機内持ち込み手荷物は座席の下にある。|carry-on bag は機内持ち込み荷物。checked baggage は預け入れ荷物。
passport|パスポート|Please have your passport ready.|パスポートをご用意ください。|have ＋物 ＋ ready で手元に準備しておく。
seatbelt|シートベルト|Fasten your seatbelt, please.|シートベルトをお締めください。|fasten a seatbelt はベルトを締める。
boarding pass|搭乗券|I showed my boarding pass at the gate.|ゲートで搭乗券を見せた。|boarding pass は飛行機に乗るための券。ticket と区別する。
suitcase|スーツケース|My suitcase is heavier than I expected.|スーツケースが思ったより重い。|a suitcase は数えられる。luggage は不可算名詞。
souvenir|お土産・記念品|I bought a souvenir for my sister.|妹にお土産を買った。|souvenir from ＋場所で旅の記念品。
sightseeing|観光|We went sightseeing in the morning.|午前中に観光した。|go sightseeing は観光に出かける。
book ahead|前もって予約する|It's better to book ahead during the holidays.|休暇シーズンは前もって予約したほうがいい。|book ahead は空きがなくなる前に予約すること。
get on|乗る|Get on the bus at the next stop.|次の停留所でバスに乗って。|乗り物がバス・電車なら get on/off。車なら get in/out of。
get off|降りる|We need to get off at the next station.|次の駅で降りないと。|バスや電車から降りるときに使う。
overhead compartment|頭上の荷物入れ|Put your bag in the overhead compartment.|バッグは頭上の荷物入れに入れてください。|飛行機の座席上の収納。overhead bin とも言う。
time difference|時差|The time difference is seven hours.|時差は7時間です。|time difference between A and B で2地点の時差。
`),
 deck('conversation','Natural conversation phrases','自然な会話表現',`
actually|実は・実際は|Actually, I have a different idea.|実は、別の考えがあるんだ。|訂正や補足の前に使える。現在を意味するcurrently とは違う。
by the way|ところで|By the way, how is your sister?|ところで、お姉さんは元気？|話題を少し変えるときの表現。
anyway|とにかく・それはさておき|Anyway, let's get back to the main topic.|とにかく、本題に戻ろう。|話を戻したりまとめたりする。口語で自然。
honestly|正直に言うと|Honestly, I don't know the answer.|正直なところ、答えが分からない。|自分の本音を伝えるときに使う。
sort of|なんとなく・ある程度|I sort of understand what you mean.|言いたいことはなんとなく分かる。|kind of と同様、程度を弱める口語表現。
I mean|つまり・言いたいのは|I mean, we can try again tomorrow.|つまり、明日もう一度やってみればいいんだよ。|説明や言い直しの前に使う。多用しすぎない。
you know|ほら・分かるでしょ|It's difficult, you know.|ほら、難しいことなんだよ。|共通理解を求める会話のつなぎ表現。直訳しない場合が多い。
no worries|大丈夫だよ・気にしないで|No worries, we still have plenty of time.|大丈夫、まだ時間はたっぷりあるよ。|謝罪や感謝への気軽な返事としても使える。
my bad|ごめん、私のミス|My bad! I sent the wrong link.|ごめん！間違ったリンクを送った。|くだけた謝罪。仕事の正式な場では I'm sorry が無難。
fair enough|なるほど・それなら納得|Fair enough. Let's do it your way.|なるほど。じゃあ君のやり方でやろう。|相手の理由や判断を受け入れるときの口語。
never mind|気にしないで・もういいよ|Never mind, I found it.|気にしないで、見つけたよ。|依頼を取り下げるときや問題が解決したときに使う。
makes sense|納得できる・筋が通っている|That makes sense now.|今なら納得できる。|That makes sense は相手の説明を理解したときによく使う。
`),
];

/** Meaning quiz alternatives are all other authored meanings from the same
 * topic. Near-equivalent groups are intentionally excluded: e.g. both
 * "in advance" and "ahead of time" could legitimately mean 事前に.
 */
const nearEquivalentGroups=[
 ['in advance','ahead of time'],
 ['free up','set aside','make time for'],
 ['get dressed','put on'],
];
export function everydayMeaningChoices(d:EverydayDeck,word:EverydayWord,random=Math.random):string[]{
 const excluded=new Set(nearEquivalentGroups.find(group=>group.includes(word.word))??[]);
 const choices=[...new Set(d.items.filter(w=>w.id!==word.id&&w.meaning!==word.meaning&&!excluded.has(w.word)).map(w=>w.meaning))];
 function shuffle<T>(values:T[]):T[]{for(let i=values.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[values[i],values[j]]=[values[j],values[i]];}return values;}
 if(choices.length<3)throw Error('Insufficient distinct meaning choices for '+word.id);
 return shuffle([word.meaning,...shuffle(choices).slice(0,3)]);
}
