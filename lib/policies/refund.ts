import { channelBlocks, channelLines } from './payment-channels.ts';
import { jaChange, japanese } from './ja.ts';
import { keepClause } from './reuse.ts';
import type { PolicyVersion } from './types.ts';

/** The own shop (COCONENNE Commerce): accounts, orders and bank transfer on this site. */
const commerce: PolicyVersion = {
  version: 'refund-2026-12-27', mode: 'commerce', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '처음 작성한 검토용 초안', en: 'First draft for review' },
  text: {
    ko: {
      title: '환불 정책',
      description: '디지털 상품을 환불받을 수 있는 경우와 신청 방법, 처리 기한을 설명합니다.',
      summary: [
        '파일 전체를 받은 것이 확인되기 전에는 단순 변심으로도 환불받을 수 있습니다.',
        '정상적으로 받은 뒤에는 단순 변심 환불이 제한될 수 있습니다. 주문하기 전에 미리보기를 확인해 주세요.',
        '파일에 문제가 있거나 상품이 설명과 다르면 받은 뒤에도 환불받을 수 있습니다.',
        '환불은 요청한 날부터 3영업일 안에 처리합니다.',
      ],
      clauses: [
        { id: 'overview', title: '한눈에 보기', body: [{ label: '상황별 환불 기준', head: ['상황', '환불'], rows: [
          ['입금하기 전', '주문 상세에서 바로 취소'],
          ['입금했지만 파일을 받지 않음', '단순 변심도 전액 환불'],
          ['받다가 실패했거나 중단됨', '받지 않은 것으로 보며, 단순 변심도 전액 환불'],
          ['파일 전체를 정상적으로 받음', '단순 변심 환불은 제한될 수 있음'],
          ['파일이 손상되었거나 열리지 않음, 다른 상품이 옴, 설명과 다름', '받은 뒤에도 환불'],
          ['두 번 입금했거나 더 많이 입금함', '더 낸 금액 환불'],
          ['파일을 제공하지 못함', '전액 환불'],
        ] }] },
        { id: 'before', title: '파일을 받기 전', body: ['파일 전체를 받은 것이 확인되기 전에는 이유와 관계없이 환불을 요청할 수 있습니다. 위약금은 없습니다.'] },
        { id: 'receipt', title: '파일을 받은 것으로 보는 기준', body: [
          '파일 전체가 손상 없이 브라우저에 도착해, 크기와 내용이 원본과 같은 것이 확인된 때를 ‘받은 때’로 봅니다.',
          { list: ['다운로드 버튼을 누른 것만으로는 받은 것으로 보지 않습니다.', '받다가 실패하거나 중단된 경우, 끝까지 받았는지 확인되지 않은 경우도 받은 것으로 보지 않습니다.', '다운로드가 진행되는 동안 환불을 요청하면, 그 다운로드는 받은 것으로 기록하지 않습니다.'] },
          '이 기록은 확인을 위한 자료입니다. 받은 기록이 있어도 [파일에 문제가 있을 때의 환불](#remedy)은 요청할 수 있습니다.'] },
        { id: 'after', title: '파일을 받은 뒤', body: [
          '디지털 상품은 정상 다운로드가 완료된 후 단순 변심에 따른 환불이 제한될 수 있습니다. 받은 파일은 돌려받을 수 없기 때문입니다. 전자상거래법도 제공이 시작된 디지털콘텐츠의 청약철회를 제한할 수 있게 합니다.',
          '다음은 단순 변심에 해당합니다.', { list: ['받은 파일을 지움', '사용하지 않음', '기기를 바꿈', '마음에 들지 않거나 취향이 바뀜'] },
          '파일을 지웠거나 기기를 바꿨다면 내 서재에서 다시 받을 수 있습니다.',
          '법령이 정한 제한 표시와 미리보기를 제공하지 않은 상품이라면, 받은 뒤에도 법령에 따라 7일 안에 청약철회를 할 수 있습니다.'] },
        { id: 'remedy', title: '파일이나 상품에 문제가 있을 때', body: [
          '다음의 경우에는 파일을 받은 뒤에도 환불을 요청할 수 있습니다.', { list: ['파일이 손상되었거나 열리지 않음', '주문한 것과 다른 상품을 받음', '상품 설명이나 미리보기와 내용이 다름', '결제했지만 파일을 받을 수 없음'] },
          '파일을 받은 날부터 3개월 이내, 문제를 안 날 또는 알 수 있었던 날부터 30일 이내에 요청해 주세요.',
          '원하시면 환불 대신 정상 파일로 바꿔 드립니다. 문제를 확인하려고 기기나 화면에 관해 여쭐 수 있지만, 이미 받은 기록이 있다는 이유만으로 거절하지 않습니다.'] },
        { id: 'overpayment', title: '중복 입금과 잘못 보낸 돈', body: ['같은 주문에 두 번 입금했거나, 금액을 더 보냈거나, 취소된 주문에 입금했다면 파일을 받았는지와 관계없이 더 받은 돈을 돌려드립니다. 주문번호와 입금한 이름, 금액을 문의처로 알려 주세요.'] },
        { id: 'request', title: '환불을 요청하는 방법', body: [{ steps: ['내 서재에서 해당 주문의 상세 화면을 엽니다.', '‘환불 및 구제 요청’에서 사유를 고르고, 문제가 있으면 설명을 적습니다.', '안내를 확인하고 ‘환불 요청하기’를 누릅니다.'] },
          '로그인할 수 없거나 화면에서 요청되지 않으면 주문번호와 함께 아래로 알려 주세요. 문의로 요청해도 똑같이 처리합니다.', { seller: 'contact' }] },
        { id: 'processing', title: '처리 기한과 송금', body: [
          '환불 대상이면 환불을 요청한 날부터 3영업일 안에 돈을 돌려드립니다. 요청한 다음 날부터 세며, 토요일과 일요일, 공휴일은 빼고 셉니다. 늦어지면 늦어진 기간에 대해 법령에 따른 지연배상금(연 15%)을 더해 드립니다.',
          '화면의 ‘환불 승인’은 환불하기로 확인했다는 뜻이고, 아직 송금 전입니다. 실제로 송금한 뒤에 ‘환불 완료’로 바뀝니다.',
          '파일을 받은 것이 확인되기 전에 요청한 환불은 거절하지 않습니다. 환불할 수 없는 경우에는 이유를 주문 상세에 적습니다. 결과에 동의하지 않으면 다시 문의하거나 [분쟁 해결](#disputes)을 이용할 수 있습니다.'] },
        { id: 'methods', title: '결제 방법별 환불', body: channelBlocks('ko') },
        { id: 'access', title: '환불과 파일 이용', body: [
          '환불을 요청하면 처리가 끝날 때까지 그 주문의 새 다운로드가 멈춥니다. 요청이 받아들여지지 않으면 다시 받을 수 있습니다.',
          '환불이 끝나면 그 주문의 파일을 더 받을 수 없습니다. 이미 받은 파일은 지우고 사용하지 말아 주세요. 주문과 환불 기록은 법령에 따라 보관합니다.',
          '환불을 처리하는 동안 탈퇴해도 환불은 계속 진행합니다. 탈퇴한 뒤에도 주문번호와 함께 문의하면 환불을 요청할 수 있습니다.'] },
        { id: 'preview', title: '주문하기 전에 확인할 것', body: [
          '상품을 구매하기 전에 미리보기와 [이용 라이선스](/license)를 확인해 주세요. 판매하는 상품의 페이지에서 실제 PDF의 일부를 볼 수 있습니다.',
          '파일이 기기에서 잘 열리는지 궁금하면 [무료 교재](/free-workbook)를 먼저 받아 보세요.'] },
        { id: 'items', title: '여러 상품을 주문한 경우', body: ['지금은 주문 하나에 상품 하나만 담기며, 환불도 주문마다 따로 처리합니다. 한 주문을 환불해도 다른 주문은 그대로입니다.'] },
        { id: 'minors', title: '미성년자의 주문', body: ['미성년자가 법정대리인의 동의 없이 주문했다면 본인이나 법정대리인이 계약을 취소하고 환불받을 수 있습니다.'] },
        { id: 'rights', title: '법령에 따른 권리', body: ['이 정책은 전자상거래법, 콘텐츠산업 진흥법을 비롯한 법령이 정한 소비자의 권리를 줄이지 않습니다. 법령이 더 유리하면 법령을 따릅니다. 해외에 사는 소비자에게는 사는 나라의 법이 의무로 정한 권리도 보장합니다.'] },
        { id: 'disputes', title: '분쟁 해결', body: ['환불 결과에 동의하기 어려우면 1372 소비자상담센터에 상담하거나 한국소비자원, 콘텐츠분쟁조정위원회에 조정을 신청할 수 있습니다.'] },
      ],
    },
    en: {
      title: 'Refund Policy',
      description: 'When you can get a refund for a digital product, how to ask for one, and how long it takes.',
      summary: [
        'Until we confirm that the complete file reached you, you can get a refund even if you’ve changed your mind.',
        'Once you’ve received the file normally, refunds for a change of mind may be limited. Please look at the preview before you order.',
        'If the file is faulty or the product isn’t as described, you can get a refund even after you’ve received it.',
        'We pay refunds within 3 business days of your request.',
      ],
      clauses: [
        { id: 'overview', title: 'At a glance', body: [{ label: 'Refunds by situation', head: ['Situation', 'Refund'], rows: [
          ['You haven’t paid yet', 'Cancel right on the order page'],
          ['You’ve paid but haven’t received the file', 'Full refund, even for a change of mind'],
          ['The download failed or was interrupted', 'Doesn’t count as received: full refund, even for a change of mind'],
          ['You received the complete file normally', 'Refunds for a change of mind may be limited'],
          ['The file is damaged or won’t open, it’s the wrong product, or it isn’t as described', 'Refund even after you’ve received it'],
          ['You paid twice or paid too much', 'We return the extra amount'],
          ['We can’t deliver the file', 'Full refund'],
        ] }] },
        { id: 'before', title: 'Before you receive the file', body: ['Until we confirm that the complete file reached you, you can ask for a refund for any reason. There’s no penalty.'] },
        { id: 'receipt', title: 'When a file counts as received', body: [
          'A file counts as received when all of it has reached your browser undamaged and its size and contents are confirmed to match the original.',
          { list: ['Pressing the download button isn’t enough.', 'A download that failed, was interrupted or couldn’t be confirmed as complete doesn’t count.', 'If you ask for a refund while a download is running, that download isn’t recorded as received.'] },
          'This record is evidence, nothing more. Even with a record of receipt, you can still ask for a refund [when something is wrong](#remedy).'] },
        { id: 'after', title: 'After you receive the file', body: [
          'Once a digital product has been downloaded normally, refunds for a change of mind may be limited, because a file can’t be handed back. Korea’s E-Commerce Act also allows withdrawal to be limited once delivery of digital content has begun.',
          'These count as a change of mind:', { list: ['You deleted the file', 'You haven’t used it', 'You changed devices', 'You don’t like it or your taste has changed'] },
          'If you deleted the file or changed devices, you can download it again from My library.',
          'If a product was sold without the notice of this limit and the preview that the law requires, you can still withdraw within 7 days as the law provides, even after receiving it.'] },
        { id: 'remedy', title: 'When something is wrong', body: [
          'You can ask for a refund even after you’ve received the file if:', { list: ['the file is damaged or won’t open', 'you received a different product from the one you ordered', 'the contents differ from the description or preview', 'you paid but can’t get the file'] },
          'Please ask within 3 months of receiving the file, and within 30 days of when you noticed or could have noticed the problem.',
          'If you prefer, we’ll replace the file instead. We may ask about your device or what you see on screen, but we won’t refuse just because there’s a record that you received the file.'] },
        { id: 'overpayment', title: 'Paying twice or by mistake', body: ['If you paid twice for the same order, paid too much, or paid for a canceled order, we’ll return the extra money whether or not you received the file. Send us the order number, the payer’s name and the amount.'] },
        { id: 'request', title: 'How to ask for a refund', body: [{ steps: ['Open the order from My library.', 'Under “환불 및 구제 요청” (Refund or remedy request), choose a reason. If something is wrong, describe it.', 'Read the notice and press “환불 요청하기” (Request a refund).'] },
          'The order page is in Korean for now. If you can’t sign in, or can’t make the request there, send us your order number. We’ll handle it in the same way.', { seller: 'contact' }] },
        { id: 'processing', title: 'Timing and payment', body: [
          'If you’re entitled to a refund, we’ll return your money within 3 business days of your request, counting from the next day and leaving out weekends and Korean public holidays. If we’re late, we’ll add the compensation the law sets for the delay (15% a year).',
          '“환불 승인” (Refund approved) on the order page means we’ve agreed to the refund but haven’t sent the money yet. It changes to “환불 완료” (Refund complete) only after we’ve made the transfer.',
          'We don’t refuse a refund you ask for before we’ve confirmed that the file reached you. In other cases, if we can’t give a refund, the order page says why. If you disagree, contact us again or use [dispute resolution](#disputes).'] },
        { id: 'methods', title: 'Refunds by payment method', body: channelBlocks('en') },
        { id: 'access', title: 'Refunds and access to the file', body: [
          'When you ask for a refund, new downloads for that order stop until it’s settled. If the request is declined, you can download again.',
          'Once the refund is complete, you can’t download the file from that order anymore. Please delete any copy you have and stop using it. We keep the order and refund records as the law requires.',
          'If you close your account while a refund is in progress, the refund goes ahead. You can also ask for a refund after closing your account by sending us your order number.'] },
        { id: 'preview', title: 'Before you order', body: [
          'Please check the preview and the [license](/license) before you buy. The page of each product on sale shows pages from the actual PDF.',
          'To see whether our files open well on your device, try a [free workbook](/free-workbook) first.'] },
        { id: 'items', title: 'More than one product', body: ['Each order holds one product for now, and each order is refunded separately. Refunding one doesn’t affect the others.'] },
        { id: 'minors', title: 'Orders by minors', body: ['If a minor ordered without a parent or guardian’s consent, the minor or the guardian can cancel the contract and get a refund.'] },
        { id: 'rights', title: 'Your legal rights', body: ['This policy doesn’t reduce the consumer rights set by law, including Korea’s E-Commerce Act and Content Industry Promotion Act. Where the law is better for you, the law applies. If you live elsewhere, you also keep the rights your country’s law makes mandatory.'] },
        { id: 'disputes', title: 'Disputes', body: ['If you can’t accept the outcome, you can get advice in Korea from the 1372 Consumer Counseling Center, or apply for mediation to the Korea Consumer Agency or the Content Dispute Resolution Committee.'] },
      ],
    },
  },
};

