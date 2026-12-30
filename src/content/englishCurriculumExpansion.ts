import type { ReadingLesson, VocabularyItem } from './courseCatalog';

type WordSet = { id:string; title:string; titleJa:string; items:VocabularyItem[] };
type WordRow = [id:string, title:string, ipa:string, meaning:string, distractors:[string,string,string], example:string, exampleJa:string];
const set=(id:string,title:string,titleJa:string,rows: WordRow[]):WordSet=>({id,title,titleJa,items:rows.map(([key,word,pronunciation,meaning,distractors,example,exampleJa])=>({id:'work-'+key,word,pronunciation,meaning,options:[meaning,...distractors],example,exampleJa}))});

// Entirely original language-learning material based on everyday workplace situations.
export const additionalWorkVocabulary: WordSet[] = [
  set('travel-logistics','Travel and transport','旅行・交通',[
    ['departure','departure','/dɪˈpɑːrtʃər/','出発',['到着','乗り換え','欠航'],'The departure gate has changed.','出発ゲートが変更になりました。'],
    ['boarding','boarding','/ˈbɔːrdɪŋ/','搭乗',['降車','予約','入国'],'Please arrive before boarding starts at 8:45.','搭乗は8時45分に始まります。'],
    ['destination','destination','/ˌdestɪˈneɪʃən/','目的地',['出発地','滞在期間','交通手段'],'What is your final destination?','最終目的地はどちらですか？'],
    ['delay','delay','/dɪˈleɪ/','遅れ',['出発','乗車','返金'],'The delay was caused by heavy snow.','大雪が遅れの原因でした。'],
    ['luggage','luggage','/ˈlʌɡɪdʒ/','手荷物',['領収書','乗車券','身分証明書'],'Please keep your luggage with you.','手荷物はお手元に置いてください。'],
    ['platform','platform','/ˈplætfɔːrm/','（駅の）ホーム',['改札口','車内','待合室'],'Meet me on platform six.','6番ホームで会いましょう。'],
    ['fare','fare','/fer/','運賃',['家賃','給料','税金'],'The bus fare is two dollars.','バスの運賃は2ドルです。'],
    ['route','route','/ruːt/','経路',['時刻','価格','車両'],'This route goes through the city center.','この経路は市の中心部を通ります。'],
    ['terminal','terminal','/ˈtɜːrmɪnəl/','（空港の）ターミナル',['座席','機内','駐車券'],'The international terminal is across the road.','国際線ターミナルは道路の向こう側です。'],
    ['accommodation','accommodation','/əˌkɑːməˈdeɪʃən/','宿泊施設',['乗務員','手数料','旅程'],'We found affordable accommodation near the station.','駅の近くに手頃な宿泊施設を見つけました。'],
  ]),
  set('retail-orders','Shopping and orders','買い物・注文',[
    ['purchase','purchase','/ˈpɜːrtʃəs/','購入',['返品','交換','予約'],'Online purchase is available for this item.','この商品はオンラインで購入できます。'],
    ['discount','discount','/ˈdɪskaʊnt/','割引',['追加料金','保証','銀行口座'],'Students receive a ten percent discount.','学生は10％の割引を受けられます。'],
    ['exchange','exchange','/ɪksˈtʃeɪndʒ/','交換する',['発送する','予約する','値上げする'],'You can exchange the jacket for a smaller size.','そのジャケットを小さいサイズに交換できます。'],
    ['warranty','warranty','/ˈwɔːrənti/','製品保証',['納期','見本','価格表'],'The camera comes with a one-year warranty.','そのカメラには1年間の製品保証が付いています。'],
    ['quantity','quantity','/ˈkwɑːntəti/','数量',['品質','色','重量'],'Please indicate the quantity you need.','必要な数量を記入してください。'],
    ['out-of-stock','out of stock','/aʊt əv stɑːk/','在庫切れ',['配達中','予約済み','販売開始'],'The blue model is currently out of stock.','青いモデルは現在在庫切れです。'],
    ['estimate','estimate','/ˈestəmət/','見積もり',['返金','苦情','請求先'],'Please send an estimate before starting the repair.','修理を始める前に見積もりを送ってください。'],
    ['order','order','/ˈɔːrdər/','注文',['返品','配達員','広告'],'Your order will be ready on Friday.','ご注文の商品は金曜日に用意できます。'],
    ['charge','charge','/tʃɑːrdʒ/','料金',['利益','割引','収入'],'There is no charge for gift wrapping.','ギフト包装は無料です。'],
    ['delivery','delivery','/dɪˈlɪvəri/','配送',['購入','修理','収納'],'Free delivery is available on weekends.','週末は無料配送を利用できます。'],
  ]),
  set('office-communications','Office communication','職場での連絡',[
    ['agenda','agenda','/əˈdʒendə/','議題・議事日程',['議事録','請求書','勤務表'],'The first item on the agenda is the budget.','最初の議題は予算です。'],
    ['minutes','minutes','/ˈmɪnɪts/','議事録',['出席者','招待状','名刺'],'Please share the meeting minutes with the team.','会議の議事録をチームと共有してください。'],
    ['attach','attach','/əˈtætʃ/','添付する',['削除する','印刷する','返信する'],'Please attach the signed form to your email.','署名済みの用紙をメールに添付してください。'],
    ['notify','notify','/ˈnoʊtəfaɪ/','通知する',['提出する','注文する','変更する'],'We will notify you when the report is ready.','報告書ができ次第お知らせします。'],
    ['respond','respond','/rɪˈspɑːnd/','返答する',['参加する','確認する','延期する'],'Please respond to this message by noon.','正午までにこのメッセージに返答してください。'],
    ['approve','approve','/əˈpruːv/','承認する',['拒否する','提出する','検討する'],'Only the manager can approve the request.','その申請を承認できるのは管理者だけです。'],
    ['revise','revise','/rɪˈvaɪz/','修正する',['発表する','保管する','署名する'],'We need to revise the proposal before Friday.','金曜日までに提案書を修正する必要があります。'],
    ['forward','forward','/ˈfɔːrwərd/','転送する',['受信する','翻訳する','廃棄する'],'Could you forward the email to Ms. Chen?','そのメールをチェンさんに転送していただけますか？'],
    ['document','document','/ˈdɑːkjəmənt/','文書',['会議室','社員証','報酬'],'Save the document in the shared folder.','文書を共有フォルダに保存してください。'],
    ['feedback','feedback','/ˈfiːdbæk/','意見・講評',['通知','申請','命令'],'We welcome feedback about our new website.','新しいウェブサイトについてのご意見をお待ちしています。'],
  ]),
  set('employment','Jobs and training','仕事・研修',[
    ['applicant','applicant','/ˈæplɪkənt/','応募者',['顧客','管理職','株主'],'Each applicant must submit a resume.','応募者は全員履歴書を提出する必要があります。'],
    ['vacancy','vacancy','/ˈveɪkənsi/','空き・欠員',['面接','昇給','契約書'],'There is a vacancy in the sales team.','営業チームに欠員があります。'],
    ['qualification','qualification','/ˌkwɑːləfəˈkeɪʃən/','資格・適性',['応募書類','給料','研修会'],'The job requires a teaching qualification.','その仕事には教員資格が必要です。'],
    ['experience','experience','/ɪkˈspɪriəns/','経験',['学歴','性格','勤務日'],'Previous retail experience is helpful.','小売業での勤務経験があると役立ちます。'],
    ['responsibility','responsibility','/rɪˌspɑːnsəˈbɪləti/','責任・担当業務',['休暇','交通費','時給'],'One responsibility is to answer customer calls.','担当業務の一つは顧客からの電話に対応することです。'],
    ['colleague','colleague','/ˈkɑːliːɡ/','同僚',['面接官','取引先','応募者'],'My colleague will show you the office.','私の同僚がオフィスを案内します。'],
    ['orientation','orientation','/ˌɔːriənˈteɪʃən/','新人向け説明会',['定期試験','休日','面接結果'],'New employees must attend orientation.','新入社員はオリエンテーションに出席する必要があります。'],
    ['promotion','promotion','/prəˈmoʊʃən/','昇進',['退職','応募','出張'],'She received a promotion last month.','彼女は先月昇進しました。'],
    ['salary','salary','/ˈsæləri/','給料',['経費','利益','家賃'],'The salary will be discussed at the interview.','給料については面接で話し合います。'],
    ['shift','shift','/ʃɪft/','勤務時間帯・交代勤務',['給料日','休暇','業務日報'],'My evening shift starts at four.','私の夕方の勤務は4時からです。'],
  ]),
  set('finance','Budgets and finance','予算・会計',[
    ['budget','budget','/ˈbʌdʒət/','予算',['収入','領収書','為替'],'We need to stay within the project budget.','プロジェクトの予算内に収める必要があります。'],
    ['expense','expense','/ɪkˈspens/','支出・経費',['売上','貯金','給与'],'Travel is our largest expense this month.','今月は交通費が最も大きな経費です。'],
    ['revenue','revenue','/ˈrevənuː/','収益・売上高',['負債','人件費','値引き'],'The store reported higher revenue in June.','その店舗は6月の売上高が増えたと報告しました。'],
    ['profit','profit','/ˈprɑːfət/','利益',['支出','損失','税率'],'The business made a small profit last year.','その会社は昨年少額の利益を上げました。'],
    ['payment','payment','/ˈpeɪmənt/','支払い',['貯金','返品','値引き'],'We received your payment this morning.','今朝、お支払いを受領しました。'],
    ['balance','balance','/ˈbæləns/','残高',['返済期日','支店','利率'],'You can check your account balance online.','口座残高はオンラインで確認できます。'],
    ['deposit','deposit','/dɪˈpɑːzət/','保証金・手付金',['借金','売上高','領収書'],'A small deposit is required to reserve the room.','部屋を予約するには少額の保証金が必要です。'],
    ['overdue','overdue','/ˌoʊvərˈduː/','期限を過ぎた',['予定より早い','免除された','無料の'],'Your electricity bill is two weeks overdue.','電気料金の支払期限を2週間過ぎています。'],
    ['annual','annual','/ˈænjuəl/','年1回の・年間の',['毎時の','毎日の','毎週の'],'The annual membership fee is sixty dollars.','年間会費は60ドルです。'],
    ['affordable','affordable','/əˈfɔːrdəbəl/','手頃な価格の',['売り切れの','危険な','中古の'],'We are looking for an affordable office space.','手頃な価格の事務所を探しています。'],
  ]),
  set('facilities-safety','Facilities and operations','設備・業務運営',[
    ['equipment','equipment','/ɪˈkwɪpmənt/','機器・設備',['商品券','労働者','予算'],'Check the equipment before use.','使用前に機器を点検してください。'],
    ['inspection','inspection','/ɪnˈspekʃən/','点検・検査',['修理','廃棄','交換'],'The kitchen inspection is on Wednesday.','厨房の点検は水曜日です。'],
    ['procedure','procedure','/prəˈsiːdʒər/','手順',['設備','従業員','納期'],'Follow the safety procedure carefully.','安全手順をよく守ってください。'],
    ['operate','operate','/ˈɑːpəreɪt/','操作する・運転する',['販売する','予約する','保管する'],'Only trained staff may operate this machine.','研修を受けた職員だけがこの機械を操作できます。'],
    ['replace','replace','/rɪˈpleɪs/','交換する・取り替える',['検査する','停止する','借りる'],'We need to replace the damaged cable.','破損したケーブルを交換する必要があります。'],
    ['entrance','entrance','/ˈentrəns/','入口',['出口','事務所','階段'],'Use the entrance on the left.','左側の入口を利用してください。'],
    ['emergency','emergency','/ɪˈmɜːrdʒənsi/','緊急事態',['定期点検','研修','休憩'],'Call this number in an emergency.','緊急時はこの番号に電話してください。'],
    ['facility','facility','/fəˈsɪləti/','施設',['規則','保証','料金'],'The facility has a meeting room and a kitchen.','その施設には会議室と厨房があります。'],
    ['access','access','/ˈækses/','利用・立ち入り権限',['修理','費用','出勤時間'],'Staff have access to the building after six.','職員は6時以降も建物に入ることができます。'],
    ['temporary','temporary','/ˈtempəreri/','一時的な',['永続的な','定期的な','必須の'],'This is a temporary closure during repairs.','これは修理に伴う一時的な閉鎖です。'],
  ]),
];

