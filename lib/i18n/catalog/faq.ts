// The questions page (/faq): shown only while Studio → 검색·AI 노출 has it switched on. Pure module.
//
// Each answer says only what a product page, the refund policy or the licence already says; when one of those changes, change
// it here. Questions answered on the free workbooks' and Mellow's own pages are not repeated: the page links there instead.
// No prices: they are on the product pages, read live.
import type { Locale } from '../config.ts';

export type FaqItem = { q: string; a: string; /** The answer once a diary has a Japanese PDF, published in Studio (P4.12). */ withJapanese?: string; /** Where to read on, on this site. */ link?: { href: string; label: string } };
export type FaqGroup = { id: string; title: string; items: readonly FaqItem[] };
export type FaqCopy = { title: string; description: string; intro: string; groups: readonly FaqGroup[]; more: { title: string; links: readonly { href: string; label: string }[] } };

export const faqCopy: Record<Locale, FaqCopy> = {
  ko: {
    title: '자주 묻는 질문',
    description: 'coconenne의 손글씨 교재와 디지털 다이어리를 고르고, 구매하고, 쓰는 방법과 환불, 이용 범위를 모았습니다.',
    intro: '고르기부터 구매, 이용 범위와 환불까지 모았습니다.',
    groups: [
      { id: 'brand', title: 'coconenne', items: [
        { q: 'coconenne(코코넨네)는 무엇을 만드는 곳인가요?', a: 'Chris가 혼자 기획하고 만드는 브랜드입니다. 손글씨 교재와 디지털 다이어리, iPhone 브이로그 앱 Mellow를 만들고 서체 FUMIUNE를 개발하고 있습니다.', link: { href: '/about', label: 'Chris 소개' } },
        { q: '회원가입을 해야 하나요?', a: '아니요. 이 사이트에는 방문자 회원가입이 없습니다. 유료 상품은 Gumroad에서 구매하고, 무료 교재는 로그인 없이 받습니다.' },
      ] },
      { id: 'workbooks', title: '월간 손글씨 교재', items: [
        { q: '‘365일 일본어 바른 글씨 습관’은 어떤 교재인가요?', a: '일본어 글씨를 매일 따라 쓰며 다듬는 PDF 교재입니다. 1월호부터 12월호까지 열두 권이며, 하루 3쪽씩 단어 5개, 일상 표현 3개, 응용 문장 1개를 씁니다. 해설은 한국어입니다.', link: { href: '/books', label: '월간 교재 보기' } },
        { q: '1월호부터 순서대로 사야 하나요?', a: '아니요. 달마다 따로 고를 수 있습니다. 여섯 달과 열두 달 묶음도 있습니다.' },
        { q: '무료 교재와 월간 교재는 무엇이 다른가요?', a: '무료 교재는 히라가나와 가타카나부터 다시 시작하는 83쪽, 30일 과정입니다. 월간 교재는 그 달의 주제에 맞춘 단어와 문장을 날마다 이어 씁니다. 글자부터 다듬고 싶다면 무료 교재를 먼저 써 보세요.', link: { href: '/free-workbook', label: '무료 교재 받기' } },
        { q: '한국어 손글씨 교재도 있나요?', a: '네. 영어로 해설한 교재와 일본어로 해설한 교재가 따로 있습니다. 서로 번역본이 아니라 각각의 학습자를 위해 만든 다른 교재입니다.' },
      ] },
      { id: 'diaries', title: '디지털 다이어리', items: [
        { q: '날짜형과 만년형은 무엇이 다른가요?', a: '날짜형은 2027년 1월부터의 날짜와 요일이 적혀 있습니다. 만년형은 날짜가 비어 있어 원하는 달에 시작하고 직접 적습니다.', link: { href: '/diaries', label: '다이어리 고르기' } },
        { q: '어떤 기간이 있나요?', a: '날짜형은 1년부터 5년까지, 만년형은 6개월과 1년부터 5년까지 있습니다. 모두 11종입니다.' },
        { q: '2년부터 5년짜리 다이어리는 어떻게 쓰나요?', a: '한 페이지에 여러 해의 같은 날짜가 모여 있습니다. 해마다 같은 날의 칸에 적어 가며 지난해의 오늘과 나란히 볼 수 있습니다.' },
        { q: '색상마다 따로 사야 하나요?', a: '아니요. 한 번 구매하면 다섯 가지 색상의 PDF를 모두 받습니다.' },
        { q: '한국어판과 영어판은 무엇이 다른가요?', a: 'PDF 안에 적힌 글의 언어가 다릅니다. 구매 버튼에서 판을 고르며, 두 판은 따로 판매합니다.' },
        { q: '어떤 앱에서 쓸 수 있나요?', a: 'PDF에 손글씨를 쓸 수 있는 앱에서 열면 됩니다. 페이지 사이를 오가는 링크가 들어 있지만, 링크가 열리는 방식은 앱에 따라 다를 수 있습니다. 구매하기 전에 무료 샘플로 확인해 보세요.' },
      ] },
      { id: 'buying', title: '구매와 다운로드', items: [
        { q: '어디에서 구매하나요?', a: '상품 페이지의 구매 버튼을 누르면 Gumroad의 상품 페이지가 열립니다. 결제와 세금, 파일 전달은 Gumroad가 맡습니다.' },
        { q: '왜 가격이 달러로 표시되나요?', a: 'Gumroad에서 달러로 판매하기 때문입니다. 원화로 청구되는 금액은 결제할 때의 환율과 세금, 카드사 수수료에 따라 달라질 수 있습니다.' },
        { q: '파일을 다시 받을 수 있나요?', a: '네. 구매할 때 이메일로 받은 영수증의 링크나 Gumroad 라이브러리에서 다시 받을 수 있습니다.' },
        { q: '종이책이 배송되나요?', a: '아니요. 모든 상품은 PDF 파일이며 배송되는 물건은 없습니다.' },
      ] },
      { id: 'use', title: '이용 범위와 환불', items: [
        { q: '여러 기기에서 쓰거나 인쇄해도 되나요?', a: '네. 구매한 본인의 기기라면 수에 제한이 없고, 본인이 쓸 용도로 여러 번 인쇄해도 됩니다.', link: { href: '/license', label: '이용 라이선스' } },
        { q: '가족이나 친구와 파일을 함께 써도 되나요?', a: '구매한 파일은 가족과 친구를 포함해 다른 사람에게 주거나 함께 쓸 수 없습니다.' },
        { q: '직접 쓴 페이지를 SNS에 올려도 되나요?', a: '네. 직접 쓰거나 꾸민 모습은 자유롭게 올려도 됩니다. 원본 파일이나 빈 양식 전체는 올릴 수 없습니다.' },
        { q: '환불받을 수 있나요?', a: '디지털 상품이라 제공이 시작된 뒤에는 관련 법령이 허용하는 범위에서 단순 변심 환불이 제한됩니다. 파일이 손상되었거나 상품이 설명과 다르면 받은 뒤에도 환불이나 정상 파일로 해결해 드립니다.', link: { href: '/refund', label: '환불 정책' } },
      ] },
    ],
    more: { title: '다른 질문', links: [{ href: '/free-workbook', label: '무료 일본어 손글씨 교재에 관한 질문' }, { href: '/apps/mellow', label: 'Mellow에 관한 질문' }, { href: '/apps/mellow/support', label: 'Mellow 지원' }] },
  },
  en: {
    title: 'Questions and answers',
    description: 'How to choose, buy and use coconenne’s Korean handwriting workbooks and digital diaries, with refunds and the license in plain words.',
    intro: 'Choosing, buying, using and refunds, in one place.',
    groups: [
      { id: 'brand', title: 'coconenne', items: [
        { q: 'What is coconenne?', a: 'A small brand designed and run by one person, Chris. It makes handwriting workbooks, digital diaries and Mellow, a vlog app for iPhone, and is developing the FUMIUNE typeface.', link: { href: '/about', label: 'About Chris' } },
        { q: 'Do I need an account on this site?', a: 'No. There is no visitor sign-up here. Paid products are bought on Gumroad, and the free workbook downloads without signing in.' },
      ] },
      { id: 'workbooks', title: 'Monthly Korean workbooks', items: [
        { q: 'What is 365 Days of Beautiful Korean Handwriting?', a: 'Twelve monthly PDF workbooks for writing Korean by hand every day, explained in English. Each dated lesson has themed words, short everyday phrases, one grammar point and writing practice.', link: { href: '/books', label: 'See the workbooks' } },
        { q: 'Do I have to start with January?', a: 'No. Each month is sold on its own, so you can start with any of them. There are also six-month and twelve-month sets.' },
        { q: 'Should I start with the free workbook or a monthly one?', a: 'If Hangul is new to you, start with the free one: 83 pages that begin with how the letters work. The monthly workbooks have you writing words and sentences from the first day.', link: { href: '/free-workbook/korean-handwriting', label: 'Get the free workbook' } },
        { q: 'Are the English and Japanese versions translations of each other?', a: 'No. The workbooks explained in Japanese are a separate product with their own lessons.' },
      ] },
      { id: 'diaries', title: 'Digital diaries', items: [
        { q: 'Is it a planner or a journal?', a: 'A journal. A day has room for a photo and a few lines about it. It isn’t built around schedules or to-do lists.', link: { href: '/diaries', label: 'Choose a diary' } },
        { q: 'What is the difference between dated and undated?', a: 'Dated diaries have the dates and weekdays printed, starting in January 2027. Undated ones leave the date blank, so you can start in any month.' },
        { q: 'Which lengths are there?', a: 'Dated diaries cover one to five years. Undated ones come in six months and one to five years. That makes eleven in all.' },
        { q: 'How does a five-year diary work?', a: 'One page holds the same day of every year. You fill in one space a year and see what you wrote on that day before.' },
        { q: 'Do I buy each color separately?', a: 'No. One purchase includes the PDF in all five colors.' },
        { q: 'Which apps can I use?', a: 'Any app that lets you write on a PDF. The pages are linked to one another, but how links open depends on the app. Try the free sample first.' },
        { q: 'Is the diary in English?', a: 'There is an English edition and a Korean edition, sold separately. The purchase button says which one it is.' },
      ] },
      { id: 'buying', title: 'Buying and downloading', items: [
        { q: 'Where do I buy?', a: 'The button on each product page opens that product on Gumroad, which handles payment, tax and delivery of the file.' },
        { q: 'Can I download a file again?', a: 'Yes. Use the link in the receipt you were emailed, or your Gumroad library.' },
        { q: 'Will I receive a printed book?', a: 'No. Everything is a PDF. Nothing is shipped.' },
      ] },
      { id: 'use', title: 'License and refunds', items: [
        { q: 'Can I print it and use it on several devices?', a: 'Yes. Use what you buy on all of your own devices, and print it for yourself as often as you like.', link: { href: '/license', label: 'License' } },
        { q: 'Can I share a file I bought?', a: 'No. Files you buy can’t be given to other people, including family and friends, or put online.' },
        { q: 'Can I post pages I’ve written on?', a: 'Yes. Photos and screens of pages you’ve written on or decorated are fine. Complete blank pages and the original file are not.' },
        { q: 'Can I get a refund?', a: 'These are digital products, so once delivery has begun, refunds for a change of mind are limited as far as the law allows. If a file is damaged or isn’t as described, we’ll replace it or refund you even after you’ve received it.', link: { href: '/refund', label: 'Refund policy' } },
      ] },
    ],
    more: { title: 'More questions', links: [{ href: '/free-workbook/korean-handwriting', label: 'About the free Korean workbook' }, { href: '/apps/mellow', label: 'About Mellow' }, { href: '/apps/mellow/support', label: 'Mellow support' }] },
  },
  ja: {
    title: 'よくあるご質問',
    description: 'coconenneの韓国語の手書き練習帳とデジタル手帳・日記について、選び方、購入方法、使える範囲、返金をまとめました。',
    intro: '選び方から購入、使える範囲、返金までをまとめました。',
    groups: [
      { id: 'brand', title: 'coconenne', items: [
        { q: 'coconenneは何をつくっていますか？', a: 'Chrisがひとりで企画し、制作しているブランドです。手書きの練習帳、デジタルダイアリー、iPhoneのVlogアプリMellowをつくり、書体FUMIUNEを開発しています。', link: { href: '/about', label: 'Chrisについて' } },
        { q: '会員登録は必要ですか？', a: 'いいえ。このサイトに会員登録はありません。有料の商品はGumroadで購入していただきます。' },
      ] },
      { id: 'workbooks', title: '韓国語の手書き練習帳', items: [
        { q: '月刊の練習帳はどんな内容ですか？', a: '毎日ひとつのテーマで韓国語を手で書くPDFの練習帳です。1日3ページで、単語5つ、表現3つ、例文1つを練習し、文法を確かめてから自分の文を書きます。解説は日本語です。', link: { href: '/books', label: '練習帳を見る' } },
        { q: '1月号から始めないといけませんか？', a: 'いいえ。月ごとに選べるので、どの号からでも始められます。6か月分と12か月分のセットもあります。' },
        { q: 'ハングルが読めなくても使えますか？', a: '文字から始める方には、先に無料の「はじめての30日間」をおすすめします。文字のしくみ、子音と母音、パッチムから練習します。', link: { href: '/free-workbook/korean-handwriting-ja', label: '無料の練習帳を見る' } },
        { q: '英語解説の練習帳と同じ内容ですか？', a: 'いいえ。日本語解説の練習帳は、日本語で学ぶ方のためにつくった別の商品です。' },
      ] },
      { id: 'diaries', title: 'デジタル手帳・日記', items: [
        { q: '日本語版はありますか？', a: 'まだありません。PDFの中の文章は、韓国語版が韓国語、英語版が英語です。購入ボタンで版をお選びください。', withJapanese: 'はい。日本語版があるダイアリーは、商品ページの「PDFの言語」で日本語版を選べます。', link: { href: '/diaries', label: 'ダイアリーを選ぶ' } },
        { q: '日付入りと日付なしは何が違いますか？', a: '日付入りは2027年1月からの日付と曜日が印刷されています。日付なしは空欄なので、好きな月から始めて自分で書き込みます。' },
        { q: 'どの期間がありますか？', a: '日付入りは1年から5年まで、日付なしは6か月と1年から5年まで、全部で11種類です。' },
        { q: '5年日記はどう使いますか？', a: '1ページに5年分の同じ日が並んでいます。毎年ひとつの欄に書き、前の年の同じ日と見比べられます。' },
        { q: '予定の管理に使えますか？', a: '1日に写真1枚と数行を残す、記録のためのダイアリーです。予定表やToDoリストを中心にしたつくりではありません。' },
        { q: '色ごとに購入しますか？', a: 'いいえ。1回のご購入で、全5色のPDFを受け取れます。' },
        { q: 'どのアプリで使えますか？', a: 'PDFに手書きできるアプリで開いてください。ページ間のリンクが入っていますが、リンクの開き方はアプリによって異なる場合があります。購入前に無料サンプルでお試しください。' },
      ] },
      { id: 'buying', title: '購入とダウンロード', items: [
        { q: 'どこで購入しますか？', a: '各商品ページのボタンからGumroadの商品ページへ進みます。お支払い、税金、ファイルのお渡しはGumroadが行います。' },
        { q: '価格がドルで表示されるのはなぜですか？', a: 'Gumroadで米ドルで販売しているためです。円での請求額は、お支払い時の為替レート、税金、カード会社の手数料によって変わることがあります。' },
        { q: 'もう一度ダウンロードできますか？', a: 'はい。購入時にメールで届く領収書のリンク、またはGumroadのライブラリから受け取れます。' },
        { q: '紙の本が届きますか？', a: 'いいえ。すべてPDFで、お届けする品物はありません。' },
      ] },
      { id: 'use', title: '使える範囲と返金', items: [
        { q: '印刷したり、複数の端末で使ったりできますか？', a: 'はい。ご自身の端末なら数に制限はなく、ご自身が使うために何度でも印刷できます。', link: { href: '/license', label: '利用ライセンス' } },
        { q: '購入したファイルを家族や友人に渡せますか？', a: 'いいえ。ご家族やご友人を含め、ほかの方に渡すことはできません。' },
        { q: '書いたページをSNSに載せてもいいですか？', a: 'はい。ご自身で書いたり飾ったりした画面や写真は載せていただけます。元のファイルや、何も書いていないページ全体は載せられません。' },
        { q: '返金してもらえますか？', a: 'デジタル商品のため、提供が始まった後は、法令が認める範囲で、お客様のご都合による返金が制限されます。ファイルの破損や、説明と内容の違いがある場合は、受け取った後でも返金または正しいファイルで対応します。', link: { href: '/refund', label: '返金について' } },
      ] },
    ],
    more: { title: 'そのほかのご質問', links: [{ href: '/apps/mellow', label: 'Mellowについてのご質問' }, { href: '/apps/mellow/support', label: 'Mellowのサポート' }] },
  },
};

/** The groups as they are true now: an answer about the Japanese diaries follows what is really on the shelf. */
export const faqGroups = (locale: Locale, japaneseDiary: boolean): readonly FaqGroup[] => faqCopy[locale].groups.map((group) => ({ ...group, items: group.items.map(({ withJapanese, ...item }) => (japaneseDiary && withJapanese ? { ...item, a: withJapanese } : item)) }));