/** The creative studio: no accounts and no orders here; paid products are sold on outside stores. */
const { ko, en } = commerce.text;
const help = { refund: 'https://gumroad.com/help/article/51-what-is-gumroads-refund-policy', library: 'https://gumroad.com/help/article/198-your-gumroad-library' };
const external: PolicyVersion = {
  version: 'refund-2026-12-28-external', mode: 'external', status: 'draft', effective: null, modified: '2026-12-28',
  change: { ko: 'Gumroad 구매의 환불 안내로 바꾼 검토용 초안', en: 'Draft for review: refunds for purchases on Gumroad', ja: jaChange },
  text: {
    ja: japanese.refund,
    ko: {
      title: ko.title,
      description: 'Gumroad에서 산 coconenne 상품의 환불 방법과, 파일에 문제가 있을 때 도움받는 방법을 설명합니다.',
      summary: [
        '디지털 상품의 특성상 제공이 시작된 이후에는 관련 법령이 허용하는 범위에서 단순 변심에 따른 환불이 제한됩니다. 구매 전 미리보기와 상품 구성을 확인해 주세요.',
        '유료 상품은 Gumroad에서 판매합니다. 환불에는 그 상품 페이지에 적힌 환불 조건, Gumroad의 정책, 관계 법령이 적용됩니다.',
        '파일에 문제가 있거나 상품이 설명과 다르면 구매한 곳과 관계없이 coconenne에 알려 주세요. 환불이나 정상 파일로 해결해 드립니다.',
        '무료로 받은 자료는 결제가 없어 환불할 금액이 없습니다. Gumroad의 무료 상품에 원해서 금액을 냈다면 유료 상품과 같은 기준을 적용합니다. 파일에 문제가 있으면 알려 주세요.',
      ],
      clauses: [
        { id: 'overview', title: '한눈에 보기', body: [{ label: '구매한 곳별 환불 방법', head: ['구매한 곳', '적용하는 기준', '요청하는 곳'], rows: [
          ['Gumroad', '상품 페이지의 환불 조건, Gumroad 정책, 관계 법령', 'Gumroad 영수증의 문의처 또는 coconenne 문의처'],
          ['Gumroad 무료 상품에 원해서 낸 금액', 'Gumroad에서 산 유료 상품과 같음', 'Gumroad 영수증의 문의처 또는 coconenne 문의처'],
          ['무료로 받은 자료', '환불할 금액 없음', '파일 문제는 coconenne 문의처'],
        ] }] },
        { id: 'digital', title: '디지털 상품의 환불 기준', body: [
          '유료 상품은 다운로드 방식으로 제공되는 디지털 콘텐츠입니다. 디지털 콘텐츠의 제공이 개시된 이후에는 관련 법령이 허용하는 범위에서 단순 변심에 따른 환불이 제한됩니다.',
          '파일을 받기 전이거나, 환불이 제한된다는 표시와 미리보기가 구매 전에 제공되지 않았다면 법령에 따라 7일 안에 청약을 철회할 수 있습니다.',
          '파일 손상, 잘못된 파일 제공, 상품 설명과 실제 내용의 불일치가 있을 때는 이 제한과 관계없이 [파일이나 상품에 문제가 있을 때](#defects)의 기준을 적용합니다.'] },
        { id: 'gumroad', title: 'Gumroad에서 산 상품', body: [
          'Gumroad가 공식 판매 처리자(merchant of record)로서 결제, 세금, 환불을 처리하고 파일을 전달합니다. 상품을 만들고 설명하며 구매한 분을 돕는 일은 coconenne이 맡습니다.',
          { list: [
            'Gumroad 상품 페이지에는 ‘No refunds allowed’(환불 불가)라고 표시됩니다. 단순 변심에 따른 환불을 제한한다는 뜻이며, 파일이나 상품에 문제가 있을 때와 법이 정한 환불 권리에는 적용하지 않습니다. 구매하기 전에 상품 페이지의 조건도 확인해 주세요.',
            `Gumroad는 자체 판단으로 구매한 날부터 90일 안에 환불할 수 있습니다. 자세한 내용은 [Gumroad의 환불 정책](${help.refund})에 있습니다.`,
            'Gumroad 안내에 따르면 유럽연합의 소비자는 구매한 날부터 14일, 브라질의 소비자는 제공받은 날부터 7일 안에 구매를 철회할 수 있습니다. 상품에 환불 불가라고 적혀 있어도 마찬가지입니다.',
            '한국을 비롯해 이용자가 사는 나라의 법이 정한 청약철회와 환불 권리는 상품 페이지의 조건과 관계없이 그대로입니다.',
          ] }] },
        { id: 'gumroad-request', title: 'Gumroad 구매의 환불을 요청하는 방법', body: [
          { steps: ['구매할 때 받은 이메일 영수증을 찾습니다. Gumroad 계정이 있으면 라이브러리에서도 구매 내역을 볼 수 있습니다.', '영수증에 적힌 문의처나 아래 coconenne 문의처로 상품 이름, 구매한 날, 구매할 때 쓴 이메일 주소와 이유를 알려 주세요. 카드 번호는 보내지 마세요.', '환불하기로 하면 Gumroad를 통해 결제한 수단으로 돌려드립니다. 돈이 들어오는 때는 카드사나 결제 회사에 따라 다릅니다.'] },
          `파일을 다시 받아야 할 때는 영수증의 링크나 [Gumroad 라이브러리](${help.library})를 이용해 주세요. 결제 실패, 다운로드 오류, Gumroad 계정 문제는 Gumroad 고객지원에서도 도와줍니다.`,
          { seller: 'contact' }] },
        { id: 'defects', title: '파일이나 상품에 문제가 있을 때', body: [
          '다음의 경우에는 어디에서 샀든 먼저 coconenne에 알려 주세요. 확인한 뒤 정상 파일을 드리거나 환불을 진행합니다.',
          { list: ['파일이 손상되었거나 열리지 않음', '주문한 것과 다른 상품이나 옵션을 받음', '상품 설명이나 미리보기와 내용이 다름', '결제했지만 파일을 받을 수 없음'] },
          '상품의 내용이 표시·광고와 다르거나 계약과 다르게 제공되었다면, 제공받은 날부터 3개월 이내, 그 사실을 안 날 또는 알 수 있었던 날부터 30일 이내에 청약을 철회하고 환불받을 수 있습니다. 파일을 이미 받았어도 마찬가지입니다.',
          'Gumroad에서 언어나 기간, 옵션을 잘못 골랐을 때도 알려 주세요. 바꿔 드릴 수 있는지 확인합니다.'] },
        { id: 'payment-disputes', title: '결제 자체에 문제가 있을 때', body: ['결제가 두 번 되었거나 하지 않은 결제가 보이면 Gumroad 고객지원에 바로 알려 주세요. coconenne에도 알려 주시면 판매 내역을 함께 확인합니다. 카드사에 이의를 제기할 권리는 그대로이며, 먼저 문의하시면 더 빨리 해결되는 경우가 많습니다. 카드사 분쟁을 함께 진행하면 Gumroad가 환불 요청을 거절할 수 있습니다.'] },
        { id: 'preview', title: '구매하기 전에 확인할 것', body: [
          '상품을 구매하기 전에 미리보기와 [이용 라이선스](/license)를 확인해 주세요. 가격과 환불 조건은 Gumroad 상품 페이지의 내용도 함께 확인해 주세요.',
          '파일이 기기에서 잘 열리는지 궁금하면 [무료 교재](/free-workbook)를 먼저 받아 보세요.'] },
        keepClause(ko, 'minors'), keepClause(ko, 'rights'), keepClause(ko, 'disputes'),
      ],
    },
    en: {
      title: en.title,
      description: 'How refunds work for coconenne products bought on Gumroad, and what to do if a file has a problem.',
      summary: [
        'Because these are digital products, refunds for a change of mind are limited, to the extent the law allows, once delivery has begun. Please check the preview and what’s included before you buy.',
        'Our paid products are sold on Gumroad. The refund terms on the product page, Gumroad’s policy and the law apply to those purchases.',
        'If a file is faulty or a product isn’t as described, tell us, wherever you bought it. We’ll put it right with a refund or a working file.',
        'If you got a file for free, there’s nothing to refund. If you chose to pay for a free product on Gumroad, the same terms apply as for a paid product. If a file has a problem, let us know.',
      ],
      clauses: [
        { id: 'overview', title: 'At a glance', body: [{ label: 'Refunds by place of purchase', head: ['Where you bought', 'What applies', 'Where to ask'], rows: [
          ['Gumroad', 'Refund terms on the product page, Gumroad’s policy and the law', 'The contact on your Gumroad receipt, or coconenne'],
          ['An amount you chose to pay for a free product on Gumroad', 'The same as for a paid product on Gumroad', 'The contact on your Gumroad receipt, or coconenne'],
          ['Files you got for free', 'Nothing to refund', 'coconenne, for problems with a file'],
        ] }] },
        { id: 'digital', title: 'Refunds for digital products', body: [
          'Our paid products are digital content that you download. Once delivery has begun, refunds for a change of mind are limited to the extent the law allows.',
          'If you haven’t received the file yet, or if this limit and a preview weren’t shown before you bought, you can withdraw within 7 days under Korean law.',
          'If the file is damaged, the wrong file was delivered or the product doesn’t match its description, this limit doesn’t apply. See [When something is wrong with a file or product](#defects).'] },
        { id: 'gumroad', title: 'Products bought on Gumroad', body: [
          'Gumroad is the merchant of record: it handles payment, tax and refunds, and delivers the file. We make and describe the products, and we support the people who buy them.',
          { list: [
            'Our Gumroad product pages say “No refunds allowed”. This limits refunds for a change of mind. It doesn’t apply when something is wrong with a file or product, or to refund rights set by law. Please check the terms on the product page before you buy.',
            `Gumroad may give a refund at its own discretion within 90 days of purchase. See [Gumroad’s refund policy](${help.refund}).`,
            'Gumroad says that consumers in the European Union can withdraw within 14 days of purchase, and consumers in Brazil within 7 days of delivery, even if a product is marked as non-refundable.',
            'Rights to withdraw or get a refund under the law where you live, including Korean law, apply whatever the product page says.',
          ] }] },
        { id: 'gumroad-request', title: 'How to ask for a refund for a Gumroad purchase', body: [
          { steps: ['Find the receipt that was emailed to you. If you have a Gumroad account, your purchases are in your library too.', 'Write to the contact on the receipt, or to coconenne below, with the product name, the date, the email address you used and the reason. Please don’t send your card number.', 'If you’re getting a refund, it’s made through Gumroad to the way you paid. When it arrives depends on your card issuer or payment company.'] },
          `To download a file again, use the link in your receipt or your [Gumroad library](${help.library}). Gumroad’s support can also help with failed payments, download errors and Gumroad accounts.`,
          { seller: 'contact' }] },
        { id: 'defects', title: 'When something is wrong with a file or product', body: [
          'In these cases, please tell us first, wherever you bought the product. We’ll check, then send a working file or arrange a refund.',
          { list: ['The file is damaged or won’t open', 'You received a different product or option from the one you ordered', 'The contents differ from the description or preview', 'You paid but can’t get the file'] },
          'If a product differs from how it was described or advertised, or from what was agreed, you can withdraw and get a refund within 3 months of the day it was supplied and within 30 days of the day you learned, or could have learned, of the difference. This applies even if you’ve already received the file.',
          'If you chose the wrong language, duration or option on Gumroad, let us know too. We’ll see whether we can switch it.'] },
        { id: 'payment-disputes', title: 'When something is wrong with the payment', body: ['If you were charged twice or see a payment you didn’t make, contact Gumroad’s support right away. Tell us as well, and we’ll check our sales record. You keep your right to dispute a charge with your card issuer, but asking us first is often quicker. If you also open a dispute with your card issuer, Gumroad may decline the refund request.'] },
        { id: 'preview', title: 'Before you buy', body: [
          'Please check the preview and the [license](/license) before you buy, and the price and refund terms on the Gumroad product page.',
          'To see whether our files open well on your device, try a [free workbook](/free-workbook) first.'] },
        keepClause(en, 'minors'), keepClause(en, 'rights'), keepClause(en, 'disputes'),
      ],
    },
  },
};

/** Newest first. */
export const refund: readonly PolicyVersion[] = [external, commerce];