type Q = [question:string, answer:string, other:[string,string,string], explanation:string, explanationJa:string];
function lesson(id:string,title:string,titleJa:string,passage:string,rows:Q[],skill:'reading'|'grammar'='reading'):ReadingLesson {
  return {id,title,titleJa,passage,skill,questions:rows.map(([question,answer,other,explanation,explanationJa],i)=>({id:`${id}-${i+1}`,question,answer,options:[answer,...other],explanation,explanationJa}))};
}

export const additionalReadingLessons: ReadingLesson[] = [
  lesson('read-studio','A studio schedule','スタジオの予定','Oak Studio has changed its pottery class timetable for May. The Wednesday evening group will meet on Tuesdays at 7 p.m. instead. The Saturday morning group remains unchanged. Students unable to attend at the new time may transfer to the Friday class before May 1. Contact the receptionist to request a transfer.',[
    ['Which group has a new meeting day?','The Wednesday evening group',['The Saturday morning group','The Friday group','All groups'],'The Wednesday group moves to Tuesday; Saturday stays the same.','水曜夜のグループが火曜日に移動し、土曜日は変更されません。'],
    ['What must students do before May 1 if they need another class?','Request a transfer',['Pay a fee','Buy pottery supplies','Cancel their membership'],'The notice allows transfers to Friday before May 1.','5月1日より前に金曜クラスへの変更を依頼できます。'],
    ['Who should students contact?','The receptionist',['A pottery supplier','The Saturday instructor','The studio accountant'],'The final sentence identifies the receptionist.','最後の文に受付担当者に連絡するよう書かれています。'],
  ]),
  lesson('read-train','A railway announcement','鉄道のお知らせ','Due to work on the East Bridge, trains between Hallow and Kingston will not operate this Sunday morning. A replacement bus leaves Hallow station every 20 minutes from 6 a.m. until noon. Passengers may use their railway tickets on this bus. Normal train service will begin again at 12:30 p.m.',[
    ['Why is the train unavailable?','Bridge maintenance',['A public holiday','A ticket shortage','Heavy rain'],'The announcement says the bridge is being worked on.','橋の工事のために電車が運行しないとあります。'],
    ['What accommodation is provided?','A replacement bus',['A free taxi','A later flight','Another railway station'],'A replacement bus runs every 20 minutes.','代替バスが20分間隔で運行します。'],
    ['What does a passenger need to pay to use the replacement bus?','Nothing beyond the railway ticket',['An extra bus fare','A bridge toll','A reservation charge'],'Existing railway tickets are accepted.','鉄道の切符でそのままバスに乗れます。'],
  ]),
  lesson('read-hotel','Hotel reservation update','ホテル予約の変更','Dear Mr. Patel, your double room for June 12–14 has been confirmed. Breakfast is included; airport transfers are available for an additional fee. Reception closes at 10 p.m., so guests arriving later should email their estimated arrival time before the day of arrival. We will provide a code for the night entrance.',[
    ['Which service is included in the room price?','Breakfast',['Airport transfers','Room upgrades','Late checkout'],'The message explicitly includes breakfast but charges extra for transfers.','朝食は含まれますが、空港送迎には別料金がかかります。'],
    ['What should a guest arriving at 11 p.m. do?','Email their estimated arrival time in advance',['Wait until the next morning','Cancel the reservation','Call the airport'],'Reception closes at 10 p.m.; late arrivals must email before their arrival date.','受付は22時に閉まるため、遅く到着する場合は事前に到着予定時刻をメールします。'],
    ['Why will the hotel send a code?','To enter the hotel at night',['To pay for breakfast','To book a flight','To connect to the Wi-Fi'],'The code is for the night entrance.','コードは夜間入口を利用するためのものです。'],
  ]),
  lesson('read-stock','A supplier email','仕入れ先のメール','To: Purchasing Team. We received your order for 40 notebooks and 25 desk lamps. All the notebooks are ready to ship. Only 15 lamps are currently in stock; the remaining ten are expected next Thursday. We can send the available items now or wait and ship everything together free of charge. Please let us know which option you prefer.',[
    ['How many lamps can be shipped now?','15',['10','25','40'],'Fifteen lamps are in stock; ten are still expected.','ランプは15個が在庫にあり、残り10個は入荷待ちです。'],
    ['What choice does the purchasing team have?','Ship available items now or wait for all items',['Order more notebooks or cancel all items','Pick up lamps or pay for notebooks','Change the lamp design or color'],'The last two sentences offer a shipping choice.','最後の2文で、分割発送かまとめて発送するかを選べます。'],
    ['What is the email mainly about?','A partial stock shortage',['A price increase','A product defect','A new purchasing employee'],'Most of the message explains the unavailable lamps and delivery options.','メールの主題は在庫不足と発送方法です。'],
  ]),
  lesson('read-job','A recruitment notice','求人のお知らせ','Pine Bookshop is hiring a weekend sales assistant. Duties include helping customers, organizing shelves and processing payments. Retail experience is preferred but not required; training is provided during the first week. Applicants should email a short resume by August 18. Selected candidates will be invited for a phone interview.',[
    ['Which duty is mentioned?','Processing payments',['Writing book reviews','Delivering books by car','Designing advertisements'],'Processing payments appears among the duties.','仕事内容として会計処理が挙げられています。'],
    ['Can someone without retail experience apply?','Yes, training is provided',['No, two years are required','Only with a degree','Only on weekdays'],'Experience is preferred but not required.','経験者が望ましいものの、必須ではありません。研修があります。'],
    ['How will selected applicants be interviewed?','By phone',['At the bookshop','By written exam','Through a group video call'],'The final sentence specifies a phone interview.','最後の文に電話面接と明記されています。'],
  ]),
  lesson('read-repairs','An office maintenance notice','オフィス設備点検のお知らせ','The office heating system will be inspected on Monday from 8 to 11 a.m. The ground-floor meeting room will not be available during that time. Any meetings already scheduled there should be moved to Room 204. Please do not unplug the inspection equipment. The receptionist will announce when the room reopens.',[
    ['Where should Monday morning meetings be moved?','Room 204',['The reception area','The ground-floor room','The kitchen'],'The notice directs affected meetings to Room 204.','点検中の会議は204号室へ移動するよう指示されています。'],
    ['What are staff asked not to do?','Unplug the inspection equipment',['Use the stairs','Change the meeting time','Talk to reception'],'“Do not unplug” is a direct safety instruction.','「do not unplug」は電源を抜かないようにという指示です。'],
    ['How will staff know the room is available again?','The receptionist will announce it',['A calendar invitation will arrive','A sign will be removed automatically','The door will unlock at exactly 11 a.m.'],'The notice says reception will announce reopening; the exact time is not guaranteed.','受付担当者が再開を知らせるとあります。再開時刻が必ず11時とは限りません。'],
  ]),
  lesson('read-invoice','A billing message','請求に関する連絡','Thank you for using Birch Design. The attached invoice covers the poster design completed on September 4. Payment is due within 14 days of the invoice date, September 6. Please include invoice number 638 when making a bank transfer. If you already paid the invoice, disregard this message.',[
    ['When is payment due?','September 20',['September 4','September 6','September 18'],'Fourteen days after September 6 is September 20.','9月6日から14日後は9月20日です。'],
    ['Which information should accompany the bank transfer?','Invoice number 638',['The poster title','The designer’s address','The date September 4'],'The email requests the invoice number with the payment.','銀行振込の際は請求書番号638を記載するよう求めています。'],
    ['What should someone who has already paid do?','Ignore the reminder',['Pay again','Send a new invoice','Cancel the order'],'“Disregard this message” means no action is needed.','「disregard this message」はこの連絡を無視してよい、つまり対応不要という意味です。'],
  ]),
  lesson('read-event','An event update','イベントの変更案内','The community garden workshop was originally planned outdoors. Forecast rain means it will now take place in the town hall at the same time: Saturday, 2–4 p.m. Participants do not need to bring gardening tools because all materials will be provided. Those who registered online can still attend without registering again.',[
    ['What has changed?','The venue',['The starting time','The date','The registration fee'],'The venue changes from outdoors to town hall; the time stays the same.','屋外から町役場へ会場が変更され、時間は変わりません。'],
    ['Why was the change made?','Rain is forecast',['Too many people registered','The town hall is closed','The materials were lost'],'The text identifies forecast rain as the reason.','雨の予報が変更の理由です。'],
    ['What should an online registrant do?','Attend without registering again',['Register at the town hall again','Bring a gardening tool','Cancel the original registration'],'Previous registration is valid.','既にオンラインで登録している場合、再登録は不要です。'],
  ]),
  lesson('read-two-messages','Two messages about a conference','会議についての2通の連絡','Message 1: Mina, please book the small conference room for our supplier presentation on Thursday at 10 a.m. We expect eight people. — Leo\n\nMessage 2: Leo, the small room only seats six. I booked the large room instead; it is available from 10:30 a.m. I will tell the supplier about the new time. — Mina',[
    ['Why did Mina book a different room?','The small room seats too few people',['The small room has no projector','Leo requested the large room','The supplier cancelled'],'Eight guests cannot fit in a room with six seats.','8人の予定ですが小会議室は6人までなので、部屋を変更しました。'],
    ['When will the presentation now begin?','Thursday at 10:30 a.m.',['Thursday at 10 a.m.','Friday at 10:30 a.m.','Thursday at noon'],'The second message gives the earliest available time for the new room.','2通目の連絡で、新しい会議室は木曜日の10時30分から利用できると分かります。'],
    ['What does Mina still plan to do?','Inform the supplier of the time change',['Reserve the small room','Print eight tickets','Cancel the presentation'],'Mina explicitly promises to tell the supplier.','ミナは仕入れ先に変更後の時間を知らせる予定です。'],
  ]),
  lesson('read-two-orders','An order and a reply','注文と返信','Email 1: Hello, I ordered two black lamps and one white lamp (order 837). The package arrived this morning, but it contains three black lamps. Could you send the missing white lamp? — Rosa\n\nEmail 2: Sorry for the mistake, Rosa. We will send the white lamp tomorrow. Please use the prepaid label attached to this email to return the extra black lamp. You will not be charged for return shipping. — Customer Support',[
    ['What did Rosa originally order?','Two black lamps and one white lamp',['Three black lamps','One black lamp and two white lamps','Three white lamps'],'The first email states the original order.','1通目のメールの注文内容は黒2個、白1個です。'],
    ['What must Rosa return?','One extra black lamp',['All three black lamps','A damaged white lamp','Two black lamps'],'She received three black lamps but ordered only two black ones.','黒は2個の注文に対して3個届いたので、余分な1個を返します。'],
    ['Who pays for return shipping?','Customer Support',['Rosa','The courier’s driver','It is not stated'],'The prepaid label and no-charge statement mean Rosa pays nothing.','前払い済みのラベルがあり、返送料は請求されないため、顧客の負担はありません。'],
  ]),
];

