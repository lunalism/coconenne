import { keepClause } from './reuse.ts';
import type { PolicyVersion } from './types.ts';

/** The own shop (COCONENNE Commerce): accounts, orders and bank transfer on this site. */
const commerce: PolicyVersion = {
  version: 'terms-2026-12-27', mode: 'commerce', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '처음 작성한 검토용 초안', en: 'First draft for review' },
  text: {
    ko: {
      title: '이용약관',
      description: 'coconenne에서 디지털 교재와 다이어리를 주문하고 이용할 때 적용되는 약관입니다.',
      summary: [
        'coconenne은 PDF 교재와 다이어리를 파는 사이트입니다. 인쇄물은 배송하지 않습니다.',
        '회원가입은 Google 계정으로만 하며, 무료 교재는 가입하지 않고 받을 수 있습니다.',
        '결제는 계좌이체로 받습니다. 입금을 확인하면 내 서재에서 파일을 받을 수 있습니다.',
        '환불은 [환불 정책](/refund), 파일 사용 범위는 [이용 라이선스](/license)에 자세히 적었습니다.',
      ],
      clauses: [
        { id: 'purpose', title: '목적', body: ['이 약관은 코코넨네(coconenne, 이하 ‘coconenne’)가 coconenne.net에서 제공하는 서비스를 이용할 때 coconenne과 이용자의 권리와 의무를 정합니다.'] },
        { id: 'definitions', title: '용어의 뜻', body: [{ list: [
          '사이트: coconenne.net과 그 안의 모든 페이지',
          '이용자: 사이트를 이용하는 모든 사람',
          '회원: Google 계정으로 로그인해 계정이 만들어진 이용자',
          '디지털 상품: 사이트에서 파는 PDF 교재와 PDF 다이어리',
          '무료 교재: 결제 없이 받을 수 있는 PDF 교재',
          '내 서재: 회원이 주문을 확인하고 구매한 파일을 받는 화면',
        ] }] },
        { id: 'operator', title: '사업자 정보', body: ['사이트를 운영하고 상품을 파는 사업자는 다음과 같습니다.', { seller: 'identity' }, { seller: 'contact' }] },
        { id: 'changes', title: '약관의 게시와 변경', body: [
          '이 약관은 사이트 하단에서 언제든지 볼 수 있습니다.',
          '약관을 바꿀 때는 시행일과 바뀐 내용을 시행 7일 전부터 사이트에 알립니다. 이용자에게 불리하거나 중요한 변경은 30일 전부터 알립니다.',
          '바뀐 약관은 시행일 이후의 이용과 주문에 적용합니다. 이미 한 주문에는 주문할 때의 약관을 적용하고, 새 약관이 이용자에게 더 유리하면 새 약관을 적용합니다.'] },
        { id: 'service', title: '서비스의 내용과 변경', body: [{ list: [
          '디지털 상품의 소개, 미리보기, 판매와 파일 제공', '무료 교재 제공', '내 서재에서 주문과 다운로드 내역 확인', 'coconenne이 만드는 앱과 프로젝트 소개'] },
          '소개하는 앱은 각 앱 마켓에서 받으며, 앱의 설치와 결제에는 해당 앱 마켓과 앱의 약관이 적용됩니다.',
          '서비스의 중요한 내용을 바꾸거나 그만둘 때는 미리 사이트에 알립니다. 이미 구매한 상품에 영향이 있으면 [장애와 중단](#interruption)에 따릅니다.'] },
        { id: 'membership', title: '회원가입과 계정', body: [
          '처음 Google 계정으로 로그인하면 회원 계정이 만들어집니다. 가입비와 이용료는 없습니다.',
          '상품을 주문하고 내 서재를 이용하려면 로그인해야 합니다. 상품 보기와 무료 교재 받기에는 로그인이 필요하지 않습니다.',
          '만 14세 미만 아동을 대상으로 한 서비스가 아니며, 가입할 때 나이를 묻지 않습니다. 만 14세 미만 아동의 계정임을 알게 되면 법정대리인에게 확인한 뒤 필요한 조치를 합니다.'] },
        { id: 'google', title: 'Google 로그인', body: [
          '로그인은 Google 화면에서 이루어지며, coconenne은 Google 비밀번호를 받지 않습니다.',
          'Google 계정을 잃거나 Google 서비스에 장애가 있으면 로그인하지 못할 수 있습니다. 이때 구매한 파일이 필요하면 주문번호와 함께 문의해 주세요. 구매한 분인지 확인한 뒤 도와드립니다.',
          'Google에서 받는 정보는 [개인정보 처리방침](/privacy)에 적었습니다.'] },
        { id: 'duties', title: '이용자의 의무', body: ['다음 행위를 하면 안 됩니다.', { list: [
          '다른 사람의 계정이나 입금자 정보를 허락 없이 쓰는 행위', '[이용 라이선스](/license)에서 허용하지 않은 파일의 공유, 배포, 판매', '사이트의 보안을 뚫거나 정상적인 운영을 방해하는 행위', '법령을 어기는 행위'] }] },
        { id: 'restriction', title: '이용 제한', body: [
          '이용자가 위의 의무를 어기면 위반의 정도에 맞게 서비스 이용을 제한할 수 있습니다. 제한하기 전에 이유를 알리고 설명할 기회를 드립니다. 급히 막아야 할 때는 먼저 제한하고 바로 알립니다.',
          '이용을 제한하더라도 환불받을 권리와 법령이 정한 권리는 그대로입니다.'] },
        { id: 'withdrawal', title: '회원 탈퇴', body: [
          '언제든지 [계정 설정](/account)에서 직접 탈퇴할 수 있습니다. 화면을 이용하기 어려우면 가입한 이메일 주소로 문의처에 요청해 주세요. 본인임을 확인한 뒤 처리합니다.',
          '탈퇴하면 로그인과 내 서재 이용이 바로 끝나고, 구매한 상품을 더 받을 수 없습니다. 필요한 파일을 먼저 저장해 주세요. 이미 받은 파일은 [이용 라이선스](/license)에 따라 개인적으로 계속 쓸 수 있습니다.',
          '같은 Google 계정으로 다시 가입하면 새 계정이 만들어지며, 이전 구매가 자동으로 돌아오지 않습니다.',
          '진행 중인 주문이나 환불이 있어도 탈퇴할 수 있습니다. 입금 알림이 없는 미입금 주문은 취소합니다. 환불은 탈퇴한 뒤에도 계속 처리하며, 탈퇴한 뒤에 입금이 확인된 주문은 환불합니다.',
          '탈퇴해도 환불과 구제를 요청할 법령상 권리는 사라지지 않습니다. 주문번호와 함께 문의해 주세요.',
          '법령에 따라 보관해야 하는 거래 기록은 탈퇴한 뒤에도 정해진 기간 동안 보관합니다. 자세한 내용은 [개인정보 처리방침](/privacy#retention)에 있습니다.'] },
        { id: 'orders', title: '디지털 상품 주문', body: [
          '주문하기 전에 상품의 구성, 가격, 미리보기, 구매 안내를 확인할 수 있습니다. 주문 내용과 금액을 확인한 뒤 주문 버튼을 누르면 주문이 접수됩니다.',
          '주문한 뒤 상품의 가격이 바뀌어도 이미 접수된 주문의 금액은 바뀌지 않습니다.',
          '미성년자가 법정대리인의 동의 없이 주문한 경우 본인이나 법정대리인이 계약을 취소할 수 있습니다.'] },
        { id: 'payment', title: '결제와 구매계약', body: [
          '결제는 계좌이체로만 받습니다. 주문이 접수되면 입금할 계좌와 금액, 입금 기한이 주문 상세에 표시되고 구매계약이 성립합니다.',
          '주문한 때부터 24시간 안에 입금해 주세요. 기한까지 입금이 확인되지 않고 입금했다는 알림도 없으면 주문은 자동으로 취소됩니다. 입금하기 전에는 직접 취소할 수도 있습니다.',
          '취소된 주문에 입금했거나 금액을 잘못 보냈다면 주문번호와 함께 문의해 주세요. 확인한 뒤 주문을 되살리거나 입금한 돈을 돌려드립니다.'] },
        { id: 'delivery', title: '상품의 제공과 다운로드', body: [
          '상품은 PDF 파일로만 제공합니다. 운영자가 입금을 확인하면 내 서재에서 파일을 받을 수 있습니다.',
          '입금한 날부터 3영업일 안에 파일을 받을 수 있게 합니다. 그때까지 제공하기 어려우면 이유를 알리고 받은 돈을 돌려드립니다.',
          '파일을 보려면 PDF를 열 수 있는 기기와 앱이 필요합니다. 필기나 링크 이동은 앱에 따라 다르게 동작할 수 있습니다.'] },
        { id: 'library', title: '내 서재와 다시 받기', body: [
          '결제가 확인된 주문은 내 서재에서 다시 받을 수 있습니다. 횟수 제한은 없고 한 번에 하나씩 받습니다.',
          '환불을 요청해 처리 중이거나 환불된 주문의 파일은 새로 받을 수 없습니다.',
          '상품 판매를 마치거나 내 서재를 그만둘 때는 다시 받을 수 있는 기간을 30일 넘게 두고 미리 알립니다. 받은 파일은 따로 보관해 주세요.'] },
        { id: 'refunds', title: '청약철회와 환불', body: [
          '파일 전체를 받은 것이 확인되기 전에는 단순 변심으로도 환불을 요청할 수 있습니다. 받은 뒤에는 단순 변심 환불이 제한될 수 있습니다.',
          '파일에 문제가 있거나 상품이 설명과 다르면 받은 뒤에도 환불을 요청할 수 있습니다. 자세한 기준과 방법은 [환불 정책](/refund)에 있습니다.'] },
        { id: 'license', title: '이용 라이선스', body: ['상품을 구매하면 파일을 개인적으로 사용할 권리를 얻습니다. 파일의 저작권이 넘어가는 것은 아닙니다. 할 수 있는 일과 할 수 없는 일은 [이용 라이선스](/license)에 있습니다.'] },
        { id: 'ip', title: '지식재산권', body: [
          '사이트와 상품의 글, 그림, 사진, 디자인, 상표의 권리는 coconenne이나 해당 권리자에게 있습니다.',
          '저작권법에서 허용하는 이용은 제한하지 않습니다.'] },
        { id: 'interruption', title: '장애와 중단', body: [
          '점검이나 장애, 외부 서비스의 문제로 서비스가 잠시 멈출 수 있습니다. 예정된 점검은 미리 알립니다.',
          '장애로 구매한 파일을 받지 못했다면 문의해 주세요. 파일을 제공할 수 없으면 [환불 정책](/refund#remedy)에 따라 환불합니다.'] },
        { id: 'liability', title: '책임의 범위', body: [
          'coconenne은 고의나 과실로 이용자에게 손해를 입히면 법령에 따라 책임을 집니다.',
          '천재지변처럼 coconenne이 막을 수 없는 사정이나 이용자의 잘못으로 생긴 손해는 책임지지 않습니다. 다만 coconenne에도 잘못이 있으면 그만큼 책임을 집니다.',
          '이 약관은 법령이 정한 소비자의 권리를 줄이지 않습니다.'] },
        { id: 'disputes', title: '문의와 분쟁 해결', body: ['불편이나 의견이 있으면 아래로 알려 주세요.', { seller: 'contact' },
          'coconenne과 해결하기 어려우면 1372 소비자상담센터에 상담하거나 한국소비자원, 콘텐츠분쟁조정위원회에 도움을 요청할 수 있습니다.'] },
        { id: 'law', title: '준거법과 관할', body: [
          '이 약관은 대한민국 법에 따릅니다. 해외에 사는 소비자는 사는 나라의 법이 의무로 정한 소비자 보호도 받습니다.',
          '구매와 관련된 소송은 소를 제기할 때 소비자의 주소를 관할하는 지방법원에서 합니다. 주소가 없으면 거소를 관할하는 지방법원에서 합니다.'] },
        { id: 'effective', title: '시행일과 변경 이력', body: ['시행일과 변경 이력은 이 페이지 끝에 적습니다. 한국어와 영어 내용이 다르면 한국어 내용을 기준으로 하되, 이용자에게 유리하게 해석합니다.'] },
      ],
    },
    en: {
      title: 'Terms of Service',
      description: 'The terms that apply when you order and use digital workbooks and diaries from coconenne.',
      summary: [
        'coconenne sells workbooks and diaries as PDF files. Nothing is shipped.',
        'You sign up with a Google account. Free workbooks don’t need an account.',
        'We accept payment by bank transfer. Once we confirm it, you can download your file from My library.',
        'The [refund policy](/refund) covers refunds, and the [license](/license) covers how you can use the files.',
      ],
      clauses: [
        { id: 'purpose', title: 'Purpose', body: ['These terms set out the rights and duties between you and 코코넨네 (coconenne, “we”) when you use coconenne.net.'] },
        { id: 'definitions', title: 'Definitions', body: [{ list: [
          'Site: coconenne.net and all of its pages', 'User: anyone who uses the site', 'Member: a user whose account was created by signing in with Google',
          'Digital product: a PDF workbook or PDF diary sold on the site', 'Free workbook: a PDF workbook you can get without paying', 'My library: the page where members see orders and download what they bought'] }] },
        { id: 'operator', title: 'Who we are', body: ['The business that runs the site and sells the products:', { seller: 'identity' }, { seller: 'contact' }] },
        { id: 'changes', title: 'Publishing and changing these terms', body: [
          'You can always find these terms at the bottom of the site.',
          'When we change them, we’ll post the new terms and their effective date on the site at least 7 days ahead, or at least 30 days ahead if the change is important or works against you.',
          'New terms apply to use and orders from their effective date. Orders you’ve already placed keep the terms from that time, unless the new terms are better for you.'] },
        { id: 'service', title: 'The service and changes to it', body: [{ list: [
          'Product information, previews, sales and file delivery for digital products', 'Free workbooks', 'Order and download history in My library', 'Information about the apps and projects we make'] },
          'The apps we introduce come from their app stores. The terms of the store and the app cover installing and paying for them.',
          'We’ll tell you on the site before we change or end an important part of the service. If it affects something you’ve bought, see [Outages and closure](#interruption).'] },
        { id: 'membership', title: 'Signing up and your account', body: [
          'Your account is created the first time you sign in with Google. It’s free.',
          'You need to sign in to order products and use My library. You don’t need to sign in to browse or to get free workbooks.',
          'The service isn’t aimed at children under 14, and we don’t ask for your age when you sign up. If we learn that an account belongs to a child under 14, we’ll check with a parent or guardian and take the steps needed.'] },
        { id: 'google', title: 'Google sign-in', body: [
          'You sign in on Google’s own page. We never receive your Google password.',
          'If you lose your Google account or Google has an outage, you may not be able to sign in. If you need a file you bought, contact us with your order number. We’ll check that the order is yours and help you.',
          'The [privacy policy](/privacy) lists what we receive from Google.'] },
        { id: 'duties', title: 'What we ask of you', body: ['Please don’t:', { list: [
          'use someone else’s account or payer details without permission', 'share, distribute or sell files in ways the [license](/license) doesn’t allow', 'break the site’s security or disrupt how it runs', 'break the law'] }] },
        { id: 'restriction', title: 'Restricting use', body: [
          'If you break these rules, we may restrict your use of the service in proportion to what happened. We’ll tell you why and give you a chance to respond first. If we have to act urgently, we’ll restrict first and tell you right away.',
          'A restriction doesn’t take away your right to a refund or any right the law gives you.'] },
        { id: 'withdrawal', title: 'Closing your account', body: [
          'You can close your account yourself at any time in [Account settings](/account) (in Korean for now). If you can’t use that page, email our support contact from the address you signed up with. We’ll confirm it’s you and close the account.',
          'Sign-in and My library end right away, and you can’t download your purchases again, so save the files you need first. You can keep using files you’ve already downloaded personally, under the [license](/license).',
          'If you sign up again with the same Google account, you get a new account. Earlier purchases don’t come back automatically.',
          'You can close your account even if an order or refund is in progress. We cancel unpaid orders for which you haven’t told us that you’ve paid. We carry on with refunds after you leave, and refund any order whose payment is confirmed after that.',
          'Closing your account doesn’t take away your legal right to a refund or remedy. Contact us with your order number.',
          'We keep the transaction records the law requires for the set period, even after you leave. See the [privacy policy](/privacy#retention).'] },
        { id: 'orders', title: 'Ordering digital products', body: [
          'Before you order, you can see what’s in the product, its price, a preview and the purchase notice. Your order is placed when you check the details and amount and press the order button.',
          'If a price changes later, the amount of an order you’ve already placed doesn’t change.',
          'If a minor orders without a parent or guardian’s consent, the minor or the guardian can cancel the contract.'] },
        { id: 'payment', title: 'Payment and the purchase contract', body: [
          'We accept bank transfer only. When your order is placed, the order page shows the account, the amount and the deadline, and the purchase contract is made.',
          'Please pay within 24 hours of ordering. If we haven’t confirmed a payment by then and you haven’t told us that you’ve paid, the order is canceled automatically. You can also cancel it yourself before you pay.',
          'If you paid for a canceled order or sent the wrong amount, contact us with your order number. We’ll check, then reopen the order or return your money.'] },
        { id: 'delivery', title: 'Delivery and downloads', body: [
          'Products are delivered as PDF files only. You can download yours from My library once we confirm your payment.',
          'We’ll make the file available within 3 business days of your payment. If we can’t, we’ll tell you why and return your money.',
          'You need a device and an app that open PDF files. Handwriting and links may work differently from app to app.'] },
        { id: 'library', title: 'My library and downloading again', body: [
          'You can download a paid order again from My library, as many times as you like, one at a time.',
          'You can’t start a new download for an order that has been refunded or has a refund in progress.',
          'If we stop selling a product or close My library, we’ll tell you in advance and leave more than 30 days to download again. Please keep your own copy.'] },
        { id: 'refunds', title: 'Withdrawal and refunds', body: [
          'Until we confirm that the complete file reached you, you can ask for a refund even if you’ve simply changed your mind. After that, refunds for a change of mind may be limited.',
          'If the file is faulty or the product isn’t as described, you can ask for a refund even after you’ve received it. See the [refund policy](/refund).'] },
        { id: 'license', title: 'License', body: ['Buying a product gives you the right to use the file personally. It doesn’t transfer the copyright. The [license](/license) says what you can and can’t do.'] },
        { id: 'ip', title: 'Intellectual property', body: [
          'The text, pictures, photographs, designs and trademarks on the site and in our products belong to coconenne or their respective owners.', 'Nothing here limits uses that copyright law allows.'] },
        { id: 'interruption', title: 'Outages and closure', body: [
          'The service may stop for a while because of maintenance, a fault or a problem at an outside provider. We’ll announce planned maintenance in advance.',
          'If an outage kept you from getting a file you bought, contact us. If we can’t deliver it, we’ll refund you under the [refund policy](/refund#remedy).'] },
        { id: 'liability', title: 'Liability', body: [
          'If we cause you loss on purpose or through negligence, we’re liable as the law provides.',
          'We’re not liable for loss caused by events we couldn’t prevent, such as natural disasters, or by your own fault. If we’re partly at fault, we’re liable for our part.',
          'These terms don’t reduce any consumer right the law gives you.'] },
        { id: 'disputes', title: 'Questions and disputes', body: ['If something is wrong or you have a suggestion, contact us:', { seller: 'contact' },
          'If we can’t settle it together, you can get advice in Korea from the 1372 Consumer Counseling Center, or ask the Korea Consumer Agency or the Content Dispute Resolution Committee for help.'] },
        { id: 'law', title: 'Governing law and courts', body: [
          'Korean law governs these terms. If you’re a consumer living elsewhere, you also keep the consumer protection that your country’s law makes mandatory.',
          'A lawsuit about a purchase is heard by the district court for the consumer’s address when the suit is filed, or for the consumer’s place of residence if there is no address.'] },
        { id: 'effective', title: 'Effective date and history', body: ['The effective date and past changes are at the end of this page. If the Korean and English texts differ, the Korean text applies, read in your favor.'] },
      ],
    },
  },
};

