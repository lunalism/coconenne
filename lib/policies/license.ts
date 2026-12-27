import type { PolicyVersion } from './types.ts';

export const license: readonly PolicyVersion[] = [{
  version: 'license-2026-12-27', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '처음 작성한 검토용 초안', en: 'First draft for review' },
  text: {
    ko: {
      title: '이용 라이선스',
      description: '무료 교재와 구매한 PDF 교재, 다이어리로 할 수 있는 일과 할 수 없는 일을 설명합니다.',
      summary: [
        '구매한 파일은 본인의 모든 기기에서 쓰고, 인쇄하고, 필기하고, 백업할 수 있습니다.',
        '구매한 파일을 가족이나 친구를 포함한 다른 사람에게 주거나 인터넷에 올릴 수 없습니다.',
        '무료 교재를 소개할 때는 파일 대신 다운로드 페이지의 링크를 공유해 주세요.',
        '학교, 학원, 회사에서 여러 사람이 쓰려면 먼저 문의해 주세요.',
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
          ['비영리 교육에서 사용', '가능', '먼저 문의'],
          ['다른 사람에게 파일 전달', '불가 (페이지 링크 공유는 가능)', '불가'],
          ['인터넷에 파일 올리기', '불가', '불가'],
          ['판매하거나 다른 상품으로 만들기', '불가', '불가'],
        ] }] },
        { id: 'free', title: '무료 교재', body: [
          '개인 학습과 비영리 교육에 쓸 수 있고, 필요한 만큼 인쇄할 수 있습니다. 비영리 교육에서는 수업에 쓸 인쇄물을 나눠 줄 수 있습니다.',
          '다른 사람에게 소개할 때는 [무료 교재 페이지](/free-workbook)의 링크를 알려 주세요. 누구나 가입하지 않고 받을 수 있습니다.',
          '원본 PDF를 다른 곳에 올리거나 파일로 나눠 주는 것, 판매하거나 유료 상품에 넣는 것은 허용하지 않습니다.'] },
        { id: 'paid', title: '구매한 교재와 다이어리', body: ['구매한 분은 다음과 같이 쓸 수 있습니다.', { list: [
          '본인의 휴대전화, 태블릿, 컴퓨터에서 사용. 기기 수는 제한하지 않습니다.', '본인이 쓸 인쇄. 여러 번 인쇄해도 됩니다.', '손글씨, 사진, 스티커를 넣거나 본인이 쓰기 편하게 고치기', '본인만 볼 수 있는 저장 공간이나 클라우드에 백업'] }] },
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
        'To recommend a free workbook, please share the link to its download page instead of the file.',
        'For use by a group at a school, academy or company, contact us first.',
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
          ['Non-profit education', 'Yes', 'Ask first'],
          ['Giving the file to someone else', 'No (you can share the page link)', 'No'],
          ['Putting the file online', 'No', 'No'],
          ['Selling it or turning it into another product', 'No', 'No'],
        ] }] },
        { id: 'free', title: 'Free workbooks', body: [
          'You can use them for personal study and non-profit education, and print as many copies as you need. In non-profit education, you can hand out printed copies for the class.',
          'To recommend one, share the link to the [free workbook page](/free-workbook). Anyone can download it there without signing up.',
          'You can’t upload the original PDF elsewhere, pass it on as a file, sell it or include it in a paid product.'] },
        { id: 'paid', title: 'Workbooks and diaries you buy', body: ['As the buyer, you can:', { list: [
          'use the file on your own phones, tablets and computers, with no limit on the number', 'print it for yourself, as many times as you like', 'add handwriting, photos and stickers, or adapt it for your own use', 'back it up to storage or a cloud that only you can see'] }] },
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
}];
