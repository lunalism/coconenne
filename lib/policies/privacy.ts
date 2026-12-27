import type { PolicyVersion } from './types.ts';

// Describes what the code does (docs/SECURITY_PRIVACY.md, “Personal data inventory”). When visitor analytics is turned on,
// or a provider, a stored field or a cookie changes, this text needs a new version first.
export const privacy: readonly PolicyVersion[] = [{
  version: 'privacy-2026-12-27', status: 'draft', effective: null, modified: '2026-12-27',
  change: { ko: '처음 작성한 검토용 초안', en: 'First draft for review' },
  text: {
    ko: {
      title: '개인정보 처리방침',
      description: 'coconenne이 어떤 개인정보를 왜 받고, 얼마나 보관하며, 누구에게 맡기는지 설명합니다.',
      summary: [
        '가입할 때 Google에서 이름과 이메일 주소를 받습니다. 비밀번호, 전화번호, 주소, 카드 정보는 받지 않습니다.',
        '주문하면 주문, 입금자명, 다운로드 기록이 남습니다. 거래 기록은 법령에 따라 5년 동안 보관합니다.',
        '광고 쿠키와 방문 분석 도구를 사용하지 않으며, 개인정보를 팔지 않습니다.',
        '계정 설정에서 직접 탈퇴할 수 있습니다. 그 밖에 내 정보를 보거나 고치거나 지우고 싶으면 문의처로 요청해 주세요. 10일 안에 답합니다.',
      ],
      clauses: [
        { id: 'purposes', title: '처리 목적과 항목', body: [
          '코코넨네(coconenne)는 아래 목적에 필요한 정보만 처리합니다. 필수 정보를 주지 않으면 해당 기능을 이용할 수 없습니다.',
          { label: '처리 목적과 항목', head: ['목적', '항목', '구분', '법적 근거'], rows: [
            ['회원 확인, 로그인 유지', '이름, 이메일 주소, Google 계정 식별자, 프로필 사진 주소, 회원 번호, 로그인 시각, 세션 정보, IP 주소, 브라우저 정보', '필수', '계약의 체결과 이행'],
            ['주문과 입금 확인', '주문번호, 상품, 금액, 입금자명, 선택한 입금 계좌, 주문·입금 알림·입금 확인 시각, 입금 확인 메모', '필수', '계약의 이행'],
            ['파일 제공과 수신 확인', '다운로드 요청·수신·저장 시각, 받은 파일의 크기와 일치 여부, 세션 번호', '필수', '계약의 이행'],
            ['안내 확인 기록', '확인한 구매·다운로드 안내의 버전과 시각, 세션 번호', '필수', '계약의 이행, 법령상 의무'],
            ['환불과 구제', '환불 사유, 처리 상태와 시각, 송금 금액과 확인 번호, 환불받을 계좌(송금할 때 문의처로 확인하며 사이트에 저장하지 않음)', '필수', '계약의 이행, 법령상 의무'],
            ['환불과 구제', '환불을 요청하며 적은 설명', '선택', '계약의 이행'],
            ['문의 답변', '문의한 분의 이메일 주소와 문의 내용', '선택', '이용자의 요청에 따른 조치'],
            ['사이트 운영과 보안', 'IP 주소, 브라우저 정보, 요청한 주소, 접속 시각', '자동 생성', '정당한 이익(안전한 운영)'],
          ] },
          '무료 교재는 로그인하지 않고 받을 수 있습니다. 이때는 접속 기록만 생깁니다.'] },
        { id: 'google', title: 'Google 로그인 정보', body: [
          '로그인하면 Google이 이름, 이메일 주소와 확인 여부, 계정 식별자, 프로필 사진 주소를 보냅니다. coconenne은 이 정보를 회원 확인과 내 서재 제공에만 씁니다.',
          '프로필 사진은 화면이나 서비스에 쓰지 않습니다. 다만 사진 주소는 로그인 서비스를 맡은 Supabase의 계정 정보와 로그인 쿠키에 함께 저장됩니다.',
          'Google 비밀번호는 coconenne에 전달되지 않습니다. 연결은 Google 계정의 보안 설정에서 언제든지 끊을 수 있으며, 연결을 끊어도 이미 저장된 회원 정보가 바로 지워지지는 않습니다. 지우려면 [계정 설정](/account)에서 탈퇴해 주세요.'] },
        { id: 'retention', title: '보유 기간', body: [
          '목적을 이루면 지체 없이 지웁니다. 법령이 보관하도록 정한 기록은 그 기간 동안 보관합니다.',
          { label: '보유 기간', head: ['정보', '기간', '근거'], rows: [
            ['회원 정보', '탈퇴할 때까지', '이용계약'],
            ['거래 기록이 있는 탈퇴 회원의 이름과 이메일 주소', '마지막 거래 기록의 보관 기간이 끝날 때까지', '전자상거래법 제6조'],
            ['입금하지 않고 취소된 주문의 입금자명', '확인 중: 취소된 날부터 1년(예정)', '문의와 오입금 확인'],
            ['계약, 청약철회, 환불 기록', '5년', '전자상거래법 시행령 제6조'],
            ['대금 결제와 상품 제공 기록(입금 확인, 다운로드, 안내 확인 기록)', '5년', '전자상거래법 시행령 제6조'],
            ['소비자 불만과 분쟁 처리 기록', '3년', '전자상거래법 시행령 제6조'],
            ['로그인 세션', '로그아웃하거나 만료될 때까지', '이용계약'],
            ['호스팅·데이터베이스 업체의 접속 기록', '확인 중: 이용 중인 요금제의 보관 기간', '안전한 운영'],
          ] },
          '구매한 적이 있는 회원이 탈퇴하면, 거래 기록과 그 거래의 당사자를 확인하는 데 필요한 이름과 이메일 주소만 위 기간 동안 보관합니다. 구매한 적이 없으면 이름과 이메일 주소를 보관하지 않습니다.'] },
        { id: 'destruction', title: '파기 절차와 방법', body: [
          '보유 기간이 끝난 정보는 운영자가 점검해 데이터베이스에서 지웁니다. 지금은 정해진 시각에 자동으로 지우지 않습니다.',
          '탈퇴하면 로그인 정보를 지우고, 법령에 따라 보관하는 이름과 이메일 주소는 다른 회원 정보와 나누어 저장해 보관 목적으로만 씁니다.'] },
        { id: 'third-party', title: '제3자 제공', body: [
          '개인정보를 다른 회사나 사람에게 팔거나 제공하지 않습니다. 법령에 따라 수사기관 등이 적법한 절차로 요구하는 경우는 예외입니다.'] },
        { id: 'processors', title: '처리 위탁', body: [
          '서비스를 운영하려고 아래 업체에 개인정보 처리를 맡깁니다.',
          { label: '처리 위탁', head: ['업체', '맡긴 일', '처리하는 정보'], rows: [
            ['Supabase', '로그인, 데이터베이스, 파일 저장', '회원, 주문, 다운로드, 환불 정보와 접속 기록'],
            ['Vercel Inc.', '웹사이트 호스팅', '접속 기록. 사이트로 오가는 정보가 이 업체의 서버를 거칩니다.'],
            ['Telegram Messenger Inc.', '입금 알림을 운영자에게 전달', '주문번호, 상품명, 주문 금액. 이름, 이메일, 입금자명은 보내지 않습니다.'],
            ['Microsoft', '문의 이메일 수신과 보관', '문의한 분의 이메일 주소와 문의 내용'],
          ] },
          'Google은 이용자가 Google 화면에서 직접 로그인하는 서비스를 제공하며, 그 과정에서 자체 개인정보처리방침에 따라 정보를 처리합니다.'] },
        { id: 'overseas', title: '국외 이전', body: [
          '회원과 주문 정보는 Supabase의 서울 리전에 저장하고, 웹사이트 서버도 서울 리전에서 실행합니다. 다만 아래 업체는 해외 회사이거나 해외에서 정보를 처리할 수 있습니다. 서비스 계약을 이행하는 데 필요한 처리위탁과 보관이며, 개인정보 보호법 제28조의8 제1항 제3호에 따라 여기에 공개합니다.',
          { label: '국외 이전', head: ['받는 자와 연락처', '국가', '항목', '시기와 방법', '목적과 보유 기간'], rows: [
            ['Vercel Inc. (privacy@vercel.com)', '미국', 'IP 주소, 브라우저 정보, 요청한 주소, 접속 시각', '사이트에 접속할 때 네트워크로 전송', '호스팅과 보안. 기간은 확인 중'],
            ['Supabase (privacy@supabase.com)', '저장: 대한민국. 해외 접근 국가는 확인 중', '회원, 주문, 다운로드, 환불 정보와 접속 기록', '로그인, 주문, 다운로드할 때 네트워크로 전송', '로그인, 데이터베이스, 파일 저장. 위탁 계약이 끝나거나 보유 기간이 지날 때까지'],
            ['Telegram Messenger Inc.', '확인 중', '주문번호, 상품명, 주문 금액', '‘입금했습니다’를 누를 때 네트워크로 전송', '운영자 알림. 기간은 확인 중'],
            ['Microsoft', '확인 중', '이메일 주소와 문의 내용', '이메일로 문의할 때', '문의 답변. 답변을 마친 뒤 3년'],
          ] },
          '이전을 원하지 않으면 로그인과 주문을 하지 않거나 [계정 설정](/account)에서 탈퇴할 수 있습니다. 이 업체들 없이는 사이트를 운영할 수 없어, 이전을 거부하면 회원 서비스와 주문을 이용할 수 없습니다.'] },
        { id: 'external', title: '글꼴을 제공하는 외부 서버', body: [
          '글자를 표시하려고 이용자의 브라우저가 글꼴 파일을 외부 서버에서 직접 받습니다. 이때 IP 주소와 브라우저 정보가 해당 서버에 전달됩니다. coconenne은 이 정보를 받거나 보관하지 않습니다.',
          { list: ['jsDelivr (cdn.jsdelivr.net): 한국어·영어 글꼴', 'Google Fonts (fonts.googleapis.com, fonts.gstatic.com): 일본어 글꼴. 언어 선택 메뉴가 있는 화면에서도 받습니다.'] },
          '브라우저의 콘텐츠 차단 기능으로 막을 수 있으며, 막으면 기기에 있는 글꼴로 표시됩니다.'] },
        { id: 'cookies', title: '쿠키', body: [
          '사이트가 동작하는 데 필요한 쿠키만 씁니다.',
          { label: '쿠키', head: ['쿠키', '용도', '기간'], rows: [
            ['sb-…-auth-token', '로그인 상태 유지', '로그아웃하거나 만료될 때까지'],
            ['sb-…-code-verifier', '로그인 과정의 안전 확인', '로그인이 끝날 때까지'],
            ['cn_auth_next', '로그인한 뒤 돌아갈 페이지 기억', '10분'],
            ['cn_locale', '직접 고른 언어 기억', '1년'],
          ] },
          '광고 쿠키, 맞춤형 광고, 방문 분석 도구를 쓰지 않습니다. 쿠키는 브라우저 설정에서 지우거나 막을 수 있습니다. 막으면 로그인과 내 서재를 이용할 수 없습니다.'] },
        { id: 'security', title: '안전성 확보 조치', body: [{ list: [
          '모든 통신을 HTTPS로 암호화합니다.', '로그인 쿠키는 브라우저 스크립트가 읽을 수 없게 저장합니다.', '회원은 자신의 주문만 볼 수 있도록 데이터베이스에서 접근을 제한합니다.',
          '운영 화면은 지정된 운영자만 두 단계 인증을 거쳐 이용하며, 주요 작업을 기록합니다.', '유료 파일은 공개되지 않은 저장소에 두고, 잠시만 쓸 수 있는 주소로 제공합니다.'] }] },
        { id: 'rights', title: '이용자의 권리와 행사 방법', body: [
          '이용자는 언제든지 자신의 개인정보를 보거나, 고치거나, 지우거나, 처리를 멈추도록 요구하고, 회원에서 탈퇴할 수 있습니다. 주문과 다운로드 내역은 내 서재에서 바로 볼 수 있고, 탈퇴는 [계정 설정](/account)에서 직접 할 수 있습니다.',
          '그 밖의 요청은 가입한 이메일 주소로 아래 문의처에 보내 주세요. 본인임을 확인하고 요청받은 날부터 10일 안에 처리 결과나 처리하지 못하는 이유를 알립니다. 대리인이 요청할 때는 위임받은 사실을 확인합니다.',
          { seller: 'contact' },
          '법령에 따라 보관해야 하는 거래 기록은 요청하더라도 그 기간에는 지울 수 없습니다.',
          '개인정보만으로 자동화된 결정을 내리지 않습니다.'] },
        { id: 'children', title: '만 14세 미만 아동', body: ['만 14세 미만 아동을 대상으로 한 서비스가 아니며, 가입할 때 나이를 따로 확인하지 않습니다. 만 14세 미만 아동의 정보가 저장된 것을 알게 되면 법정대리인에게 확인한 뒤 지우는 등 필요한 조치를 합니다. 법정대리인은 아동의 개인정보에 대해 위와 같은 권리를 행사할 수 있습니다.'] },
        { id: 'officer', title: '개인정보 보호책임자', body: ['개인정보 보호책임자는 사업자의 대표자입니다. 개인정보에 관한 문의와 불만은 아래로 보내 주세요.', { seller: 'privacy' }] },
        { id: 'remedies', title: '권익침해 구제', body: ['개인정보 침해에 대한 상담이나 분쟁 조정이 필요하면 아래 기관에 문의할 수 있습니다.', { list: [
          '개인정보침해신고센터: 국번 없이 118, [privacy.kisa.or.kr](https://privacy.kisa.or.kr)', '개인정보분쟁조정위원회: 1833-6972, [kopico.go.kr](https://www.kopico.go.kr)'] }] },
        { id: 'changes', title: '변경과 시행일', body: ['이 방침을 바꿀 때는 시행일과 바뀐 내용을 시행 7일 전부터 사이트에 알립니다. 이용자의 권리에 중요한 변경은 30일 전부터 알립니다. 시행일과 변경 이력은 이 페이지 끝에 적습니다.'] },
      ],
    },
    en: {
      title: 'Privacy Policy',
      description: 'What personal data coconenne receives, why, how long we keep it, and who processes it for us.',
      summary: [
        'When you sign up, we receive your name and email address from Google. We don’t collect passwords, phone numbers, postal addresses or card details.',
        'Orders leave a record of the order, the payer’s name and your downloads. Korean law requires us to keep transaction records for 5 years.',
        'We don’t use advertising cookies or visitor analytics, and we don’t sell personal data.',
        'You can close your account yourself in Account settings. To see, correct or delete other data, write to our support contact. We’ll answer within 10 days.',
      ],
      clauses: [
        { id: 'purposes', title: 'What we process and why', body: [
          '코코넨네 (coconenne) processes only what these purposes need. Without the required items, the feature in question won’t work.',
          { label: 'Purposes and data', head: ['Purpose', 'Data', 'Type', 'Legal basis'], rows: [
            ['Identifying members, keeping you signed in', 'Name, email address, Google account ID, profile photo address, member ID, sign-in times, session details, IP address, browser details', 'Required', 'Making and performing our contract'],
            ['Orders and payment checks', 'Order number, product, amount, payer’s name, chosen bank account, times of the order, payment notice and confirmation, payment confirmation note', 'Required', 'Performing our contract'],
            ['Delivering files and confirming receipt', 'Times a download was requested, received and saved, size of the file received and whether it matched, session ID', 'Required', 'Performing our contract'],
            ['Record of notices you confirmed', 'Version and time of the purchase and download notices you confirmed, session ID', 'Required', 'Performing our contract, legal duty'],
            ['Refunds and remedies', 'Reason, status and times, amount transferred and transfer reference, account to refund to (confirmed through our support contact when we transfer; not stored on the site)', 'Required', 'Performing our contract, legal duty'],
            ['Refunds and remedies', 'Any explanation you write in a refund request', 'Optional', 'Performing our contract'],
            ['Answering questions', 'Your email address and message', 'Optional', 'Acting on your request'],
            ['Running and protecting the site', 'IP address, browser details, address requested, time of access', 'Created automatically', 'Legitimate interest (safe operation)'],
          ] },
          'You can get free workbooks without signing in. That creates access logs only.'] },
        { id: 'google', title: 'Data from Google sign-in', body: [
          'When you sign in, Google sends your name, your email address and whether it’s verified, your account ID and the address of your profile photo. We use this only to identify you and provide My library.',
          'We don’t use or show your profile photo. Its address is still stored in your account record at Supabase, which runs our sign-in, and in the sign-in cookie.',
          'We never receive your Google password. You can disconnect coconenne in your Google account’s security settings at any time. That doesn’t delete the member data we already hold; to delete it, close your account in [Account settings](/account).'] },
        { id: 'retention', title: 'How long we keep it', body: [
          'We delete data without delay once its purpose is met. Records the law tells us to keep are kept for the set period.',
          { label: 'Retention periods', head: ['Data', 'Period', 'Basis'], rows: [
            ['Member data', 'Until you close your account', 'Our contract'],
            ['Name and email address of a former member with transaction records', 'Until the last transaction record’s period ends', 'Article 6, E-Commerce Act'],
            ['Payer’s name on orders canceled without payment', 'To be confirmed: 1 year from cancellation (planned)', 'Answering questions, tracing mistaken payments'],
            ['Records of contracts, withdrawals and refunds', '5 years', 'Article 6, Enforcement Decree of Korea’s E-Commerce Act'],
            ['Records of payment and delivery (payment checks, downloads, notices confirmed)', '5 years', 'Same as above'],
            ['Records of complaints and disputes', '3 years', 'Same as above'],
            ['Sign-in sessions', 'Until you sign out or they expire', 'Our contract'],
            ['Access logs at our hosting and database providers', 'To be confirmed: the period set by our plan', 'Safe operation'],
          ] },
          'If you’ve bought something and close your account, we keep only the transaction records, and the name and email address needed to identify who made them, for the periods above. If you’ve never bought anything, we don’t keep your name or email address.'] },
        { id: 'destruction', title: 'How we delete it', body: [
          'When a period ends, the operator checks the data and deletes it from the database. Nothing is deleted automatically on a schedule yet.',
          'When you close your account, we delete your sign-in details. A name and email address kept because the law requires it are stored apart from other member data and used only for that purpose.'] },
        { id: 'third-party', title: 'Sharing with others', body: ['We don’t sell or give personal data to other companies or people, except where the law requires it, such as a lawful request from an investigating authority.'] },
        { id: 'processors', title: 'Companies that process data for us', body: [
          'These companies process personal data on our behalf so that we can run the service.',
          { label: 'Processors', head: ['Company', 'Work', 'Data'], rows: [
            ['Supabase', 'Sign-in, database, file storage', 'Member, order, download and refund data, access logs'],
            ['Vercel Inc.', 'Website hosting', 'Access logs. Data going to and from the site passes through its servers.'],
            ['Telegram Messenger Inc.', 'Delivering payment notices to the operator', 'Order number, product name, order amount. Not your name, email or payer’s name.'],
            ['Microsoft', 'Receiving and storing support email', 'Your email address and message'],
          ] },
          'Google provides the sign-in you use on its own page and handles data there under its own privacy policy.'] },
        { id: 'overseas', title: 'Transfers outside Korea', body: [
          'Member and order data is stored in Supabase’s Seoul region, and our website server also runs in Seoul. The companies below are based abroad or may process data abroad. These transfers are processing and storage we need to perform our contract with you, and we disclose them here under Article 28-8(1)3 of Korea’s Personal Information Protection Act.',
          { label: 'Transfers outside Korea', head: ['Recipient and contact', 'Country', 'Data', 'When and how', 'Purpose and period'], rows: [
            ['Vercel Inc. (privacy@vercel.com)', 'United States', 'IP address, browser details, address requested, time of access', 'Over the network when you visit the site', 'Hosting and security. Period to be confirmed'],
            ['Supabase (privacy@supabase.com)', 'Stored in Korea. Countries with access to be confirmed', 'Member, order, download and refund data, access logs', 'Over the network when you sign in, order or download', 'Sign-in, database and file storage. Until our contract with it or the retention period ends'],
            ['Telegram Messenger Inc.', 'To be confirmed', 'Order number, product name, order amount', 'Over the network when you press “I’ve paid”', 'Notice to the operator. Period to be confirmed'],
            ['Microsoft', 'To be confirmed', 'Email address and message', 'When you email us', 'Answering you. 3 years after we’ve answered'],
          ] },
          'If you don’t want these transfers, you can choose not to sign in or order, or close your account in [Account settings](/account). We can’t run the site without these companies, so membership and ordering aren’t available if you refuse.'] },
        { id: 'external', title: 'Outside servers that provide fonts', body: [
          'To display text, your browser downloads font files directly from outside servers, which receive your IP address and browser details. We don’t receive or keep that data.',
          { list: ['jsDelivr (cdn.jsdelivr.net): Korean and English typeface', 'Google Fonts (fonts.googleapis.com, fonts.gstatic.com): Japanese typeface, also loaded on pages with the language menu'] },
          'You can block these with your browser’s content blocking. The site then uses fonts on your device.'] },
        { id: 'cookies', title: 'Cookies', body: [
          'We use only the cookies the site needs to work.',
          { label: 'Cookies', head: ['Cookie', 'Use', 'Lasts'], rows: [
            ['sb-…-auth-token', 'Keeps you signed in', 'Until you sign out or it expires'],
            ['sb-…-code-verifier', 'Protects the sign-in process', 'Until sign-in finishes'],
            ['cn_auth_next', 'Remembers the page to return to after sign-in', '10 minutes'],
            ['cn_locale', 'Remembers the language you chose', '1 year'],
          ] },
          'We use no advertising cookies, targeted ads or visitor analytics. You can delete or block cookies in your browser. If you block them, sign-in and My library won’t work.'] },
        { id: 'security', title: 'How we protect it', body: [{ list: [
          'All traffic is encrypted with HTTPS.', 'Sign-in cookies can’t be read by scripts in the browser.', 'The database lets members see only their own orders.',
          'Only the designated operator can use the admin pages, with two-step verification, and important actions are logged.', 'Paid files are kept in private storage and delivered through addresses that work only briefly.'] }] },
        { id: 'rights', title: 'Your rights and how to use them', body: [
          'At any time you can ask to see, correct or delete your personal data, ask us to stop processing it, or close your account. Your orders and downloads are always visible in My library, and you can close your account yourself in [Account settings](/account).',
          'For anything else, email the contact below from the address you signed up with. We’ll confirm it’s you and, within 10 days, tell you what we’ve done or why we can’t. If someone asks on your behalf, we’ll check that you authorized them.',
          { seller: 'contact' },
          'We can’t delete transaction records while the law requires us to keep them, even if you ask.',
          'We make no automated decisions based on personal data.'] },
        { id: 'children', title: 'Children under 14', body: ['The service isn’t aimed at children under 14, and we don’t check your age when you sign up. If we learn that we hold data about a child under 14, we’ll check with a parent or guardian and delete it or take other steps as needed. A parent or guardian can use the rights above for the child.'] },
        { id: 'officer', title: 'Privacy officer', body: ['The representative of the business is the privacy officer. Send privacy questions and complaints here:', { seller: 'privacy' }] },
        { id: 'remedies', title: 'Outside help', body: ['For advice or mediation about a privacy problem in Korea, you can contact:', { list: [
          'Personal Information Infringement Report Center: 118 (in Korea), [privacy.kisa.or.kr](https://privacy.kisa.or.kr)', 'Personal Information Dispute Mediation Committee: 1833-6972, [kopico.go.kr](https://www.kopico.go.kr)'] }] },
        { id: 'changes', title: 'Changes and effective date', body: ['When we change this policy, we’ll post what changes and when on the site at least 7 days ahead, or 30 days ahead if it matters to your rights. The effective date and past changes are at the end of this page.'] },
      ],
    },
  },
}];
