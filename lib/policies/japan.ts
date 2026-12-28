// 特定商取引法に基づく表記 for the Japanese pages: a draft for review, apart from the twelve policies. Pure data.
// Names, address, phone and email come from the details saved in Studio; one that is empty is shown as unsettled, never made up.
export const japanLegalTitle = '特定商取引法に基づく表記';
export type JapanLegalRow = { label: string; seller?: 'business_name' | 'representative' | 'address' | 'support_phone' | 'support_email'; text?: readonly string[]; link?: { href: string; text: string } };
export const japanLegalRows: readonly JapanLegalRow[] = [
  { label: '販売事業者', seller: 'business_name', text: ['商品の制作と説明、購入された方のサポートを行います。お支払いは、Gumroad, Inc.（アメリカ）が決済上の販売者（merchant of record）として処理します。'] },
  { label: '運営責任者', seller: 'representative' },
  { label: '所在地', seller: 'address' },
  { label: '電話番号', seller: 'support_phone' },
  { label: 'お問い合わせ先', seller: 'support_email' },
  { label: '販売価格', text: ['各商品ページに表示した価格です。為替レートや割引により変わることがあります。最終的な金額は、Gumroadの決済画面に表示されます。'] },
  { label: '商品代金以外の必要料金', text: ['お住まいの地域の税金が加わることがあり、その金額はGumroadの決済画面に表示されます。', 'インターネットの通信料と、印刷する場合の費用はお客様のご負担となります。送料はかかりません。'] },
  { label: 'お支払い方法', text: ['Gumroadの決済画面に表示される方法をご利用いただけます。'] },
  { label: 'お支払い時期', text: ['ご購入の手続きの際にお支払いいただきます。実際の引き落とし日は、カード会社などによって異なります。'] },
  { label: '商品の引渡し時期', text: ['お支払いの手続きが完了した後、すぐにダウンロードできます。'] },
  { label: '商品の提供方法', text: ['Gumroadのダウンロードページと、ご購入時に届くメールの案内から、PDFファイルを受け取ります。紙の商品はお送りしません。'] },
  { label: '返品・キャンセル・返金について', text: ['デジタル商品の性質上、提供が始まった後は、関係する法令が認める範囲で、お客様のご都合による返金が制限されます。', 'ファイルの破損、誤ったファイルの提供、商品の説明と実際の内容の不一致があるときは、返金または問題のないファイルの提供で対応します。'], link: { href: '/refund', text: '返金について' } },
  { label: '動作環境', text: ['PDFファイルを表示できるアプリと端末が必要です。書き込みには、PDFへの書き込みに対応したアプリが必要です。', 'ご購入の前に、無料の教材やサンプルでお使いの端末をご確認ください。'] },
  { label: 'デジタルコンテンツの利用条件', text: ['ご本人のすべての端末での利用、印刷、書き込み、バックアップができます。ファイルをほかの方に渡すことや、インターネットに公開することはできません。'], link: { href: '/license', text: '利用ライセンス' } },
];