/** Paid products are sold on outside stores; earlier direct purchases keep their rules. */
const { ko, en } = commerce.text;
const external: PolicyVersion = {
  version: 'terms-2026-12-27-external', mode: 'external', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '회원가입 없는 이용과 외부 판매처 구매에 맞춘 검토용 초안', en: 'Draft for review: visiting without an account and buying on outside stores' },
  text: {
    ko: {
      title: ko.title,
      description: 'coconenne 사이트를 보고, 무료 자료를 받고, 외부 판매처로 이동할 때 적용되는 약관입니다.',
      summary: [
        'coconenne은 Chris가 만드는 앱, 서체, 교재, 다이어리와 창작 활동을 소개하는 개인 크리에이티브 스튜디오입니다.',
        '회원가입 없이 사이트를 보고 무료 교재를 받을 수 있습니다.',
        '유료 상품은 Gumroad 같은 외부 판매처에서 삽니다. 결제와 파일 전달은 그곳에서 이루어집니다.',
        '예전에 coconenne에서 직접 구매한 분은 내 서재, 다운로드, 환불을 계속 이용할 수 있습니다.',
      ],
      clauses: [
        { id: 'purpose', title: '목적', body: ['이 약관은 코코넨네(coconenne, 이하 ‘coconenne’)가 coconenne.net에서 제공하는 작품 소개와 무료 자료를 이용할 때 coconenne과 이용자의 권리와 의무를 정합니다.'] },
        { id: 'definitions', title: '용어의 뜻', body: [{ list: [
          '사이트: coconenne.net과 그 안의 모든 페이지', '이용자: 사이트를 이용하는 모든 사람', '무료 교재: 결제 없이 받을 수 있는 PDF 교재',
          '유료 상품: coconenne이 만들어 외부 판매처에서 파는 PDF 교재와 PDF 다이어리 등', '외부 판매처: Gumroad처럼 유료 상품의 결제와 전달이 이루어지는 다른 회사의 서비스',
          '기존 구매자: 사이트에서 계좌이체로 직접 주문한 적이 있는 회원', '내 서재: 기존 구매자가 주문을 확인하고 파일을 받는 화면'] }] },
        { id: 'operator', title: '사업자 정보', body: ['사이트를 운영하고 상품을 만드는 사업자는 다음과 같습니다.', { seller: 'identity' }, { seller: 'contact' }] },
        keepClause(ko, 'changes', { body: [
          '이 약관은 사이트 하단에서 언제든지 볼 수 있습니다.',
          '약관을 바꿀 때는 시행일과 바뀐 내용을 시행 7일 전부터 사이트에 알립니다. 이용자에게 불리하거나 중요한 변경은 30일 전부터 알립니다.',
          '바뀐 약관은 시행일 이후의 이용에 적용합니다. 이미 한 직접 주문에는 주문할 때의 약관을 적용하고, 새 약관이 이용자에게 더 유리하면 새 약관을 적용합니다.'] }),
        { id: 'service', title: '사이트에서 제공하는 것', body: [{ list: [
          '앱, 서체, 교재, 다이어리, 음악, 영상 등 작품과 프로젝트 소개', '유료 상품의 설명과 미리보기, 외부 판매처로 가는 링크', '무료 교재', '문의와 협업 안내', '기존 구매자의 내 서재와 고객지원'] },
          '개발 중인 프로젝트의 기능과 일정은 바뀔 수 있습니다. 소개하는 앱의 설치와 결제에는 앱 마켓과 각 앱의 약관이 적용됩니다.',
          '중요한 내용을 바꾸거나 그만둘 때는 미리 사이트에 알립니다.'] },
        { id: 'content', title: '공개 콘텐츠 이용', body: [
          '사이트의 글, 사진, 영상, 미리보기는 자유롭게 볼 수 있고 페이지 링크도 공유할 수 있습니다.',
          '사진, 영상, 상품 이미지를 다른 곳에 옮겨 싣거나 영리 목적으로 쓰려면 먼저 문의해 주세요. 저작권법이 허용하는 인용은 허락 없이 할 수 있습니다.'] },
        { id: 'free', title: '무료 자료', body: ['무료 교재는 가입하거나 이메일을 적지 않고 받을 수 있습니다. 개인 학습과 비영리 교육에 자유롭게 인쇄해 쓸 수 있으며, 자세한 범위는 [이용 라이선스](/license#free)에 있습니다.'] },
        { id: 'external-stores', title: '외부 판매처에서 구매하기', body: [
          '유료 상품은 Gumroad 등 외부 판매처에서 삽니다. 구매 버튼을 누르면 그 사이트가 열리고, 그곳에서 결제하고 파일을 받습니다. coconenne은 카드 정보를 받지 않습니다.',
          { list: [
            '결제, 계정, 파일을 다시 받는 방법에는 외부 판매처의 약관과 개인정보 처리방침이 적용됩니다.',
            '사이트의 가격은 안내용이며 환율, 세금, 할인, 고른 옵션에 따라 실제 결제 금액과 다를 수 있습니다. 결제하기 전에 판매처의 최종 금액을 확인해 주세요.',
            '색상이나 기간은 판매처에서 마지막으로 한 번 더 확인해 주세요.'] },
          'coconenne은 상품의 내용과 설명에 책임을 지고 구매한 분의 문의에 답합니다. 외부 판매처에서 샀다는 이유로 법령이 정한 coconenne의 책임이 없어지지 않습니다.',
          '환불은 [환불 정책](/refund), 파일 이용 범위는 [이용 라이선스](/license)를 따릅니다.'] },
        { id: 'links', title: '다른 사이트로 가는 링크', body: ['사이트에는 앱 마켓, GitHub 등 다른 사이트로 가는 링크가 있습니다. 그 사이트는 해당 회사가 운영하며 그곳의 약관이 적용됩니다. 잘못되었거나 위험해 보이는 링크를 발견하면 알려 주세요. 확인한 뒤 고치거나 내리겠습니다.'] },
        { id: 'membership', title: '회원가입과 로그인', body: [
          '사이트를 이용하는 데 회원가입은 필요하지 않으며, 새 회원은 받지 않습니다.',
          '이미 계정이 있는 분은 Google 계정으로 계속 로그인할 수 있습니다. 내 서재와 주문을 확인하거나, 계정을 관리하고 탈퇴할 때 이용합니다.'] },
        keepClause(ko, 'google', { title: '기존 회원의 Google 로그인' }),
        { id: 'own-orders', title: '기존 구매자', body: [
          '사이트에서는 새 주문을 받지 않습니다. 이미 결제가 확인된 주문은 내 서재에서 계속 받을 수 있으며, 환불 기준과 이용 범위도 줄지 않습니다.',
          '새 주문을 멈추기 전에 접수된 주문이 아직 처리 중이면 주문할 때 안내한 조건대로 끝까지 처리합니다.',
          '직접 구매한 상품의 환불은 [환불 정책의 직접 구매 조항](/refund#direct)에 있습니다.'] },
        keepClause(ko, 'library'), keepClause(ko, 'withdrawal'),
        keepClause(ko, 'duties', { body: ['다음 행위를 하면 안 됩니다.', { list: [
          '다른 사람의 계정을 허락 없이 쓰는 행위', '[이용 라이선스](/license)에서 허용하지 않은 파일의 공유, 배포, 판매', '사이트의 보안을 뚫거나 정상적인 운영을 방해하는 행위', '법령을 어기는 행위'] }] }),
        keepClause(ko, 'restriction'), keepClause(ko, 'ip'),
        keepClause(ko, 'interruption', { body: [
          '점검이나 장애, 외부 서비스의 문제로 사이트가 잠시 멈출 수 있습니다. 예정된 점검은 미리 알립니다.',
          '기존 구매자가 장애로 구매한 파일을 받지 못했다면 문의해 주세요. 파일을 제공할 수 없으면 [환불 정책](/refund#remedy)에 따라 환불합니다. Gumroad에서 산 파일을 받지 못했을 때도 알려 주시면 해결을 돕겠습니다.'] }),
        keepClause(ko, 'liability'), keepClause(ko, 'disputes'), keepClause(ko, 'law'), keepClause(ko, 'effective'),
      ],
    },
    en: {
      title: en.title,
      description: 'The terms that apply when you visit coconenne, download free material or follow a link to an outside store.',
      summary: [
        'coconenne is Chris’s personal creative studio. The site introduces the apps, typefaces, workbooks, diaries and other work made here.',
        'You can browse the site and download free workbooks without an account.',
        'You buy paid products on outside stores such as Gumroad, which take the payment and deliver the file.',
        'If you bought directly from coconenne in the past, you can still use My library, download your files and ask for a refund.',
      ],
      clauses: [
        { id: 'purpose', title: 'Purpose', body: ['These terms set out the rights and duties between you and 코코넨네 (coconenne, “we”) when you view our work and use the free material on coconenne.net.'] },
        { id: 'definitions', title: 'Definitions', body: [{ list: [
          'Site: coconenne.net and all of its pages', 'User: anyone who uses the site', 'Free workbook: a PDF workbook you can get without paying',
          'Paid product: a PDF workbook, PDF diary or similar product that we make and sell on an outside store', 'Outside store: another company’s service, such as Gumroad, where you pay for and receive a paid product',
          'Existing customer: a member who has ordered directly on the site and paid by bank transfer', 'My library: the page where existing customers see orders and download files'] }] },
        { id: 'operator', title: 'Who we are', body: ['The business that runs the site and makes the products:', { seller: 'identity' }, { seller: 'contact' }] },
        keepClause(en, 'changes', { body: [
          'You can always find these terms at the bottom of the site.',
          'When we change them, we’ll post the new terms and their effective date on the site at least 7 days ahead, or at least 30 days ahead if the change is important or works against you.',
          'New terms apply to use from their effective date. Direct orders you’ve already placed keep the terms from that time, unless the new terms are better for you.'] }),
        { id: 'service', title: 'What the site offers', body: [{ list: [
          'Information about our apps, typefaces, workbooks, diaries, music, videos and projects', 'Descriptions and previews of paid products, with links to outside stores', 'Free workbooks', 'Contact for questions and collaboration', 'My library and support for existing customers'] },
          'Features and dates of projects in development can change. The terms of the app store and of each app cover installing and paying for the apps we introduce.',
          'We’ll tell you on the site before we change or end something important.'] },
        { id: 'content', title: 'Using what’s on the site', body: [
          'You’re free to view the text, photos, videos and previews on the site and to share links to its pages.',
          'Please ask first if you’d like to republish photos, videos or product images, or use them commercially. You don’t need permission for quotations that copyright law allows.'] },
        { id: 'free', title: 'Free material', body: ['You can download free workbooks without signing up or giving an email address. You can print them freely for personal study and non-profit education. The [license](/license#free) has the details.'] },
        { id: 'external-stores', title: 'Buying on an outside store', body: [
          'You buy paid products on Gumroad or another outside store. The buy button opens that store, where you pay and receive the file. We don’t receive your card details.',
          { list: [
            'The store’s terms and privacy policy cover payment, your account there and downloading again.',
            'Prices on this site are for information. The amount you pay can differ because of exchange rates, tax, discounts and the option you choose. Please check the final amount at the store before you pay.',
            'Please check the color or duration once more at the store.'] },
          'We’re responsible for what our products contain and how we describe them, and we answer questions from the people who buy them. Buying on an outside store doesn’t remove any responsibility the law places on us.',
          'The [refund policy](/refund) covers refunds, and the [license](/license) covers how you can use the files.'] },
        { id: 'links', title: 'Links to other sites', body: ['The site links to app stores, GitHub and other sites. Other companies run them, and their terms apply there. If a link looks wrong or unsafe, tell us and we’ll check it, then correct or remove it.'] },
        { id: 'membership', title: 'Accounts and signing in', body: [
          'You don’t need an account to use the site, and we don’t accept new members.',
          'If you already have an account, you can still sign in with Google to see My library and your orders, or to manage or close your account.'] },
        keepClause(en, 'google', { title: 'Google sign-in for existing members' }),
        { id: 'own-orders', title: 'Existing customers', body: [
          'We don’t take new orders on the site. You can still download paid orders from My library, and neither your refund rights nor what you can do with the files is reduced.',
          'If an order placed before we stopped is still open, we’ll complete it on the terms we gave you when you ordered.',
          'Refunds for products bought directly are covered in [Direct purchases](/refund#direct) in the refund policy.'] },
        keepClause(en, 'library'), keepClause(en, 'withdrawal'),
        keepClause(en, 'duties', { body: ['Please don’t:', { list: [
          'use someone else’s account without permission', 'share, distribute or sell files in ways the [license](/license) doesn’t allow', 'break the site’s security or disrupt how it runs', 'break the law'] }] }),
        keepClause(en, 'restriction'), keepClause(en, 'ip'),
        keepClause(en, 'interruption', { body: [
          'The site may stop for a while because of maintenance, a fault or a problem at an outside provider. We’ll announce planned maintenance in advance.',
          'If you’re an existing customer and an outage kept you from getting a file you bought, contact us. If we can’t deliver it, we’ll refund you under the [refund policy](/refund#remedy). If you can’t get a file you bought on Gumroad, tell us and we’ll help you sort it out.'] }),
        keepClause(en, 'liability'), keepClause(en, 'disputes'), keepClause(en, 'law'), keepClause(en, 'effective'),
      ],
    },
  },
};

/** Newest first. */
export const terms: readonly PolicyVersion[] = [external, commerce];
