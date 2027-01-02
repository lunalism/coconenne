// 特定商取引法に基づく表記 for the Japanese pages: the starting text Studio imports (migration 30), apart from the twelve policies. Pure data.
// Names, address, phone and email are printed from the details saved in Studio. The rows say what coconenne and Gumroad each do. They
// do not say who is the 販売業者 in the sense of the law: that is not settled (docs/DECISIONS.md, DEC-136), and Gumroad's own terms are quoted as such.
import type { PolicyText } from './types.ts';

export const japanLegalTitle = '特定商取引法に基づく表記';
export const japanLegalText: PolicyText = {
  title: japanLegalTitle,
  description: 'coconenneが制作し、Gumroadで販売しているデジタル商品についてのご案内です。',
  summary: ['商品の企画・制作とサポートはcoconenneが、購入手続きとお支払い、ファイルのお渡しはGumroadが行います。'],
  clauses: [
    { id: 'maker', title: '商品の企画・制作、コンテンツ提供者', body: ['{{business.name}}', '商品の企画と制作、商品の説明、利用ライセンスの提供、商品に関するお問い合わせへの対応を行います。'] },
    { id: 'store', title: '販売・決済処理', body: ['Gumroad, Inc.（アメリカ）', '購入手続き、お支払いの処理、ファイルのお渡し、決済に関する返金を行います。Gumroadは利用規約で、自社を再販売者および決済上の販売者（merchant of record）と定めています。'] },
    { id: 'representative', title: '運営責任者', body: ['{{business.representative}}'] },
    { id: 'address', title: '所在地', body: ['{{business.address}}'] },
    { id: 'phone', title: '電話番号', body: ['{{support.phone}}', '受付時間：{{support.hours}}', '韓国国内の番号です。つながらない場合や、韓国以外からのお問い合わせは、下記のメールをご利用ください。'] },
    { id: 'contact', title: 'お問い合わせ窓口', body: ['{{support.email}}'] },
    { id: 'price', title: '販売価格', body: ['各商品ページに米ドルで表示した価格です。割引により変わることがあります。最終的な金額は、Gumroadの決済画面に表示されます。日本円でのご請求額は、カード会社などの為替レートによって異なります。'] },
    { id: 'extra-costs', title: '商品代金以外の必要料金', body: ['お住まいの地域の税金が加わることがあり、その金額はGumroadの決済画面に表示されます。', 'インターネットの通信料と、印刷する場合の費用はお客様のご負担となります。送料はかかりません。'] },
    { id: 'payment-method', title: 'お支払い方法', body: ['Gumroadの決済画面に表示される方法をご利用いただけます。'] },
    { id: 'payment-time', title: 'お支払い時期', body: ['ご購入の手続きの際にお支払いいただきます。実際の引き落とし日は、カード会社などによって異なります。'] },
    { id: 'delivery-time', title: '商品の引渡し時期', body: ['お支払いの手続きが完了した後、すぐにダウンロードできます。'] },
    { id: 'delivery-method', title: '商品の提供方法', body: ['Gumroadのダウンロードページと、ご購入時に届くメールの案内から、PDFファイルを受け取ります。紙の商品はお送りしません。'] },
    { id: 'returns', title: '返品・キャンセル・返金について', body: ['デジタル商品の性質上、ファイルの提供が始まった後は、お客様のご都合による返品・キャンセル・返金は原則としてお受けしていません。ただし、関係する法令やGumroadのポリシーで認められる場合は、それに従って対応します。',
      'ファイルの破損、誤ったファイルの提供、商品の説明と実際の内容の不一致、ダウンロードができない場合は、返金または問題のないファイルの提供で対応します。二重に決済されたときは、Gumroadが返金の手続きを行います。', '[返金について](/refund)'] },
    { id: 'environment', title: '動作環境', body: ['PDFファイルを表示できるアプリと端末が必要です。書き込みには、PDFへの書き込みに対応したアプリが必要です。', 'ご購入の前に、[無料の教材](/free-workbook)でお使いの端末をご確認ください。'] },
    { id: 'license', title: 'デジタルコンテンツの利用条件', body: ['ご本人のすべての端末での利用、印刷、書き込み、バックアップができます。ファイルをほかの方に渡すことや、インターネットに公開することはできません。', '[利用ライセンス](/license)'] },
  ],
};
