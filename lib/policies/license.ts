import { keepClause } from './reuse.ts';
import type { PolicyVersion } from './types.ts';

/** The own shop (COCONENNE Commerce): accounts, orders and bank transfer on this site. */
const commerce: PolicyVersion = {
  version: 'license-2026-12-27', mode: 'commerce', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '처음 작성한 검토용 초안', en: 'First draft for review' },
  text: {
    ko: {
      title: '이용 라이선스',
      description: '무료 교재와 구매한 PDF 교재, 다이어리로 할 수 있는 일과 할 수 없는 일을 설명합니다.',
      summary: [
        '구매한 파일은 본인의 모든 기기에서 쓰고, 인쇄하고, 필기하고, 백업할 수 있습니다.',
        '구매한 파일을 가족이나 친구를 포함한 다른 사람에게 주거나 인터넷에 올릴 수 없습니다.',
        '무료 교재는 개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다.',
        '직접 쓰고 꾸민 화면이나 사진은 블로그와 SNS에 올려도 됩니다. 빈 양식 전체나 원본 파일은 올릴 수 없습니다.',
        '구매한 상품을 여러 사람이 쓰거나, 무료 교재를 유료 수업에 쓰려면 먼저 문의해 주세요.',
      ],
      clauses: [
        { id: 'scope', title: '적용 범위', body: [
          '이 라이선스는 coconenne이 제공하는 PDF 교재와 PDF 다이어리에 적용합니다.',
          '파일의 저작권은 coconenne이나 해당 권리자에게 있습니다. 이용자는 아래 범위에서 파일을 쓸 권리를 얻습니다.'] },
        { id: 'compare', title: '한눈에 보기', body: [{ label: '상품별 이용 범위', head: ['이용', '무료 교재', '구매한 교재와 다이어리'], rows: [
          ['개인 학습과 기록', '가능', '가능'],
          ['본인의 여러 기기에서 사용', '가능', '가능 (기기 수 제한 없음)'],
          ['본인이 쓸 인쇄', '가능', '가능'],
          ['필기와 개인용 편집', '가능', '가능'],
          ['개인 백업', '가능', '가능 (공개되지 않은 곳)'],
          ['학교, 도서관, 비영리 모임에서 인쇄해 나누기', '가능 (무료로, 필요한 만큼)', '먼저 문의'],
          ['학원과 유료 강의에서 사용', '먼저 문의', '먼저 문의'],
          ['직접 쓰거나 꾸민 모습을 SNS와 블로그에 올리기', '가능', '가능'],
          ['다른 사람에게 파일 전달', '불가 (페이지 링크 공유는 가능)', '불가'],
          ['인터넷에 파일 올리기', '불가', '불가'],
          ['판매하거나 다른 상품으로 만들기', '불가', '불가'],
        ] }] },
        { id: 'free', title: '무료 교재', body: [
          '개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다. 따로 허락받지 않아도 됩니다.',
          { label: '무료 교재 사용 예', head: ['이런 경우', '가능 여부'], rows: [
            ['선생님이 30부를 인쇄해 반 학생들에게 나눠 주기', '가능'],
            ['도서관, 공공기관, 복지관의 무료 프로그램에서 나눠 주기', '가능'],
            ['돈을 받지 않는 스터디 모임에서 함께 쓰기', '가능'],
            ['다 쓴 교재의 사진과 후기를 올리기', '가능'],
            ['학원 수업, 유료 강의와 유료 모임에서 쓰기', '먼저 문의'],
            ['인쇄물이나 파일을 팔기, 유료 상품에 넣기', '불가'],
          ] },
          '다른 사람에게 소개할 때는 [무료 교재 페이지](/free-workbook)의 링크를 알려 주세요. 누구나 가입하지 않고 받을 수 있습니다.',
          '원본 PDF를 다른 곳에 다시 올리거나 파일로 나눠 주는 것, 저작권과 출처 표시를 지우는 것, 고친 파일을 자신이 만든 것처럼 배포하는 것은 허용하지 않습니다.'] },
        { id: 'paid', title: '구매한 교재와 다이어리', body: ['구매한 분은 다음과 같이 쓸 수 있습니다.', { list: [
          '본인의 휴대전화, 태블릿, 컴퓨터에서 사용. 기기 수는 제한하지 않습니다.', '본인이 쓸 인쇄. 여러 번 인쇄해도 됩니다.', '손글씨, 사진, 스티커를 넣거나 본인이 쓰기 편하게 고치기', '본인만 볼 수 있는 저장 공간이나 클라우드에 백업'] }] },
        { id: 'sharing', title: 'SNS와 블로그에 올리기', body: ['구매한 교재와 다이어리를 쓰는 모습을 자유롭게 보여 주세요. 다음은 허락 없이 올려도 됩니다.', { list: [
          '직접 쓴 손글씨 사진과 공부 인증 사진', '꾸민 다이어리 화면', '블로그와 SNS 후기', '유튜브와 브이로그에서 쓰는 과정을 보여 주는 장면'] },
          '상품 이름이나 coconenne을 함께 적어 주시면 고맙지만 의무는 아닙니다.',
          '다른 사람이 구매하지 않고도 쓸 수 있게 되는 게시물은 올릴 수 없습니다. 다음이 그런 경우입니다.', { list: [
          '원본 PDF나 받을 수 있는 링크', '빈 양식 전체나 상품을 대신할 만큼 많은 페이지', '그대로 인쇄해 쓸 수 있는 고해상도 스캔', '양식만 뽑아낸 템플릿']}] },
        { id: 'not-allowed', title: '허용하지 않는 이용', body: ['구매한 파일로 다음 행위를 할 수 없습니다. 원본뿐 아니라 고친 파일, 일부 페이지, 아직 쓰지 않은 내지도 마찬가지입니다.', { list: [
          '가족, 친구를 포함한 다른 사람에게 파일이나 인쇄물을 주거나 함께 쓰는 행위. 공동구매한 뒤 파일을 나누는 것도 포함합니다.', '공개 클라우드, 카페, 메신저 대화방, SNS 등에 파일을 올리거나 받을 수 있는 링크를 공유하는 행위', '파일이나 인쇄물을 팔거나 빌려주거나 다시 배포하는 행위', '디자인이나 문구를 뽑아 다른 교재, 템플릿, 상품을 만드는 행위', '브랜드나 이용 안내를 지우고 자신이 만든 것처럼 표시하는 행위'] }] },
        { id: 'organizations', title: '학교, 학원, 회사', body: ['구매한 상품을 수업이나 업무에서 여러 사람이 쓰려면 별도의 허락이 필요합니다. 사용할 곳, 인원, 상품을 적어 문의해 주세요. 정해진 가격이나 조건은 없으며, 내용을 확인한 뒤 안내합니다.', { seller: 'contact' }] },
        { id: 'other-products', title: '글꼴과 앱', body: [
          '이 라이선스는 글꼴과 앱에는 적용하지 않습니다. 글꼴을 내놓을 때는 글꼴 라이선스를 따로 마련하고, 앱에는 각 앱의 이용 조건이 적용됩니다.',
          'PDF에 들어 있는 글꼴이나 그림을 따로 꺼내 쓰는 것은 허용하지 않습니다.'] },
        { id: 'in-file', title: '파일 안의 이용 안내', body: ['일부 상품에는 파일 안에도 이용 안내가 있습니다. 파일 안의 안내와 이 페이지의 내용이 다르면 구매한 분에게 유리한 내용을 적용합니다.', '이 라이선스가 바뀌어도 이미 구매한 분의 이용 범위는 줄지 않습니다.'] },
        { id: 'law', title: '법령이 허용하는 이용', body: ['저작권법이 허용하는 이용은 이 라이선스로 제한하지 않습니다. 제3자의 라이선스가 적용되는 요소는 그 조건을 따릅니다.'] },
        { id: 'violation', title: '허락 없이 이용한 경우', body: ['허락 없이 파일을 나누거나 판매한 것을 알게 되면 먼저 멈추고 지우도록 요청합니다. 피해가 크거나 계속되면 법령에 따라 대응할 수 있습니다. 실수로 올렸거나 허용되는지 헷갈리면 편하게 문의해 주세요.'] },
      ],
    },
    en: {
      title: 'License',
      description: 'What you can and can’t do with free workbooks and with the PDF workbooks and diaries you buy.',
      summary: [
        'You can use files you buy on all of your own devices, and print, write on and back them up.',
        'You can’t give files you buy to other people, including family and friends, or put them online.',
        'You can freely print free workbooks for personal study and non-profit education, and hand out as many copies as your class needs at no charge.',
        'You can post photos and screens of pages you’ve written on or decorated. You can’t post complete blank pages or the original file.',
        'Contact us first if a group will use a product you bought, or if you’d like to use a free workbook in paid classes.',
      ],
      clauses: [
        { id: 'scope', title: 'What this covers', body: [
          'This license covers PDF workbooks and PDF diaries provided by coconenne.',
          'The copyright in the files belongs to coconenne or its respective owners. You get the right to use the files as described below.'] },
        { id: 'compare', title: 'At a glance', body: [{ label: 'Permitted use by product', head: ['Use', 'Free workbooks', 'Workbooks and diaries you buy'], rows: [
          ['Personal study and journaling', 'Yes', 'Yes'],
          ['Use on several devices of your own', 'Yes', 'Yes (no device limit)'],
          ['Printing for yourself', 'Yes', 'Yes'],
          ['Writing on it and personal edits', 'Yes', 'Yes'],
          ['Personal backup', 'Yes', 'Yes (somewhere private)'],
          ['Printing and handing out at schools, libraries and non-profit groups', 'Yes (free of charge, as many as needed)', 'Ask first'],
          ['Commercial academies and paid classes', 'Ask first', 'Ask first'],
          ['Posting pages you’ve written on or decorated on social media and blogs', 'Yes', 'Yes'],
          ['Giving the file to someone else', 'No (you can share the page link)', 'No'],
          ['Putting the file online', 'No', 'No'],
          ['Selling it or turning it into another product', 'No', 'No'],
        ] }] },
        { id: 'free', title: 'Free workbooks', body: [
          'You can freely print them for personal study and non-profit education, and hand out as many copies as your class needs at no charge. You don’t need to ask.',
          { label: 'Examples for free workbooks', head: ['Situation', 'Allowed?'], rows: [
            ['A teacher prints 30 copies for their class', 'Yes'],
            ['Handing out copies in a free program at a library, public body or community center', 'Yes'],
            ['Using it together in a study group that charges nothing', 'Yes'],
            ['Posting photos and a review of your finished workbook', 'Yes'],
            ['Classes at a commercial academy, paid courses and paid groups', 'Ask first'],
            ['Selling copies or the file, or including it in a paid product', 'No'],
          ] },
          'To recommend one, share the link to the [free workbook page](/free-workbook). Anyone can download it there without signing up.',
          'You can’t upload the original PDF elsewhere, pass it on as a file, remove the copyright or source notice, or distribute an edited version as your own.'] },
        { id: 'paid', title: 'Workbooks and diaries you buy', body: ['As the buyer, you can:', { list: [
          'use the file on your own phones, tablets and computers, with no limit on the number', 'print it for yourself, as many times as you like', 'add handwriting, photos and stickers, or adapt it for your own use', 'back it up to storage or a cloud that only you can see'] }] },
        { id: 'sharing', title: 'Posting on social media and blogs', body: ['Please feel free to show how you use the workbooks and diaries you buy. You don’t need to ask before posting:', { list: [
          'photos of your own handwriting and study progress', 'diary pages you’ve decorated', 'reviews on blogs and social media', 'scenes in videos and vlogs that show how you use it'] },
          'It’s kind of you to mention the product or coconenne, but you don’t have to.',
          'You can’t post anything that lets other people use the product without buying it, such as:', { list: [
          'the original PDF or a link to download it', 'complete blank pages, or enough pages to replace the product', 'high-resolution scans that can be printed and used', 'templates extracted from it']}] },
        { id: 'not-allowed', title: 'What isn’t allowed', body: ['You can’t do the following with a file you’ve bought. This also goes for edited files, single pages and blank pages.', { list: [
          'Give the file or printed copies to other people, including family and friends, or share the use of it. That includes splitting a group purchase.', 'Upload the file to a public cloud, online community, group chat or social media, or share a link that lets others download it', 'Sell, rent out or redistribute the file or printed copies', 'Take the designs or text to make another workbook, template or product', 'Remove the brand or license notice and present the file as your own work'] }] },
        { id: 'organizations', title: 'Schools, academies and companies', body: ['If several people will use a product you buy in a class or at work, you need separate permission. Tell us where it will be used, by how many people, and which product. There’s no set price or standard terms; we’ll reply once we’ve looked at your request.', { seller: 'contact' }] },
        { id: 'other-products', title: 'Fonts and apps', body: [
          'This license doesn’t cover fonts or apps. When we release a font, it will have its own font license. Each app has its own terms.',
          'You can’t extract fonts or pictures from a PDF to use them separately.'] },
        { id: 'in-file', title: 'Notices inside the files', body: ['Some products also have a license notice inside the file. If that notice and this page differ, whichever is better for the buyer applies.', 'If this license changes, what you can do with products you’ve already bought won’t be reduced.'] },
        { id: 'law', title: 'Uses the law allows', body: ['This license doesn’t limit uses that copyright law allows. Elements under a third party’s license follow that license.'] },
        { id: 'violation', title: 'Use without permission', body: ['If we learn that a file was shared or sold without permission, we’ll first ask for it to stop and be removed. If the harm is serious or continues, we may take legal steps. If you uploaded something by mistake or aren’t sure what’s allowed, just ask.'] },
      ],
    },
  },
};

