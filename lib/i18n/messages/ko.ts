// Korean interface dictionary: the source shape every other locale must match (lib/i18n/messages/index.ts).
// Strings are the existing approved Korean copy, moved here unchanged. `{name}` marks a value filled by fill().
// Product names, prices and product facts are not interface text and do not belong here (lib/catalog.ts,
// lib/i18n/products.ts, Supabase).

export const ko = {
  shell: {
    skip: '본문 바로가기',
    navLabel: '주 메뉴',
    menu: '메뉴',
    nav: { mellow: 'Mellow', projects: '프로젝트', books: '교재와 다이어리', journal: 'Journal', about: '소개', library: '내 서재', studio: '스튜디오' },
    login: '로그인',
    logout: '로그아웃',
    accountSettings: '계정 설정',
    member: '회원',
    accountMenu: '계정 메뉴: {name}',
    languages: '언어 선택',
    footer: {
      line: 'Chris가 만드는 앱과 글자, 기록의 도구.', explore: '둘러보기', store: '스토어', info: '안내', elsewhere: '외부 링크', books: '손글씨 교재', diaries: '다이어리', free: '무료 교재',
      terms: '이용약관', privacy: '개인정보 처리방침', refund: '환불 정책', license: '이용 라이선스', contact: '문의', pending: '준비 중',
    },
    loading: '페이지를 불러오는 중입니다.',
  },
  meta: {
    title: 'coconenne · 손으로 쓰는 시간',
    description: '계절의 문장을 따라 쓰는 일본어 손글씨 교재와 FUMIUNE 개발 이야기.',
  },
  home: {
    diaryGuide: {
      durations: '기간',
      formats: '날짜 형식',
      colours: '색상',
      dated: '날짜형',
      undated: '만년형',
      datedText: '날짜가 들어 있는 판으로 2027년에 시작합니다. 1년~5년 판이 있습니다.',
      undatedText: '날짜를 직접 적어 원하는 때에 시작합니다. 6개월~5년 판이 있습니다.',
      coloursNote: '기간과 날짜 형식마다 다섯 가지 색상이 있고, 색상은 각 상품 안에서 고릅니다.',
      separator: ' · ',
    },
  },
  koreanOnly: {
    eyebrow: '한국어 페이지',
    title: '이 페이지는 한국어로 제공됩니다.',
    text: '이 화면은 아직 번역하지 않았습니다. 같은 페이지를 한국어로 열 수 있습니다.',
    link: '한국어 페이지 열기',
    back: '홈으로',
  },
  notFound: {
    eyebrow: '페이지 없음',
    title: '찾는 페이지가 없습니다.',
    text: '주소가 바뀌었거나 더 이상 제공하지 않는 페이지입니다.',
    home: '홈으로',
  },
  login: {
    title: '로그인',
    heading: '내 서재로 들어가기',
    lede: 'Google 계정으로 로그인하고 구매한 교재와 이용 내역을 확인하세요.',
    unconfigured: '로그인 서비스가 아직 설정되지 않았습니다.',
    unconfiguredStatus: '로그인 서비스가 아직 설정되지 않았습니다. 운영 설정이 끝나면 이용할 수 있습니다.',
    oauth: 'Google 로그인이 완료되지 않았습니다. 다시 시도해 주세요.',
    exchange: '로그인 확인이 만료되었거나 이미 사용되었습니다. 다시 시도해 주세요.',
    googleOnly: 'coconenne은 Google 계정 로그인만 지원합니다.',
    signoutIncomplete: '이 기기에서는 로그아웃했지만 서버의 세션 종료를 확인하지 못했습니다. 해당 세션은 만료될 때까지 남아 있을 수 있습니다.',
    firstTime: '처음 이용하시면 계정이 함께 만들어집니다.',
    privacy: ['coconenne은 Google 계정의 이름과 이메일 주소를 로그인 확인과 내 서재 서비스에 사용합니다.', 'Google 비밀번호는 coconenne에 전달되지 않습니다.'],
    secondary: '무료 워크북 먼저 둘러보기',
    google: 'Google로 계속하기',
    googlePending: 'Google로 이동하는 중…',
    googlePendingStatus: 'Google 로그인 화면으로 이동하고 있습니다.',
  },
  fumiune: {
    eyebrow: '서체 개발',
    lead: '한국어, 영어, 일본어를 함께 지원할 다국어 서체를 준비하고 있습니다.',
    statusTitle: '개발 현황',
    status: '지원 언어와 문자 범위를 검토하는 단계입니다. 견본과 공개 일정은 준비되는 대로 안내합니다.',
  },
} as const;
