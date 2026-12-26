// The About page: Chris's introduction, journey, work, method, tools and life outside it, in every storefront language.
// Employers, titles and years follow the owner's résumé (read 2026-12-27) and only name the three employers the owner
// chose to show. No figures, no private contact details. Pure module; U+200B marks where Japanese lines may wrap.
export type Stop = { when: string; title: string; role?: string; text: string; href?: string };
export type AboutCopy = {
  hello: string; intro: readonly string[]; photo: string;
  journey: { title: string; text: string; stops: readonly Stop[] };
  work: { title: string; items: readonly { name: string; text: string; href?: string }[] };
  build: { title: string; steps: readonly string[]; example: string; link: string };
  tools: { title: string; text: string; groups: readonly (readonly [string, string])[] };
  beyond: { title: string; text: string; topics: readonly string[]; enoden: string };
  contact: { title: string; text: string; mail: readonly (readonly [string, string])[]; elsewhere: string };
};

export const about: Record<'ko' | 'en' | 'ja', AboutCopy> = {
  ko: {
    hello: 'Hi, I’m Chris.',
    intro: [ '기술을 다루고, 무언가를 만들고, 일상의 작은 순간들을 기록합니다.', '글로벌 기업의 IT 현장에서 시작해 모터스포츠의 세계를 경험했고, 지금은 coconenne라는 이름으로 직접 사용하고 싶은 제품을 만들고 있습니다.' ],
    photo: 'Chris가 찍은 가마쿠라. 바다로 내려가는 언덕길',
    journey: {
      title: '지금까지 걸어온 길', text: '눌러서 펼쳐 보세요.',
      stops: [
        { when: '2012', title: 'IT 일을 시작하다', text: '한국에서 시작한 일은 중동과 유럽으로 이어졌습니다. 회사 사람들이 매일 쓰는 장비와 네트워크, 계정과 보안을 맡아 왔습니다.' },
        { when: '2019 – 2020', title: 'eBay Korea', role: 'IT Infrastructure Service Manager', text: '서울에서 직원들이 쓰는 장비와 서비스를 운영했습니다. Mac을 한 가지 방식으로 설정하고 관리하는 체계도 만들었습니다.' },
        { when: '2023 – 2024', title: 'Q Energy', role: 'IT Infrastructure & Operations Specialist', text: '베를린에서 유럽 사무실들의 IT 환경을 Microsoft 365와 Azure로 통일하고, 기기와 계정을 안전하게 관리하는 일을 했습니다.' },
        { when: '2025 – 2026', title: 'Genesis Magma Racing', role: 'Race IT Engineer', text: '프랑스를 거점으로 여러 나라의 서킷을 다니며 현장에 네트워크와 통신 환경을 세웠습니다. 레이스와 테스트가 이어지는 동안 생기는 문제를 그 자리에서 해결했습니다.' },
        { when: '2026', title: 'AI와 함께 만들기', text: '떠올린 것을 직접 제품으로 만들기 시작했습니다. 조사와 설계, 코드 작성까지 AI를 도구로 씁니다.' },
        { when: '2026', title: 'coconenne', text: '손글씨 교재와 디지털 다이어리를 만들어 소개하는 공간을 열었습니다.', href: '/books' },
        { when: '2026. 12', title: 'Mellow, App Store 출시', text: '몇 초씩 찍은 장면을 이어 브이로그를 만드는 iPhone 앱입니다. 기획부터 출시까지 직접 했습니다.', href: '/apps/mellow' },
        { when: '지금', title: '다음 것들을 만드는 중', text: '영상 편집기, 서체, 픽셀 어항, UI 컴포넌트를 하나씩 만들고 있습니다.', href: '/projects' }
      ]
    },
    work: {
      title: '하는 일',
      items: [
        { name: 'IT 엔지니어링', text: '글로벌 IT 환경의 운영과 사용자 지원' },
        { name: '앱 개발', text: 'iPhone과 Mac에서 쓰는 앱', href: '/apps/mellow' },
        { name: '웹 개발', text: '웹서비스와 운영 시스템' },
        { name: '타이포그래피', text: '여러 언어를 담는 서체', href: '/fonts/fumiune' },
        { name: '디지털 출판', text: '손글씨 교재와 디지털 다이어리', href: '/books' },
        { name: 'AI와 자동화', text: 'AI를 활용한 업무와 개발의 자동화' },
        { name: '음악과 창작', text: '음악 콘텐츠의 기획과 제작' },
        { name: '교육', text: '기술 교육과 실무 경험 나누기' }
      ]
    },
    build: {
      title: '아이디어에서 실제 제품이 되기까지',
      steps: [ '일상에서 불편함을 발견합니다.', '직접 사용하고 싶은 제품을 기획합니다.', 'AI와 함께 조사하고 설계합니다.', '프로토타입을 만들고 직접 사용합니다.', '검증하고 개선합니다.', '실제 사용자에게 공개합니다.' ],
      example: 'Mellow도 여행에서 시작했습니다. 몇 초씩 담아 둔 장면을 하루가 끝날 때 하나로 이어 보고 싶었고, 그 생각이 2026년 12월 App Store에 올라갔습니다.', link: 'Mellow 이야기 보기'
    },
    tools: { title: '쓰는 도구', text: '지금 만드는 제품과 해 온 일에서 실제로 쓰는 것들입니다.', groups: [ [ 'IT', 'Microsoft 365, Azure, Entra ID, Intune, Jira' ], [ 'Apple', 'Swift, SwiftUI, Xcode, AVFoundation' ], [ 'Web', 'React, Next.js, TypeScript' ], [ 'Backend', 'Supabase, PostgreSQL' ], [ 'Infrastructure', 'Vercel, GitHub' ], [ 'AI', 'ChatGPT, Codex, Claude Code' ], [ 'Creative', 'FFmpeg, 폰트 제작 도구' ] ] },
    beyond: { title: '일 밖의 Chris', text: '여행지에서 걷다가 멈춘 자리들입니다. 모두 직접 찍었습니다.', topics: [ '일본 여행', '사진과 영상', '일본어 공부', '음악과 재즈', '손글씨와 타이포그래피', '모터스포츠' ], enoden: '에노덴 창밖으로 보이는 풍경' },
    contact: { title: '이야기를 나누고 싶다면', text: '함께할 일이나 궁금한 점이 있으면 편하게 연락해 주세요.', mail: [ [ '업무 문의', '[업무 문의] ' ], [ '협업과 강연 문의', '[협업·강연 문의] ' ] ], elsewhere: '다른 곳에서' }
  },
  en: {
    hello: 'Hi, I’m Chris.',
    intro: [ 'I work with technology, make things, and keep a record of small everyday moments.', 'I started out in IT at global companies and went on to work in motorsport. Now, under the name coconenne, I make products I want to use myself.' ],
    photo: 'Kamakura, photographed by Chris: a road running downhill to the sea',
    journey: {
      title: 'The road so far', text: 'Open a stop to read more.',
      stops: [
        { when: '2012', title: 'Starting out in IT', text: 'Work that began in Korea led on to the Middle East and Europe. I looked after the things people at a company rely on every day: devices, networks, accounts and security.' },
        { when: '2019 – 2020', title: 'eBay Korea', role: 'IT Infrastructure Service Manager', text: 'In Seoul, I ran the equipment and services the staff worked with, and set up one standard way to configure and manage Macs.' },
        { when: '2023 – 2024', title: 'Q Energy', role: 'IT Infrastructure & Operations Specialist', text: 'In Berlin, I brought the European offices onto Microsoft 365 and Azure, and kept their devices and accounts secure.' },
        { when: '2025 – 2026', title: 'Genesis Magma Racing', role: 'Race IT Engineer', text: 'Based in France, I traveled to circuits in different countries and set up networks and communications at the track. When something broke during a race or a test, I fixed it on the spot.' },
        { when: '2026', title: 'Making things with AI', text: 'I began turning my own ideas into products, with AI as a tool for research, design and code.' },
        { when: '2026', title: 'coconenne', text: 'I opened a place for the handwriting workbooks and digital diaries I make.', href: '/books' },
        { when: 'Dec 2026', title: 'Mellow on the App Store', text: 'An iPhone app that turns clips of a few seconds into a vlog. I took it from the first idea to release.', href: '/apps/mellow' },
        { when: 'Now', title: 'Making what comes next', text: 'A video editor, a typeface, a pixel aquarium and a set of UI components, one at a time.', href: '/projects' }
      ]
    },
    work: {
      title: 'What I do',
      items: [
        { name: 'IT engineering', text: 'Running IT for global teams and supporting the people in them' },
        { name: 'App development', text: 'Apps for iPhone and Mac', href: '/apps/mellow' },
        { name: 'Web development', text: 'Web services and the systems that run them' },
        { name: 'Typography', text: 'A typeface for several languages', href: '/fonts/fumiune' },
        { name: 'Digital publishing', text: 'Handwriting workbooks and digital diaries', href: '/books' },
        { name: 'AI and automation', text: 'Automating everyday work and development with AI' },
        { name: 'Music', text: 'Planning and producing music content' },
        { name: 'Teaching', text: 'Technical training, and sharing what the job has taught me' }
      ]
    },
    build: {
      title: 'From an idea to a real product',
      steps: [ 'I notice something inconvenient in daily life.', 'I plan the product I would want to use.', 'I research and design it with AI.', 'I build a prototype and use it myself.', 'I test it and make it better.', 'I release it to real people.' ],
      example: 'Mellow began on a trip. I wanted to join the few seconds I had filmed here and there into one video at the end of the day. In December 2026, that idea reached the App Store.', link: 'Read the Mellow story'
    },
    tools: { title: 'Tools I use', text: 'From the products I’m making and the work I’ve done.', groups: [ [ 'IT', 'Microsoft 365, Azure, Entra ID, Intune, Jira' ], [ 'Apple', 'Swift, SwiftUI, Xcode, AVFoundation' ], [ 'Web', 'React, Next.js, TypeScript' ], [ 'Backend', 'Supabase, PostgreSQL' ], [ 'Infrastructure', 'Vercel, GitHub' ], [ 'AI', 'ChatGPT, Codex, Claude Code' ], [ 'Creative', 'FFmpeg, font design tools' ] ] },
    beyond: { title: 'Outside work', text: 'Places where I stopped while walking. I took all of these myself.', topics: [ 'Traveling in Japan', 'Photos and video', 'Learning Japanese', 'Music and jazz', 'Handwriting and type', 'Motorsport' ], enoden: 'The view from a window of the Enoden railway' },
    contact: { title: 'Say hello', text: 'If you have a project in mind or a question, please get in touch.', mail: [ [ 'Work inquiries', '[Work] ' ], [ 'Collaboration and talks', '[Collaboration] ' ] ], elsewhere: 'Elsewhere' }
  },
  ja: {
    hello: 'Hi, I’m Chris.',
    intro: [ '技術を扱い、ものをつくり、日々の小さな瞬間を記録しています。', 'グローバル企業のITの現場から始まり、モータースポーツの世界を経験しました。いまはcoconenneという名前で、自分が使いたいものをつくっています。' ],
    photo: 'Chrisが撮った鎌倉。海へと下る坂道',
    journey: {
      title: 'これまでの道のり', text: '押すと詳しく読めます。',
      stops: [
        { when: '2012', title: 'ITの仕事を始める', text: '韓国で始めた仕事は、中東とヨーロッパへ続きました。会社の人たちが毎日使う機器やネットワーク、アカウントとセキュリティを受け持ってきました。' },
        { when: '2019 – 2020', title: 'eBay Korea', role: 'IT Infrastructure Service Manager', text: 'ソウルで社員が使う機器とサービスを運用しました。Macの設定と管理をひとつの方法にそろえる仕組みもつくりました。' },
        { when: '2023 – 2024', title: 'Q Energy', role: 'IT Infrastructure & Operations Specialist', text: 'ベルリンで、ヨーロッパ各オフィスのIT環境をMicrosoft 365とAzureに統一し、機器とアカウントを安全に管理しました。' },
        { when: '2025 – 2026', title: 'Genesis Magma Racing', role: 'Race IT Engineer', text: 'フランスを拠点に各国のサーキットを回り、現場のネットワークと通信環境を整えました。レースやテストの最中に起きる問題を、その場で解決する仕事でした。' },
        { when: '2026', title: 'AIと一緒につくる', text: '思いついたものを、自分で製品にし始めました。調査や設計、コードを書くときの道具としてAIを使っています。' },
        { when: '2026', title: 'coconenne', text: '手書き練習帳とデジタルダイアリーをつくり、紹介する場所を開きました。', href: '/books' },
        { when: '2026年12月', title: 'MellowをApp Storeで公開', text: '数秒ずつ撮った場面をつないでVlogにするiPhoneアプリです。企画から公開まで自分で手がけました。', href: '/apps/mellow' },
        { when: 'いま', title: '次のものを制作中', text: '動画編集アプリ、書体、ドット絵の水槽、UIコンポーネントを、ひとつずつつくっています。', href: '/projects' }
      ]
    },
    work: {
      title: 'していること',
      items: [
        { name: 'ITエンジニアリング', text: 'グローバルなIT環境の運用とユーザーサポート' },
        { name: 'アプリ開発', text: 'iPhoneとMacで使うアプリ', href: '/apps/mellow' },
        { name: 'Web開発', text: 'Webサービスと運用システム' },
        { name: 'タイポグラフィ', text: '複数の言語を収める書体', href: '/fonts/fumiune' },
        { name: 'デジタル出版', text: '手書き練習帳とデジタルダイアリー', href: '/books' },
        { name: 'AIと自動化', text: 'AIを使った業務と開発の自動化' },
        { name: '音楽と創作', text: '音楽コンテンツの企画と制作' },
        { name: '教育', text: '技術教育と、現場の経験の共有' }
      ]
    },
    build: {
      title: 'アイデアが\u200b製品になるまで',
      steps: [ '日々の中で不便に気づきます。', '自分が使いたい製品を企画します。', 'AIと一緒に調べ、設計します。', '試作品をつくり、自分で使います。', '確かめて、直します。', '実際に使う人へ届けます。' ],
      example: 'Mellowも旅から始まりました。数秒ずつ撮った場面を、一日の終わりにひとつにつなげてみたい。その思いつきが、2026年12月にApp Storeに並びました。', link: 'Mellowの話を読む'
    },
    tools: { title: '使っている道具', text: 'いまの制作と、これまでの仕事で実際に使っているものです。', groups: [ [ 'IT', 'Microsoft 365, Azure, Entra ID, Intune, Jira' ], [ 'Apple', 'Swift, SwiftUI, Xcode, AVFoundation' ], [ 'Web', 'React, Next.js, TypeScript' ], [ 'Backend', 'Supabase, PostgreSQL' ], [ 'Infrastructure', 'Vercel, GitHub' ], [ 'AI', 'ChatGPT, Codex, Claude Code' ], [ 'Creative', 'FFmpeg、フォント制作ツール' ] ] },
    beyond: { title: '仕事を離れたChris', text: '旅先で歩いていて、足を止めた場所です。どれも自分で撮りました。', topics: [ '日本の旅', '写真と動画', '日本語の勉強', '音楽とジャズ', '手書きとタイポグラフィ', 'モータースポーツ' ], enoden: '江ノ電の窓から見える風景' },
    contact: { title: 'お話ししませんか', text: 'ご一緒できそうなことや気になることがあれば、気軽にご連絡ください。', mail: [ [ 'お仕事のお問い合わせ', '[お仕事] ' ], [ 'コラボレーション・講演', '[コラボ・講演] ' ] ], elsewhere: 'ほかの場所' }
  }
};