export const grammarLessons: ReadingLesson[] = [
  lesson('grammar-tense','Grammar: time and tense','文法：時制','A finished past event uses the past simple; “since” can mark a starting point for an ongoing situation. For future arrangements, read the time clue and context.',[
    ['Nora ___ the report yesterday.','finished',['finishes','has finished','finish'],'“Yesterday” marks a completed event, so the past simple fits.','yesterday は終了した過去を示すため、過去形 finished を使います。'],
    ['I ___ here since April, and I still work here.','have worked',['work','worked','am work'],'Since April continuing to now calls for the present perfect.','4月から現在まで続いているので現在完了 have worked が適切です。'],
    ['At 9 a.m. yesterday, we ___ for the bus when it began to rain.','were waiting',['wait','have waited','are waiting'],'Use past continuous for an ongoing action interrupted in the past.','過去の途中の動作には過去進行形 were waiting を使います。'],
    ['The new shop ___ next Monday, according to the confirmed plan.','is opening',['opened','has opened','opening'],'Present continuous can express a confirmed future arrangement.','現在進行形は決まっている未来の予定にも使えます。'],
  ],'grammar'),
  lesson('grammar-word-forms','Grammar: word forms','文法：品詞','Read the position of the blank: articles may introduce nouns, adjectives modify nouns, and adverbs modify actions or adjectives.',[
    ['Please submit your ___ before Friday.','application',['apply','applied','applying'],'The noun application is the object of submit.','submit の目的語には名詞 application が適切です。'],
    ['The staff handled the complaint ___.','professionally',['profession','professional','professionalism'],'An adverb modifies “handled.”','動詞 handled を修飾するため副詞 professionally が必要です。'],
    ['The company announced a ___ change in policy.','significant',['significance','significantly','signify'],'An adjective is required before “change.”','名詞 change を修飾する形容詞 significant を使います。'],
    ['Regular ___ of the equipment is essential.','maintenance',['maintain','maintains','maintained'],'The subject requires a noun here: maintenance.','この文の主語に当たる部分には名詞 maintenance が適切です。'],
  ],'grammar'),
  lesson('grammar-prepositions','Grammar: prepositions and timing','文法：前置詞と時間','Use “at” for specific clock times, “on” for days and dates, “by” for a deadline, and “during” before a period or event.',[
    ['Please send the file ___ 5 p.m. at the latest.','by',['since','during','for'],'“By” describes the latest permitted time.','締め切りの「〜までに」は by を使います。'],
    ['The staff meeting is ___ Tuesday.','on',['at','since','during'],'Use “on” with named weekdays.','曜日の前には on を使います。'],
    ['The lift will be unavailable ___ the inspection.','during',['since','at','to'],'“During” describes something happening within an event.','点検の間という意味なので during が適切です。'],
    ['The first bus leaves ___ 6:15.','at',['on','since','during'],'Use “at” before an exact clock time.','具体的な時刻には at を使います。'],
  ],'grammar'),
  lesson('grammar-linking','Grammar: connections and contrast','文法：接続表現','Choose a connector that shows the logical relationship: cause, result, condition, or contrast. Pay attention to whether a clause or noun phrase follows.',[
    ['The train was delayed ___ heavy rain.','because of',['although','because','unless'],'Because of is followed by a noun phrase, “heavy rain.”','heavy rain は名詞句なので because of を使います。'],
    ['___ the task was difficult, the team completed it on time.','Although',['Because of','During','Unless'],'Although introduces a contrast: difficulty versus success.','難しくても完了したという対比なので Although が適切です。'],
    ['The room is fully booked, ___ we need to choose another venue.','so',['unless','although','despite'],'“So” introduces the consequence of the booking problem.','満室であることの結果を示す so を使います。'],
    ['We cannot process the request ___ you provide your account number.','unless',['because of','during','despite'],'Unless introduces a necessary condition in this negative sentence.','口座番号がなければ処理できないという条件なので unless を使います。'],
  ],'grammar'),
  lesson('grammar-passive','Grammar: passive voice','文法：受動態','Use be + past participle when the action’s recipient is the subject. Match the tense of “be” to the context.',[
    ['The package ___ yesterday.','was delivered',['delivers','is delivering','has deliver'],'The package receives the action, in the past.','荷物は配達される側であり過去の出来事なので was delivered です。'],
    ['Employees ___ to wear their ID badges at all times.','are required',['require','are requiring','have require'],'Employees are subject to a requirement; plural “are” agrees.','社員が義務を課せられている受動態なので are required が適切です。'],
    ['The new signs will ___ tomorrow.','be installed',['installed','being installed','install'],'After will, the passive form is be + past participle.','will の後は受動態の be + 過去分詞 installed を使います。'],
    ['The damaged chair ___ already been replaced.','has',['have','is','was'],'The singular subject takes “has” in the present perfect passive.','主語が単数の現在完了の受動態なので has が入ります。'],
  ],'grammar'),
  lesson('grammar-quantity','Grammar: quantity and comparison','文法：数量・比較','Countable plurals use many/few/fewer; uncountable nouns use much/little/less. Use comparative forms with “than.”',[
    ['How ___ chairs are available in the hall?','many',['much','little','a'],'Use many with the countable plural chairs.','chairs は可算名詞の複数形なので many を使います。'],
    ['There is very ___ water left in the bottle.','little',['few','many','fewer'],'Water is uncountable, so use little.','water は不可算名詞なので little を使います。'],
    ['This model is ___ than the previous one.','lighter',['lightest','lightly','light'],'“Than” introduces the comparison, requiring lighter.','than で比較しているため比較級 lighter を使います。'],
    ['This year we received ___ applications than last year.','fewer',['less','little','fewest'],'Applications is a plural count noun, so use fewer.','applications は可算名詞の複数形なので fewer を使います。'],
  ],'grammar'),
  lesson('grammar-text-invite','Text completion: staff invitation','文章穴埋め：社員向け案内','To: All staff\nSubject: First-aid workshop\n\nWe are pleased to announce a free first-aid workshop next month. It takes place at 2 p.m. on June 8 in Room 3. Employees who wish to join should register [1] June 1. Space is limited, [2] early registration is recommended. [3] If their name is on the list, no further action is necessary. For questions about the event, please [4] the training coordinator.',[
    ['[1] Employees should register ___ June 1.','by',['since','during','for'],'The registration deadline is June 1, so “by” gives the last allowed date.','6月1日が登録の締め切りなので by（〜までに）が適切です。'],
    ['[2] Space is limited, ___ early registration is recommended.','so',['although','unless','because of'],'Limited space is the reason for recommending early registration.','定員が限られていることが理由となり、早めの登録を勧めるので so が自然です。'],
    ['[3] Which sentence fits the paragraph?','Registered employees can check the participant list online.',['The workshop has been cancelled.','Employees must bring their own first-aid equipment.','Room 3 is being repainted this week.'],'The next sentence refers to names on the list; this sentence introduces the list.','次の文が「名簿に名前があれば」と続くため、参加者名簿を紹介する文が自然です。'],
    ['[4] For questions, please ___ the training coordinator.','contact',['contacted','contacting','contacts'],'After please in this request, the verb takes its base form.','please の後の依頼では動詞の原形 contact を使います。'],
  ],'grammar'),
  lesson('grammar-text-delivery','Text completion: revised delivery','文章穴埋め：配送日の変更','Dear Mr. Bell,\n\nWe are writing about your order for a dining table. It was originally due on Tuesday, but the supplier has [1] us of a delay. We now expect the table to arrive on Friday. [2] However, there is no need to change your original order. If you prefer a later date, you can select [3] on our website. We apologize [4] the inconvenience.',[
    ['[1] The supplier has ___ us of a delay.','informed',['inform','informing','informs'],'Has requires a past participle; inform someone of something means give them information.','has の後は過去分詞 informed。inform 人 of 事柄 は「人に知らせる」です。'],
    ['[2] Which sentence fits the email?','We understand the new delivery time may not be convenient.',['We sold the table to another customer.','Payment must be made before ordering.','Our store will no longer sell furniture.'],'This sentence acknowledges inconvenience and leads into the option to select a later date.','変更後の配送日時が不便かもしれないことを伝え、後の別日選択の案内につながります。'],
    ['[3] If you prefer a later date, you can select ___ on our website.','one',['ones','another ones','every'],'One replaces the singular noun “a later date.”','one は単数名詞 a later date の代わりになります。'],
    ['[4] We apologize ___ the inconvenience.','for',['to','with','at'],'The natural collocation is apologize for + reason.','apologize for + 理由 は「〜について謝罪する」という表現です。'],
  ],'grammar'),
];
