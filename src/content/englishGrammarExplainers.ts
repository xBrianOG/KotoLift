import type { ReadingLesson } from './courseCatalog';

// Original practical explanations for Japanese-speaking English learners.
// Rule references only: Cambridge English Grammar Today (either/neither, lend/borrow),
// British Council LearnEnglish (used to / be used to / get used to). All examples and exercises are newly authored.
type Row = [question:string, answer:string, distractors:[string,string,string], explanation:string, explanationJa:string];
function explain(id:string,title:string,titleJa:string,passage:string,passageJa:string,rows:Row[]):ReadingLesson {
  return {id:`explain-${id}`,title,titleJa,passage,passageJa,skill:'grammar',questions:rows.map(([question,answer,other,explanation,explanationJa],i)=>({id:`explain-${id}-${i+1}`,question,answer,options:[answer,...other],explanation,explanationJa}))};
}
export const englishGrammarExplainers:ReadingLesson[] = [
 explain('articles','A, an, the or no article?','冠詞：a・an・the・冠詞なし','I bought a notebook. The notebook is blue. I like notebooks.','a/an は「どれか一つ」という数えられる単数名詞に使います。an は母音の音の前（an hour、a university）。the は話し手と聞き手が何を指すか分かるもの。一般的な複数名詞や不可算名詞には通常、冠詞を付けません。日本語には冠詞がないので、初めて出す物か、特定できる物かを意識しましょう。',[
  ['I saw ___ elephant at the zoo for the first time.','an',['a','the one','some'],'One newly introduced countable animal; elephant begins with a vowel sound.','初めて話に出る一頭のゾウで、母音の音で始まるので an が適切です。'],
  ['I found a key on the floor. ___ key was under my desk.','The',['A','An','Some'],'The second sentence refers to the same key.','すでに話に出たその鍵なので the を使います。'],
  ['Choose the natural general statement.','I like music.',['I like a music.','I like an music.','I like musics.'],'Music is normally uncountable when talking about music generally.','音楽全般を表す music は通常、不可算名詞です。冠詞は不要です。'],
 ]),
 explain('both-either-neither','Both, either and neither','both・either・neither の使い分け','Both dates work for me. Either date is fine. Neither date works for me.','二つの選択肢について、both＝両方、either＝どちらでもよい／どちらか一方、neither＝どちらも〜ない。either A or B は A か B、neither A nor B は A も B も〜ない。否定文に合わせる「私も〜ない」は Me neither. や I don’t either. が自然です。',[
  ['Saturday and Sunday are both free for me; I only need one day. ___ day is fine.','Either',['Neither','Every','All'],'Either lets the other person choose one of the two dates.','二日のうちどちらを選んでもよいので either を使います。'],
  ['I cannot meet on Monday or Tuesday. ___ day works for me.','Neither',['Either','Each','Both'],'Neither means that neither of the two choices is possible.','月曜も火曜も無理、つまりどちらも都合が悪いので neither です。'],
  ['A: I don’t like very spicy food. B: ___. (B also dislikes it.)','Me neither',['Me too','Both of me','Either me'],'Me neither agrees with the negative statement.','否定文に同意する「私もそう」は Me neither. と言えます。'],
 ]),
 explain('borrow-lend','Borrow, lend and return','借りる・貸す・返す：borrow / lend / return','Can I borrow your charger? I can lend you mine. I’ll return it tomorrow.','borrow は受け取る側の「借りる」、lend は渡す側の「貸す」です。borrow something from someone / lend something to someone / lend someone something の形を覚えましょう。return は物を返すこと。日本語の「貸して」は英語では Can I borrow ...? または Could you lend me ...? の両方で表せます。',[
  ['My phone battery is low. Can I ___ your charger for a moment?','borrow',['lend','return','sell'],'The speaker wants to receive the charger temporarily.','話し手が充電器を一時的に借りる側なので borrow です。'],
  ['I have an umbrella. I can ___ you mine.','lend',['borrow','return','receive'],'The speaker offers to give their umbrella temporarily.','傘を相手に一時的に貸す側なので lend を使います。'],
  ['I borrowed this book from Aya, so I need to ___ it to her.','return',['lend','borrow','keep'],'Return means give the borrowed item back.','借りたものを持ち主に返すときは return を使います。'],
 ]),
 explain('say-tell','Say, tell, speak and talk','「言う・話す」say・tell・speak・talk','She said hello. She told me the news. I speak English. We talked about our plans.','say は発言の内容に注目し、相手を添えるなら say something to someone。tell は相手に情報を伝えるとき tell someone something。speak は言語能力や少し改まった話す行為、talk は会話を表すことが多いです。どちらも重なる使い方がありますが、まずこの形を覚えると安心です。',[
  ['Could you ___ me your name?','tell',['say','speak','talk'],'Tell can take the recipient me directly, followed by the information.','tell + 人 + 内容 の形です。say me とは通常言いません。'],
  ['My sister can ___ Spanish very well.','speak',['tell','say','talk about'],'Speak a language is the natural expression for language ability.','言語を話せることは speak Spanish のように表します。'],
  ['We ___ about our weekend for an hour.','talked',['said','told','speak about'],'Talk about something expresses having a conversation on a topic.','ある話題について会話するなら talk about が自然です。'],
 ]),
 explain('bring-take','Bring or take?','持ってくる・持っていく：bring と take','Bring your coat here. Take this form to the office.','bring は話し手や聞き手がいる場所・会う場所に持ってくる方向。take はそこから別の場所へ持っていく方向。話す場所や相手の視点によって選択が変わる場合もあります。方向だけでなく、どこを基準にしているかを考えましょう。',[
  ['I’m waiting at the library. Can you ___ my notebook here?','bring',['take away','send away','leave'],'The notebook needs to arrive where the speaker is.','話し手のいる図書館へ持ってきてほしいので bring が適切です。'],
  ['Please ___ this envelope from here to the post office.','take',['bring here','leave here','keep here'],'The envelope moves away from the current place to another location.','今いる場所から郵便局へ持っていくので take です。'],
  ['Choose the sentence that asks a guest to carry something to your party.','Please bring a snack.',['Please take a snack away.','Please leave a snack at home.','Please keep a snack at the shop.'],'Bring is natural because the speaker is expecting the item at the party.','招待する側のパーティーに持ってきてほしいので bring が自然です。'],
 ]),
 explain('used-to','Used to, be used to, get used to','以前は／慣れている／慣れていく','I used to take the bus. I am used to walking. I’m getting used to my new timetable.','used to + 動詞の原形 は、以前の習慣・状態で、今は変わったことを表します。be used to + 名詞・動詞の ing 形 はすでに慣れている状態。get used to + 名詞・ing 形 は徐々に慣れていく変化です。後ろの動詞の形と、今の状態に注目しましょう。',[
  ['I no longer live there, but I ___ live near the beach.','used to',['am used to','get used to','used to living'],'A former state that is no longer true takes used to + base verb.','今は住んでいない昔の状態なので used to + live です。'],
  ['Early mornings are easy for me now. I’m used to ___ up at six.','getting',['get','got','to get'],'After be used to, use a noun or gerund (-ing).','be used to の to は前置詞なので、動詞を続ける場合は getting です。'],
  ['I’m still finding my new routine difficult, but I’m slowly ___ it.','getting used to',['used to doing','use to','am used to do'],'Getting used to describes a gradual adjustment.','まだ慣れていく途中なので getting used to が自然です。'],
 ]),
 explain('for-since','For and since','期間と開始時点：for・since','I have lived here for two years. I have lived here since 2024.','for は「どのくらいの長さ」：for three days, for a year。since は「いつから」：since Monday, since I moved。現在まで続く状態はよく現在完了と組み合わせます。for は過去や未来の期間にも使えるので、for だけで現在完了になるわけではありません。',[
  ['I have known her ___ five years.','for',['since','during','at'],'Five years is a length of time.','5年間という期間の長さを表すので for です。'],
  ['We have been friends ___ we met at university.','since',['for','during','by'],'The meeting is the starting event, continuing up to now.','大学で出会った時点から続いているので since が適切です。'],
  ['I stayed there ___ three nights last summer.','for',['since','at','by'],'For can also describe the duration of a completed past stay.','過去の宿泊でも、3泊という期間の長さには for を使います。'],
 ]),
 explain('some-any','Some and any','some と any：数量・提案・質問','There is some milk. Is there any milk? Would you like some tea?','some は肯定文の「いくつか・少し」、any は一般的な疑問文や否定文でよく使います。相手に何かを勧める質問や、あると期待して頼むときは some が自然です。肯定文の any は「どれでも」という自由な選択を表す場合もあります。',[
  ['There isn’t ___ bread left.','any',['some','many','a'],'Any is normal for an indefinite amount in a negative sentence.','パンが残っていないという否定文なので any が自然です。'],
  ['Would you like ___ coffee? (a friendly offer)','some',['many','a few','several'],'Some is natural in an offer, even though it is a question.','勧める質問には some が自然です。coffee はここでは不可算名詞です。'],
  ['Choose a seat wherever you want. Take ___ available seat.','any',['no','many','a few'],'Any in an affirmative sentence can mean an unrestricted choice.','どの空席でも自由に選んでよいという意味の any です。'],
 ]),
 explain('could-would','Can, could, would and should','お願い・提案・助言：can / could / would / should','Can you help me? Could you help me? Would you mind waiting? You should take a break.','can は可能性・能力のほか、普段のお願いにも使います。could や would を使うと、同じお願いでも柔らかく聞こえることがあります。Would you mind + ing? は「〜していただけますか」。should は「〜したほうがよい」という助言で、命令より柔らかい表現です。',[
  ['Choose the most natural polite request to a stranger.','Could you show me the way?',['Should you show me the way?','Would you showing me the way?','Can you showed me the way?'],'Could you + base verb is a common polite request.','Could you + 動詞の原形 で丁寧にお願いできます。'],
  ['Would you mind ___ the window?','closing',['close','closed','to close'],'Would you mind is followed by the -ing form.','Would you mind の後には動詞の ing 形が続きます。'],
  ['You look exhausted. You ___ get some rest.','should',['could you','would mind','must to'],'Should gives a recommendation.','疲れている相手への「休んだほうがいい」という助言には should が適切です。'],
 ]),
 explain('gerunds-infinitives','Enjoy doing, want to do','動詞の後：ing 形と to 不定詞','I enjoy cooking. I want to learn English. I decided to study tonight.','動詞によって次の動詞の形が異なります。enjoy、avoid、finish の後には ing 形。want、hope、decide の後には to + 動詞の原形をよく使います。日本語では同じ「すること」でも、英語では組み合わせを一つのまとまりとして覚えるのがおすすめです。',[
  ['I enjoy ___ Japanese dramas with my friends.','watching',['to watch','watch','watched'],'Enjoy is normally followed by a gerund.','enjoy の後には ing 形 watching を使います。'],
  ['We decided ___ at home tonight.','to cook',['cooking','cook','cooked'],'Decide takes the to-infinitive in this construction.','decide の後に行動を続ける場合は to cook が自然です。'],
  ['I hope ___ you again soon.','to see',['seeing','see','saw'],'Hope is followed by to + base verb here.','hope の後には to see を使います。'],
 ]),
 explain('make-do','Make and do','make と do：よく使う組み合わせ','Make a plan. Do your homework. Make a mistake. Do the dishes.','make は何かを作る・生み出すイメージ（make a plan, make a decision）。do は行動・作業を行うイメージ（do homework, do the dishes）。ただし例外も多いので、単語ではなくよく使う組み合わせとして覚えましょう。',[
  ['I need to ___ my homework before dinner.','do',['make','take','get to doing'],'Do homework is the conventional collocation.','宿題をするは do homework という組み合わせです。'],
  ['We have to ___ a decision by tomorrow.','make',['do','have to doing','perform'],'Make a decision is the natural phrase.','決定をするは make a decision と言います。'],
  ['It’s okay to ___ mistakes when you learn a language.','make',['do','take','perform'],'Make a mistake is the usual collocation.','間違いをするは make a mistake。学習中に間違えるのは自然なことです。'],
 ]),
 explain('look-feel-seem','Look, feel and seem','〜そう：look・feel・seem','You look happy. I feel tired. It seems difficult.','look は見た目から判断する「〜そう」、feel は自分の感覚や気持ち、seem は状況全体からの推測に使います。これらの後ろには状態を表す形容詞がよく続きます。You look tired. と言っても、相手が実際に疲れていると断定するわけではありません。',[
  ['You have a big smile today. You ___ happy.','look',['look happily','feel like happily','seem happiness'],'Look + adjective describes an appearance.','見た目から幸せそうだと言っているので look happy が自然です。'],
  ['I didn’t sleep much, and I ___ tired.','feel',['feel tiredly','feel tiring me','feel to tired'],'Feel + adjective describes the speaker’s own state.','自分の感じている状態を表す feel tired が適切です。'],
  ['After reading the instructions, the task ___ complicated.','seems',['seems complicatedly','seem complication','seeming to complicated'],'Seems + adjective expresses an impression.','説明を読んだ印象を表す seems complicated が自然です。'],
 ]),
 explain('too-enough','Too and enough','too と enough：多すぎる／十分','This bag is too heavy. This bag is light enough. We have enough space.','too + 形容詞 は「〜すぎる」（too expensive）。形容詞・副詞 + enough は「十分〜」（warm enough、quickly enough）。名詞を修飾するときは enough + 名詞（enough time）。very は単なる強調で、too のように困るほど程度が大きいとは限りません。',[
  ['I can’t carry this box alone. It’s ___ heavy.','too',['enough','many','almost enough'],'Too marks an excessive degree that prevents carrying it.','一人で運べないほど重いので too heavy が自然です。'],
  ['The room is warm ___ now. We can turn off the heater.','enough',['too','much','many'],'Enough follows the adjective when the degree is sufficient.','十分暖かいは warm enough。形容詞の後ろに置きます。'],
  ['We have ___ chairs for everyone.','enough',['chairs enough to','too chairs','much chairs'],'Enough goes before the noun here.','全員分の椅子が十分にあるので enough chairs と言います。'],
 ]),
 explain('when-if','When and if for future plans','未来の when と if：〜するとき／〜なら','I’ll call you when I arrive. If it rains, we’ll stay home.','未来の when は起きると見込んでいることの時点、if は起きるか分からない条件を表します。未来について話していても、when/if が導く条件・時間の節では通常、現在形を使い、主節で will などを使います。英語では「未来だから全て will」とは限りません。',[
  ['I’ll message you when I ___ home.','get',['will get','getting','got'],'After future-time when, use present simple in the time clause.','未来の話でも when の時間の節には現在形 get を使います。'],
  ['If it ___ tomorrow, we’ll take a taxi.','rains',['will rain','raining','rain yesterday'],'Present simple expresses a possible future condition after if.','未来の条件を示す if の節では通常、現在形 rains を使います。'],
  ['Choose the sentence that presents snow as a possibility, not a certainty.','If it snows, we’ll stay inside.',['When it snows tomorrow for sure, we’ll stay inside.','It snowed yesterday, so we stayed inside.','We are staying inside because it is snowing now.'],'If presents a condition that may or may not happen.','実際に雪が降るか分からない場合の条件には if が適切です。'],
 ]),
];
