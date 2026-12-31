// Portfolio copy: the homepage, projects and About, one object per storefront language. Layout code holds no copy.
// Product facts were checked against the App Store record and Mellow's public pages on 2026-12-26. Pure module.
// U+200B marks where a Japanese line may wrap; nowhere else.
export const github = 'https://github.com/lunalism';

export const portfolio = {
  ko: {
    meta: {
      home: [ 'coconenne. — Chris가 만드는 앱과 글자, 기록의 도구', 'iPhone 브이로그 앱 Mellow, 손글씨 교재와 디지털 다이어리, 서체 FUMIUNE까지. Chris가 직접 기획하고 만드는 coconenne(코코넨네)입니다.' ],
      projects: [ '프로젝트', 'Chris가 만든 앱과 서체, 그리고 지금 만들고 있는 것들.' ],
      about: [ 'Chris 소개', 'IT 엔지니어로 일해 온 길과 하는 일, 만드는 방식, 쓰는 도구. coconenne를 만드는 Chris를 소개합니다.' ]
    },
    statement: '일상의 작은 순간을 발견하고, 그것을 기록하는 도구를 만듭니다.',
    hero: {
      label: '대표 앱',
      platform: 'iPhone',
      line: '짧은 순간, 오래 남는 추억.',
      text: '여행길에 스친 풍경부터 평범한 오늘까지. 몇 초씩 담은 장면에 자막과 음악을 더해 짧은 브이로그로 남겨 보세요.',
      badge: 'App Store에서 다운로드',
      store: 'https://apps.apple.com/kr/app/id6851109478',
      more: 'Mellow 자세히 보기',
      by: 'Made by Chris',
      langs: [ [ 'ko', '한국어' ], [ 'en', 'English' ], [ 'ja', '日本語' ] ]
    },
    demo: {
      group: 'Mellow 실제 앱 화면',
      steps: [ '촬영', '편집', '자막', '음악', '완성' ],
      alts: [ '바닷가 도로를 촬영하는 화면. 1초부터 5초까지 길이를 고를 수 있다.', '클립 세 개를 늘어놓고 편집하는 화면', '영상 위에 KAMAKURA 08:57 자막을 넣는 화면', '원본 소리와 배경음악 크기를 따로 조절하는 화면', '완성한 영상을 확인하고 저장하는 화면' ],
      prev: '이전 화면',
      next: '다음 화면',
      zoom: '앱 화면 크게 보기',
      of: '{n} / 5, {name}',
      swap: '{place}. 눌러서 다른 사진 보기',
      close: '닫기'
    },
    places: { kamakura: 'Kamakura, Japan', tokyo: 'Tokyo, Japan', kasukabe: 'Kasukabe, Japan' },
    photoAlt: { kamakura: '바다로 내려가는 가마쿠라의 언덕길', tokyo: '불 켜진 도쿄의 밤거리', kasukabe: '보도블록이 깔린 카스카베의 맑은 거리' },
    projects: {
      title: '지금 만들고 있는 것들.',
      titleAll: '프로젝트',
      text: '영상 편집기부터 글자, 작은 픽셀 어항과 개발 도구까지. 직접 사용하고 싶은 것들을 하나씩 만들고 있습니다.',
      all: '프로젝트 모두 보기',
      released: '출시',
      dev: '개발 중',
      planning: '기획 중',
      playhead: '재생 위치 움직이기',
      notApp: '픽셀 그림으로 그려 본 콘셉트',
      notKit: '브라우저에서 만져 보는 콘셉트',
      tank: { feed: '어항에 먹이 주기', hint: '누르면 먹이가 떨어져요', pause: '멈추기', move: '움직이기' },
      kit: { framework: '프레임워크', theme: '다크 모드', light: '라이트', dark: '다크', save: '저장', saved: '저장됨', alerts: '알림', volume: '음량', period: '기간', periods: [ '일', '주', '월' ], code: '코드로 쓰면' },
      concept: '편집 과정을 나타낸 개념 그림',
      draft: '실제 개발 시안, 확정 전',
      draftSa: 'FUMIUNE로 그린 글자 ‘사’의 이전 시안과 지금 시안',
      compare: '이전 시안과 지금 시안 비교',
      before: '이전',
      now: '지금',
      items: {
        mellow: { name: 'Mellow', platform: '브이로그 앱 · iPhone', text: '몇 초씩 찍은 장면을 모아 만드는 브이로그.' },
        otf: { name: 'ON THE FRAME', platform: '영상 편집기 · macOS', text: '영상과 소리, 자막을 한 타임라인에서 엮는 Mac용 영상 편집기.' },
        fumiune: { name: 'FUMIUNE', platform: '다국어 서체', text: '한국어와 영어, 일본어를 한 벌에 담으려는 서체. 지금은 한글을 한 글자씩 그리고 있습니다.' },
        eohang: { name: 'EOHANG', local: '어항', platform: '픽셀 아트 어항 · iPhone, iPad', text: '까만 화면에 물고기가 헤엄치는 작은 어항. 먹이를 주고, 가만히 바라보며 쉬는 앱으로 그리고 있습니다.' },
        uinela: { name: 'UInela', platform: 'UI 컴포넌트 · React, SwiftUI', text: '버튼과 스위치처럼 앱마다 다시 만들게 되는 부품을, 웹과 Apple 앱에서 함께 쓰도록 모으려고 합니다.' }
      }
    },
    shelf: {
      title: '손으로 쓰는 시간.',
      text: 'Chris가 coconenne에서 직접 만드는 손글씨 교재와 디지털 다이어리입니다.',
      all: '교재와 다이어리 모두 보기',
      order: [ 'bimojiFree', 'koreanFree', 'monthly' ],
      status: { free: '무료 PDF, 로그인 없이 받기', freeOutside: '무료 PDF, Gumroad에서 받기', freeSoon: '무료 배포 준비 중', onSale: '판매 중', soon: '판매 준비 중', unknown: '판매 상태를 확인하지 못했습니다' },
      bimojiFree: { name: '하루 한 장, 일본어 손글씨 교정', meta: '일본어 연습 · 한국어 해설', alt: '무료 교재 大人の美文字練習帳 표지' },
      koreanFree: { name: 'Beautiful Korean Handwriting', nameLang: 'en', meta: '한국어 연습 · 영어 해설', alt: '무료 교재 Beautiful Korean Handwriting 표지' },
      monthly: { name: '365일 일본어 바른 글씨 습관', meta: '일본어 연습 · 한국어 해설 · 월간 12권' },
      diary: {
        name: '하루를 모으는 다이어리',
        text: '6개월부터 5년까지, 날짜가 들어 있는 판과 직접 적는 판이 있습니다. 태블릿에서 펼쳐 쓰는 PDF입니다.',
        link: '다이어리 고르기',
        alts: [ '6개월 다이어리, 오트밀', '1년 다이어리, 세이지', '2년 다이어리, 더스티 블루', '3년 다이어리, 로즈 베이지', '5년 다이어리, 아쿠아' ]
      }
    },
    about: {
      title: [ '안녕하세요.', 'Chris입니다' ],
      text: [ '모터스포츠 현장에서 IT 엔지니어로 일했고, 지금은 coconenne라는 이름으로 다양한 제품을 만들고 있습니다.', '여행에서 발견한 순간은 앱으로, 외국어를 공부하며 느낀 즐거움은 교재로, 글자에 대한 관심은 서체로 이어지고 있습니다.', '직접 사용하고 싶은 것들을 직접 만듭니다.' ],
      more: 'Chris 소개 더 보기'
    },
    tabs: [ '손글씨 교재', '다이어리', '무료 교재' ]
  },
  en: {
    meta: {
      home: [ 'coconenne. — Apps, letters and diaries made by Chris', 'Mellow, a vlog app for iPhone. Handwriting workbooks, digital diaries and the FUMIUNE typeface. All designed and made by Chris.' ],
      projects: [ 'Projects', 'Apps and typefaces by Chris, finished and in progress.' ],
      about: [ 'About Chris', 'Meet Chris, the maker of coconenne: the road from IT engineering to apps, a typeface and workbooks.' ]
    },
    statement: 'I notice the small moments in a day, and make tools for keeping them.',
    hero: {
      label: 'Featured app',
      platform: 'iPhone',
      line: 'Little moments, lasting memories.',
      text: 'A view from the road, or an ordinary Tuesday. Record a few seconds at a time, add a caption and some music, and keep it as a short vlog.',
      badge: 'Download on the App Store',
      store: 'https://apps.apple.com/app/id6851109478',
      more: 'More about Mellow',
      by: 'Made by Chris',
      langs: [ [ 'en', 'English' ], [ 'ko', '한국어' ], [ 'ja', '日本語' ] ]
    },
    demo: {
      group: 'Real screens from Mellow',
      steps: [ 'Capture', 'Edit', 'Captions', 'Music', 'Preview' ],
      alts: [
        'Recording a seaside road, with clip lengths from one to five seconds',
        'Editing three clips on one screen',
        'Adding the caption KAMAKURA 08:57 over a clip',
        'Setting the original sound and the music separately',
        'Checking the finished video before saving it'
      ],
      prev: 'Previous screen',
      next: 'Next screen',
      zoom: 'Enlarge the app screen',
      of: '{n} of 5, {name}',
      swap: '{place}. Press for another photo',
      close: 'Close'
    },
    places: { kamakura: 'Kamakura, Japan', tokyo: 'Tokyo, Japan', kasukabe: 'Kasukabe, Japan' },
    photoAlt: { kamakura: 'A road running downhill to the sea in Kamakura', tokyo: 'A lit-up street in Tokyo at night', kasukabe: 'A sunny paved street in Kasukabe' },
    projects: {
      title: 'What I’m making now.',
      titleAll: 'Projects',
      text: 'A video editor, a typeface, a small pixel aquarium, a set of interface parts. One at a time, I’m making the things I want to use.',
      all: 'See all projects',
      released: 'Released',
      dev: 'In development',
      planning: 'In planning',
      playhead: 'Move the playhead',
      notApp: 'A concept in pixels, not the app',
      notKit: 'A concept to try in the browser',
      tank: { feed: 'Feed the fish', hint: 'Press to drop some food', pause: 'Pause', move: 'Move' },
      kit: { framework: 'Framework', theme: 'Dark mode', light: 'Light', dark: 'Dark', save: 'Save', saved: 'Saved', alerts: 'Alerts', volume: 'Volume', period: 'Period', periods: [ 'Day', 'Week', 'Month' ], code: 'Written as code' },
      concept: 'Concept drawing of editing, not the app',
      draft: 'Actual working draft, not final',
      draftSa: 'Earlier and current drafts of the Hangul letter 사 for FUMIUNE',
      compare: 'Compare the earlier and current drafts',
      before: 'Earlier',
      now: 'Now',
      items: {
        mellow: { name: 'Mellow', platform: 'Vlog app · iPhone', text: 'Short vlogs, gathered a few seconds at a time.' },
        otf: { name: 'ON THE FRAME', platform: 'Video editor · macOS', text: 'A Mac video editor that brings footage, sound and subtitles together on one timeline.' },
        fumiune: { name: 'FUMIUNE', platform: 'Multilingual typeface', text: 'A typeface meant to hold Korean, English and Japanese in one family. The Hangul is being drawn now, one letter at a time.' },
        eohang: { name: 'EOHANG', local: '어항', platform: 'Pixel aquarium · iPhone, iPad', text: 'A small dark tank with pixel fish in it. The name is Korean for “fish tank”. Feed them, watch them, take a breath.' },
        uinela: { name: 'UInela', platform: 'UI components · React, SwiftUI', text: 'Buttons, switches and the other parts every app ends up making again, gathered for the web and for Apple apps.' }
      }
    },
    shelf: {
      title: 'Time to write by hand.',
      text: 'Handwriting workbooks and digital diaries, made by Chris at coconenne.',
      all: 'See all books and diaries',
      order: [ 'koreanFree', 'monthly', 'bimojiFree' ],
      status: { free: 'Free PDF, no sign-in', freeOutside: 'Free PDF, on Gumroad', freeSoon: 'Free download coming soon', onSale: 'On sale', soon: 'Coming soon', unknown: 'Availability could not be checked' },
      bimojiFree: { name: 'Japanese handwriting, a page a day', meta: 'Practice Japanese · explained in Korean', alt: 'Cover of the Japanese handwriting workbook 大人の美文字練習帳' },
      koreanFree: { name: 'Beautiful Korean Handwriting', meta: 'Practice Korean · explained in English', alt: 'Cover of Beautiful Korean Handwriting' },
      monthly: { name: '365 Days of Beautiful Korean Handwriting', meta: 'Practice Korean · explained in English · 12 monthly issues' },
      diary: {
        name: 'A diary to gather your days',
        text: 'From six months to five years, with dates printed or left for you to fill in. A PDF to open on your tablet, in an English or a Korean edition.',
        link: 'Choose a diary',
        alts: [ 'Six-month diary, Oatmeal', 'One-year diary, Sage', 'Two-year diary, Dusty Blue', 'Three-year diary, Rose Beige', 'Five-year diary, Aqua' ]
      }
    },
    about: {
      title: [ 'Hi, I’m Chris' ],
      text: [
        'I worked as an IT engineer in motorsport. These days I make all kinds of things under the name coconenne.',
        'Moments I came across while traveling led to an app. The fun of learning languages led to workbooks. A curiosity about letters is leading to a typeface.',
        'I make the things I want to use myself.'
      ],
      more: 'More about Chris'
    },
    tabs: [ 'Workbooks', 'Diaries', 'Free workbook' ]
  },
  ja: {
    meta: {
      home: [ 'coconenne. — Chrisがつくるアプリと文字、記録の道具', 'iPhoneのVlogアプリMellow、手書き練習帳、デジタルダイアリー、書体FUMIUNE。Chrisが企画から制作まで手がけるcoconenneです。' ],
      projects: [ 'プロジェクト', 'Chrisがつくったアプリと書体、そしていま制作中のもの。' ],
      about: [ 'Chrisについて', 'ITエンジニアとしての歩み、取り組んでいること、つくり方、使っている道具。coconenneをつくるChrisの紹介です。' ]
    },
    statement: '日々の小さな瞬間を見つけて、\u200bそれを残すための道具をつくっています。',
    hero: {
      label: '代表作',
      platform: 'iPhone',
      line: '小さな瞬間を、\u200bずっと残る思い出に。',
      text: '旅先で見かけた景色も、いつもの一日も。数秒ずつ撮った場面に字幕と音楽を添えて、短いVlogに残せます。',
      badge: 'App Storeからダウンロード',
      store: 'https://apps.apple.com/jp/app/id6851109478',
      more: 'Mellowを詳しく見る',
      by: 'Made by Chris',
      langs: [ [ 'ja', '日本語' ], [ 'ko', '한국어' ], [ 'en', 'English' ] ]
    },
    demo: {
      group: 'Mellowの実際の画面',
      steps: [ '撮影', '編集', '字幕', '音楽', '完成' ],
      alts: [ '海沿いの道を撮影する画面。長さは1秒から5秒まで選べる', '3つのクリップを並べて編集する画面', '動画にKAMAKURA 08:57の字幕を入れる画面', '元の音とBGMの大きさを別々に調整する画面', '完成した動画を確認して保存する画面' ],
      prev: '前の画面',
      next: '次の画面',
      zoom: 'アプリの画面を拡大',
      of: '{n} / 5、{name}',
      swap: '{place}。押すと別の写真に替わります',
      close: '閉じる'
    },
    places: { kamakura: 'Kamakura, Japan', tokyo: 'Tokyo, Japan', kasukabe: 'Kasukabe, Japan' },
    photoAlt: { kamakura: '海へと下る鎌倉の坂道', tokyo: '明かりのともる東京の夜の通り', kasukabe: 'ブロック舗装の続く、晴れた日の春日部の通り' },
    projects: {
      title: 'いま、\u200bつくっているもの。',
      titleAll: 'プロジェクト',
      text: '動画編集アプリから文字、小さなドット絵の水槽、開発の道具まで。自分が使いたいものを、ひとつずつつくっています。',
      all: 'すべてのプロジェクト',
      released: '公開中',
      dev: '開発中',
      planning: '企画中',
      playhead: '再生位置を動かす',
      notApp: 'ドット絵で描いたコンセプト',
      notKit: 'ブラウザで触れるコンセプト',
      tank: { feed: '水槽にえさをあげる', hint: '押すとえさが落ちます', pause: '止める', move: '動かす' },
      kit: { framework: 'フレームワーク', theme: 'ダークモード', light: 'ライト', dark: 'ダーク', save: '保存', saved: '保存済み', alerts: '通知', volume: '音量', period: '期間', periods: [ '日', '週', '月' ], code: 'コードで書くと' },
      concept: '編集の様子を表したイメージ図',
      draft: '実際の制作中の試作（未確定）',
      draftSa: 'FUMIUNEのハングル「사」の以前の試作といまの試作',
      compare: '以前の試作といまの試作を比べる',
      before: '以前',
      now: 'いま',
      items: {
        mellow: { name: 'Mellow', platform: 'Vlogアプリ · iPhone', text: '数秒ずつ撮った場面を集めてつくるVlog。' },
        otf: { name: 'ON THE FRAME', platform: '動画編集 · macOS', text: '動画と音、字幕をひとつのタイムラインで組み合わせる、Mac用の動画編集アプリ。' },
        fumiune: { name: 'FUMIUNE', platform: '多言語書体', text: '韓国語、英語、日本語をひとつに収めることを目指す書体。いまはハングルを一文字ずつ描いています。' },
        eohang: { name: 'EOHANG', local: '어항', platform: 'ドット絵の水槽 · iPhone、iPad', text: '黒い画面を魚が泳ぐ、小さな水槽。名前は韓国語で「金魚鉢」。えさをあげて、ただ眺めて休むためのアプリを考えています。' },
        uinela: { name: 'UInela', platform: 'UIコンポーネント · React、SwiftUI', text: 'ボタンやスイッチなど、アプリのたびにつくり直す部品を、WebでもAppleのアプリでも使えるようにまとめるつもりです。' }
      }
    },
    shelf: {
      title: '手で書く時間。',
      text: 'Chrisがcoconenneでつくる、手書き練習帳とデジタルダイアリーです。',
      all: '教材とダイアリーを見る',
      order: [ 'koreanFree', 'monthly', 'bimojiFree' ],
      status: { free: '無料PDF、ログイン不要', freeOutside: '無料PDF、Gumroadで配布', freeSoon: '無料配布の準備中', onSale: '販売中', soon: '販売準備中', unknown: '販売状況を確認できませんでした' },
      bimojiFree: { name: '大人の美文字練習帳', meta: '日本語の練習 · 韓国語解説', alt: '無料練習帳「大人の美文字練習帳」の表紙' },
      koreanFree: { name: 'ハングル美文字練習帳', meta: '韓国語の練習 · 日本語解説', alt: '無料練習帳「ハングル美文字練習帳 はじめての30日間」の表紙' },
      monthly: { name: '365日、韓国語の手書き練習', meta: '韓国語の練習 · 日本語解説 · 月刊12冊' },
      diary: { name: '日々をあつめるダイアリー', text: '6か月から5年まで。日付入りと、自分で書き込むタイプがあります。タブレットで開いて使うPDFで、韓国語版と英語版があります。', link: 'ダイアリーを選ぶ', alts: [ '6か月、オートミール', '1年、セージ', '2年、ダスティブルー', '3年、ローズベージュ', '5年、アクア' ] }
    },
    about: {
      title: [ 'はじめまして、', 'Chrisです' ],
      text: [ 'モータースポーツの現場でITエンジニアとして働き、いまはcoconenneという名前でさまざまなものをつくっています。', '旅先で出会った瞬間はアプリに、外国語を学ぶ楽しさは教材に、文字への興味は書体につながっています。', '自分が使いたいものを、自分でつくっています。' ],
      more: 'Chrisについてもっと読む'
    },
    tabs: [ '手書き練習帳', 'ダイアリー', '無料練習帳' ]
  }
} as const;
