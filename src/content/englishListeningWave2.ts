/** Independently authored short announcements and phone messages.
 * All recordings are single-speaker Bella. These are original practice, not official test items.
 */
export type ListeningQuestion={id:string;question:string;options:[string,string,string,string];answer:string;explanation:string;explanationJa:string};
export type ListeningLesson={id:string;title:string;titleJa:string;level:'A2'|'B1';audioText:string;translationJa:string;questions:ListeningQuestion[]};
type Row=[question:string,correct:string,distractors:[string,string,string],explanation:string,explanationJa:string];
const lesson=(id:string,title:string,titleJa:string,level:'A2'|'B1',audioText:string,translationJa:string,rows:Row[]):ListeningLesson=>({
 id,title,titleJa,level,audioText,translationJa,questions:rows.map(([question,answer,other,explanation,explanationJa],i)=>({id:`${id}-${i+1}`,question,answer,options:[answer,...other],explanation,explanationJa})),
});
export const englishListeningLessons:ListeningLesson[]=[
 lesson('listen-train-change','Station announcement','駅のアナウンス','A2',
  'Attention, passengers. The train to Maple City will depart from platform four instead of platform two. Boarding begins at ten twenty. Please follow the blue signs to the new platform.',
  'お客様にお知らせします。メープルシティ行きの電車は2番ホームではなく4番ホームから出発します。乗車開始は10時20分です。青い案内表示に従って新しいホームへお進みください。',
  [
   ['Which platform should passengers go to?','Platform four',['Platform two','Platform ten','Platform twenty'],'The announcement says platform four instead of platform two.','instead of は「〜ではなく」。新しいホームは4番です。'],
   ['When does boarding begin?','10:20',['10:02','4:20','2:10'],'“Ten twenty” means twenty minutes past ten.','ten twenty は10時20分という意味です。'],
  ]),
 lesson('listen-cafe-reservation','A café voicemail','カフェからの留守電','A2',
  'Hello, this is River Café. I am calling about your booking for Saturday. Your table for three is confirmed for six thirty. If anyone has a food allergy, please call us before Friday afternoon.',
  'こんにちは、リバーカフェです。土曜日のご予約についてお電話しています。3名様のお席は6時半で確定しました。食物アレルギーがある方は金曜日の午後より前にご連絡ください。',
  [
   ['How many people is the booking for?','Three',['Two','Six','Four'],'The voicemail confirms a table for three.','table for three は3名用の席を表します。'],
   ['Why should a guest call before Friday afternoon?','To report a food allergy',['To cancel the café booking','To order a birthday cake','To pay in advance'],'The café asks guests with food allergies to call ahead.','食物アレルギーがある方は事前に知らせる必要があります。'],
  ]),
 lesson('listen-office-reminder','Office meeting reminder','職場の会議リマインダー','A2',
  'Good morning, everyone. Our staff meeting will start at nine tomorrow in Room Seven. Please bring the sales report, but leave your laptops at your desks. We expect the meeting to finish by ten.',
  '皆さん、おはようございます。明日の社員会議は9時から7号室で始まります。売上報告書を持参してください。ノートパソコンは各自の机に置いておいてください。会議は10時までに終了する予定です。',
  [
   ['What should the staff bring?','The sales report',['Their laptops','Their ID cards','Breakfast'],'The message explicitly asks staff to bring the sales report.','持参するものは売上報告書です。'],
   ['When should the meeting finish?','By 10 a.m.',['By 9 a.m.','At 7 a.m.','At noon'],'“By ten” means no later than ten.','by ten は10時までに、という意味です。'],
  ]),
 lesson('listen-customer-order','Customer service call','顧客対応の電話','A2',
  'Hello, Maria. This is Jake from Green Furniture. Your table is ready, but our delivery driver is unavailable on Thursday. We can deliver on Friday morning instead. Please call back to confirm that this works for you.',
  'こんにちは、マリアさん。グリーンファニチャーのジェイクです。テーブルの準備はできていますが、木曜日は配送担当者の都合がつきません。代わりに金曜の午前に配送できます。ご都合がよろしいか折り返しお電話ください。',
  [
   ['What has caused the change?','The delivery driver is unavailable',['The table is damaged','The customer changed the address','The table is out of stock'],'The table is ready, but no driver is available on Thursday.','テーブルの準備はできていますが、木曜は配送担当者が対応できません。'],
   ['What is Maria asked to do?','Call back to confirm Friday',['Pick up the table herself','Pay for another table','Cancel the delivery'],'The speaker asks her to call back and confirm the new time.','新しい配送日時でよいか折り返し連絡するよう求めています。'],
  ]),
 lesson('listen-library-closure','Library service notice','図書館サービスのお知らせ','A2',
  'The west entrance of the library will be closed this week for repairs. Please use the main entrance on Birch Street. The book return slot near the west entrance will remain available outside opening hours.',
  '図書館の西側入口は工事のため今週閉鎖します。バーチ通り側の正面入口をご利用ください。西側入口近くの返却口は開館時間外も引き続き利用できます。',
  [
   ['Why is the west entrance closed?','Repairs',['A holiday','A private event','Staff training'],'The speaker says it will be closed for repairs.','for repairs は修理・工事のためという意味です。'],
   ['What remains available near the west entrance?','The book return slot',['The reading room','A café','The information desk'],'The return slot stays available even outside opening hours.','返却口は開館時間外も利用できます。'],
  ]),
 lesson('listen-training-registration','Training registration update','研修の登録案内','B1',
  'This is a reminder for new employees. The computer training on Monday is now full. A second session has been added on Wednesday from two until four. If you have not registered yet, please sign up by noon tomorrow using the staff portal.',
  '新入社員の皆さんにお知らせします。月曜日のパソコン研修は満席になりました。水曜日の午後2時から4時に追加の回を設けました。まだ登録していない方は、明日の正午までに社内ポータルで申し込んでください。',
  [
   ['Why is there a Wednesday training session?','The Monday session is full',['Monday training was cancelled','The instructor is on leave','The computer system is broken'],'A second session was added because all Monday places were taken.','月曜の研修が満席になったため追加の回が設けられました。'],
   ['How should an employee register?','Use the staff portal',['Call the instructor','Visit the reception desk','Send a paper form'],'The speaker gives the staff portal as the registration method.','申し込み方法は社内ポータルです。'],
   ['When is the registration deadline?','Noon tomorrow',['Wednesday at 2 p.m.','Monday at 4 p.m.','The end of next month'],'Unregistered employees should sign up by noon tomorrow.','未登録者は明日の正午までに申し込む必要があります。'],
  ]),
 lesson('listen-hotel-late','Hotel night entrance','ホテルの夜間入口','B1',
  'Good evening. Reception closes at ten, but late arrivals are welcome. If you expect to arrive after ten, please send us your reservation number before eight tonight. We will reply with instructions for collecting your room key from the secure box by the side door.',
  'こんばんは。受付は10時に閉まりますが、遅く到着されるお客様もご利用いただけます。10時以降のご到着予定の場合は、今夜8時までに予約番号をお送りください。側面の入口にある施錠された箱から客室の鍵を受け取る方法を返信します。',
  [
   ['Who needs to send a reservation number?','Guests arriving after 10 p.m.',['Guests checking out before 8 a.m.','Every guest on arrival','Guests who need breakfast'],'The special instruction applies to those arriving after reception closes.','受付終了後の到着予定者が対象です。'],
   ['When must those guests send the number?','Before 8 p.m. tonight',['After 10 p.m.','Tomorrow morning','At the time of checkout'],'The deadline is eight tonight, earlier than the reception closing time.','受付終了時刻より早い今夜8時までが期限です。'],
   ['Where will late guests collect their key?','A secure box by the side door',['At the café counter','From the room door','At the airport desk'],'The message mentions instructions for a secure box beside the side door.','側面入口にある施錠された箱から鍵を受け取ります。'],
  ]),
 lesson('listen-store-return','A product return message','商品の返品案内','B1',
  'Thank you for contacting North Street Electronics. I have checked your receipt. You can return the headphones for a refund within thirty days, provided the original packaging is included. Please bring the receipt to the customer service desk, rather than the checkout counter.',
  'ノースストリート・エレクトロニクスにお問い合わせいただきありがとうございます。領収書を確認いたしました。元の包装がそろっていれば、30日以内にヘッドホンを返品し返金を受けられます。レジではなく顧客サービス窓口に領収書をお持ちください。',
  [
   ['What condition applies to the refund?','The original packaging must be included',['A new product must be purchased','The headphones must be different colors','The receipt must be printed twice'],'“Provided” introduces the condition about original packaging.','provided は「〜という条件で」。元の包装が必要です。'],
   ['Where should the customer go?','The customer service desk',['The checkout counter','The stockroom','The electronics repair shop'],'The speaker contrasts the correct desk with checkout.','rather than は「〜ではなく」。顧客サービス窓口が正解です。'],
   ['What is the return period?','30 days',['13 days','3 days','60 days'],'The stated refund window is thirty days.','返金可能な期間は30日以内です。'],
  ]),
 lesson('listen-building-access','Building access update','建物への入館案内','B1',
  'Please note that the staff entrance will be locked from six to eight tomorrow morning while the security system is tested. Employees arriving during this period should enter through the visitor entrance and show their identification card to the guard. After eight, normal access will resume.',
  '明日の午前6時から8時まで、防犯システムの点検に伴い職員用入口を施錠します。その時間に出勤する従業員は来客用入口から入り、警備員に身分証明書を提示してください。8時以降は通常通り入館できます。',
  [
   ['What is the reason for the temporary closure?','Security system testing',['A staff meeting','A power failure','Building cleaning'],'The entrance is locked while the security system is tested.','防犯システムの点検中に施錠されると伝えています。'],
   ['What must employees arriving at seven show?','Their identification card',['A parking receipt','A visitor invitation','Their bank card'],'At seven the temporary procedure is in effect; employees show identification.','7時は変更時間帯内なので身分証明書の提示が必要です。'],
   ['When does normal access resume?','After 8 a.m.',['After 6 a.m.','After lunch','The following day'],'The final sentence says normal access resumes after eight.','最後に8時以降は通常通りとあります。'],
  ]),
 lesson('listen-restaurant-event','An event venue message','イベント会場からの連絡','B1',
  'Hello, Daniel. I am calling from Hill View Restaurant about your company dinner. The garden terrace is unavailable because of the weather forecast, but the upstairs room can seat all twelve guests. The booking time of seven remains unchanged. Please let us know by Friday if you would prefer to cancel.',
  'こんにちは、ダニエルさん。ヒルビューレストランより会社のお食事会についてお電話しています。天気予報のため庭のテラスはご利用いただけませんが、上階の部屋には12名様全員ご着席いただけます。ご予約時刻の7時は変更ありません。キャンセルをご希望の場合は金曜日までにお知らせください。',
  [
   ['Why is the garden terrace unavailable?','The weather forecast',['It is being painted','The party has too many guests','Another customer reserved it'],'The speaker says the terrace is unavailable because of the forecast.','天気予報が理由でテラスは利用できません。'],
   ['What does the restaurant offer instead?','The upstairs room',['A later booking time','An outdoor tent','A smaller table downstairs'],'The upstairs room can seat all twelve guests.','代わりに12名全員が座れる上階の部屋を提案しています。'],
   ['Which part of the booking remains unchanged?','The time',['The venue','The cancellation deadline','The original terrace'],'The booking time of seven remains unchanged.','予約時刻の7時に変更はありません。'],
  ]),
];