/** Paid products are sold on outside stores; earlier direct purchases keep their rules. */
const { ko, en } = commerce.text;
const external: PolicyVersion = {
  version: 'license-2026-12-27-external', mode: 'external', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: 'Gumroad 등 외부 판매처에서 산 상품에도 적용됨을 밝힌 검토용 초안', en: 'Draft for review: also covers products bought on outside stores such as Gumroad' },
  text: {
    ko: {
      title: ko.title,
      description: '무료 교재와 유료 PDF 교재, 다이어리로 할 수 있는 일과 할 수 없는 일을 설명합니다. 어디에서 샀는지와 관계없이 적용합니다.',
      summary: ['Gumroad에서 샀든 coconenne에서 직접 샀든 같은 이용 범위를 적용합니다.', ...ko.summary],
      clauses: [
        keepClause(ko, 'scope', { body: [
          '이 라이선스는 coconenne이 만든 PDF 교재와 PDF 다이어리에 적용합니다. 사이트에서 받은 무료 교재, Gumroad 같은 외부 판매처에서 산 상품, 예전에 coconenne에서 직접 산 상품이 모두 포함됩니다.',
          '파일의 저작권은 coconenne이나 해당 권리자에게 있습니다. 이용자는 아래 범위에서 파일을 쓸 권리를 얻습니다.'] }),
        { id: 'stores', title: '외부 판매처에서 산 상품', body: [
          'Gumroad에서 산 파일의 이용 범위도 이 라이선스를 따릅니다. 상품 페이지에 더 넓은 이용을 허락한다고 적혀 있으면 그 내용을 적용합니다.',
          '결제, 계정, 파일을 다시 받는 방법에는 판매처의 약관이 적용됩니다. 구매를 증명해야 할 때는 판매처에서 받은 영수증을 쓰면 됩니다.'] },
        ...['compare', 'free', 'paid', 'sharing', 'not-allowed', 'organizations', 'other-products'].map((id) => keepClause(ko, id)),
        keepClause(ko, 'in-file', { body: [...ko.clauses.find(({ id }) => id === 'in-file')!.body, '판매 방식이 바뀌기 전에 coconenne에서 직접 산 분의 이용 범위도 그대로입니다.'] }),
        keepClause(ko, 'law'), keepClause(ko, 'violation'),
      ],
    },
    en: {
      title: en.title,
      description: 'What you can and can’t do with our free workbooks and with the PDF workbooks and diaries you buy, wherever you bought them.',
      summary: ['The same license applies whether you bought on Gumroad or directly from coconenne.', ...en.summary],
      clauses: [
        keepClause(en, 'scope', { body: [
          'This license covers the PDF workbooks and PDF diaries that coconenne makes: free workbooks from this site, products bought on outside stores such as Gumroad, and products bought directly from coconenne in the past.',
          'The copyright in the files belongs to coconenne or its respective owners. You get the right to use the files as described below.'] }),
        { id: 'stores', title: 'Products bought on outside stores', body: [
          'This license also sets out how you can use files bought on Gumroad. If the product page there allows more, you can do what it allows.',
          'The store’s own terms cover payment, your account there and downloading again. If you need to show that you bought a product, the store’s receipt is enough.'] },
        ...['compare', 'free', 'paid', 'sharing', 'not-allowed', 'organizations', 'other-products'].map((id) => keepClause(en, id)),
        keepClause(en, 'in-file', { body: [...en.clauses.find(({ id }) => id === 'in-file')!.body, 'If you bought directly from coconenne before we changed how we sell, what you can do with those files stays the same.'] }),
        keepClause(en, 'law'), keepClause(en, 'violation'),
      ],
    },
  },
};

/** Newest first. */
export const license: readonly PolicyVersion[] = [external, commerce];
