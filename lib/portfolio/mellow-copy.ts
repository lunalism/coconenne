// Mellow product page copy. Every product claim was checked against the App Store record, the README, the public
// support and privacy pages and the released 1.0 source on 2026-12-26. Pure module.
export const tracks = [ 'A Little Moment', 'Morning Light', 'Little Steps', 'Home Again', 'Sunday Walk', 'Where the Sky Ends', 'First Train', 'Slow Morning', 'Window Seat', 'Table for Two' ] as const;
export const captionColors = [
  '#ffffff', '#16161b',
  '#ffe270', '#ffaf72',
  '#ff9fbd', '#b2f3cf',
  '#90d8ff', '#d3b7ff'
] as const;
/** The earlier support and privacy pages, which Mellow 1.0 itself opens. Linked only while the pages on this site are not published. */
export const mellowEarlier = { support: 'https://lunalism.github.io/Mellow/support/?lang=', privacy: 'https://lunalism.github.io/Mellow/privacy/?lang=' };

export const mellow = {
  ko: {
    meta: [ 'Mellow — 1초 영상을 이어 만드는 iPhone 브이로그 앱', '1초에서 5초짜리 짧은 영상을 이어 붙이고 자막과 음악을 더해 세로 브이로그를 만드는 무료 iPhone 어플입니다. 계정과 광고가 없고, 앱이 영상을 서버로 보내지 않습니다.' ],
    label: 'iPhone 앱 · 무료',
    line: '짧은 순간, 오래 남는 추억.',
    text: '몇 초씩 담은 일상의 장면을 이어 나만의 작은 브이로그를 만들어 보세요.',
    tryIt: '브라우저에서 먼저 해보기',
    facts: 'iOS 18.0 이상 · 한국어, 영어, 일본어',
    reel: {
      title: '세 순간',
      group: '가마쿠라 바다에서 찍은 세 장면',
      names: [ '바닷길', '파도', '모래사장' ],
      captions: [ '바다를 따라', '파도가 닿는 곳', '모래 위를 걷다' ],
      alts: [ '차창 밖으로 지나가는 가마쿠라의 바닷가 도로', '모래사장으로 밀려오는 파도', '보드를 들고 바닷가를 걷는 사람의 먼 모습' ],
      play: '세 순간 이어 보기',
      pause: '일시정지',
      resume: '이어서 보기',
      again: '처음부터',
      one: '{name} 장면만 보기',
      loading: '불러오는 중',
      note: 'Chris가 가마쿠라에서 찍은 영상입니다. 소리는 없습니다.',
      failed: '영상을 불러오지 못해 사진으로 보여 드립니다.'
    },
    lab: {
      title: '설치하기 전에, 한번 만들어 보세요.',
      text: '촬영부터 저장까지 여섯 단계를 이 페이지에서 해볼 수 있습니다.',
      tabs: [ '촬영', '편집', '자막', '음악', '미리보기', '저장' ],
      tabsLabel: '단계',
      mode: [ '체험', '실제 앱 화면' ],
      modeLabel: '화면 종류',
      reset: '처음으로 되돌리기',
      note: '실제 여행 영상으로 만든 브라우저 체험입니다. 실제 앱과 화면이 다릅니다.',
      realNote: 'Mellow 1.0의 실제 화면입니다.',
      steps: [
        [ '한 번 누르면, 몇 초.', '1초부터 5초까지 길이를 고르고 촬영을 시작하세요. 시간이 되면 저절로 멈추고, 원하면 먼저 멈춰도 됩니다.', '이 페이지는 카메라와 마이크를 쓰지 않습니다. 실제 앱에서는 촬영한 클립이 사진 앱에 저장되고, 프로젝트를 만들 때 골라 넣습니다. 이미 찍어 둔 세로 영상도 가져올 수 있습니다.' ],
        [ '좋은 부분만, 보고 싶은 순서로.', '클립을 골라 앞뒤로 옮기고 필요한 만큼만 남기세요. 끌어서 옮겨도 되고 버튼을 눌러도 됩니다.', '앱에서는 화면 구도도 바꿀 수 있습니다.' ],
        [ '장소, 시간, 짧은 생각.', '고른 클립 위에 바로 적습니다. 글자색과 크기, 위치를 바꿔 보세요.', '입력한 글자는 이 화면에서만 쓰이고 저장하거나 전송하지 않습니다. 앱에서는 글꼴 다섯 가지와 윤곽선, 불투명도도 고를 수 있습니다.' ],
        [ '음악과 현장의 소리를 나란히.', '음악 10곡 중 하나를 고르고 원본 소리와 크기를 맞춥니다. 음악은 영상 길이에 맞춰 서서히 시작하고 끝납니다.', '이 페이지에서는 소리가 나지 않습니다. 곡은 앱에서 들을 수 있습니다.' ],
        [ '저장하기 전에, 처음부터 끝까지.', '고른 순서와 길이, 자막이 이어진 모습을 확인하세요.', '' ],
        [ '사진 앱에 저장하고, 원하는 곳으로.', '1080×1920 세로 영상을 30fps MP4로 저장합니다. iOS 공유 시트로 바로 보낼 수도 있습니다.', '이 체험은 영상 파일을 만들지 않습니다.' ]
      ],
      alts: [ '바닷가 도로를 촬영하는 화면. 1초부터 5초까지 길이를 고를 수 있다.', '클립 세 개를 늘어놓고 편집하는 화면', '영상 위에 KAMAKURA 08:57 자막을 넣는 화면', '원본 소리와 배경음악 크기를 따로 조절하는 화면', '완성한 영상을 확인하는 화면', '영상 저장과 공유 버튼이 있는 최종 확인 화면' ],
      ui: {
        length: '촬영 길이',
        sec: '{n}초',
        record: '촬영 시작',
        stop: '멈추기',
        recording: '촬영 중',
        added: '{n}초 클립을 추가했습니다. 모두 {c}개입니다.',
        short: '너무 짧아요. 최소 1초',
        full: '체험에서는 클립을 6개까지 담을 수 있습니다.',
        clips: '클립',
        clip: '클립 {n}, {name}, {s}초',
        back: '앞으로',
        forward: '뒤로',
        remove: '삭제',
        undo: '실행 취소',
        moved: '{n}번째로 옮겼습니다.',
        removed: '클립을 삭제했습니다. 실행 취소할 수 있습니다.',
        last: '클립은 하나 이상 있어야 합니다.',
        start: '시작',
        end: '끝',
        trim: '길이 조절',
        caption: '자막',
        sample: '오늘도 좋은 하루.',
        placeholder: '자막을 입력하세요',
        color: '글자색',
        colors: [
          '흰색',   '검은색',
          '노란색', '살구색',
          '분홍색', '민트색',
          '하늘색', '라벤더색'
        ],
        pos: '위치',
        positions: [ '위', '가운데', '아래' ],
        size: '크기',
        sizes: [ '작게', '보통', '크게' ],
        music: '배경음악',
        none: '음악 없음',
        original: '원본 소리 (고른 클립)',
        volume: '배경음악 크기',
        levels: '클립마다 정한 원본 소리와 전체 음악의 크기를 나타낸 그림',
        play: '재생',
        pause: '일시정지',
        restart: '처음부터',
        seek: '재생 위치',
        result: '클립 {c}개, {t}초',
        resetDone: '처음 상태로 되돌렸습니다.',
        store: 'App Store에서 Mellow 받기'
      },
      media: [ '바닷길', '파도', '모래사장', '바닷길, 새로 담은 장면', '파도, 새로 담은 장면', '모래사장, 새로 담은 장면' ]
    },
    film: {
      title: 'Made with Mellow.',
      text: '몇 초의 순간들이 모여,\n하나의 이야기가 됩니다.',
      facts: '4 clips. 20 seconds. One memory.',
      parts: [ 'Kamakura', 'Enoden', 'Tokyo' ],
      note: '이 영상은 Mellow에서 직접 편집하고 저장했습니다. 웹에서는 소리 없이 재생됩니다.',
      alt: 'Mellow로 만든 여행 영상', play: '영상 재생', pause: '일시정지', resume: '이어서 보기', again: '처음부터', seek: '재생 위치', failed: '영상을 불러오지 못했습니다.'
    },
    story: {
      title: '여행에서 시작된 작은 아이디어.',
      text: [
        '여행을 하다 보면 오래 기억하고 싶은 순간들이 있습니다.',
        '전철 창밖으로 지나가는 풍경,\n우연히 들어선 골목,\n걷다가 마주친 바다.',
        '그런 순간들을 몇 초씩 담아 두었다가, 하루가 끝날 때 하나의 영상으로 이어 보면 어떨까 생각했습니다.',
        '그렇게 Mellow를 만들기 시작했습니다.',
        '앱을 열고, 몇 초를 담고, 마음에 드는 순서로 이어 붙이는 것.',
        '평범했던 오늘을 언젠가 다시 꺼내 볼 수 있도록.'
      ],
      sign: 'Chris'
    },
    info: {
      title: '제품 정보',
      groups: [
        [ '이용 환경', [ [ '이름', 'Mellow: Everyday Vlog' ], [ '가격', '무료' ], [ '기기', 'iPhone, iOS 18.0 이상' ], [ '언어', '한국어, 영어, 일본어' ], [ '버전', '1.0 (2026년 12월 25일)' ] ] ],
        [ '촬영과 편집', [ [ '촬영', '1초에서 5초, 후면과 전면 카메라' ], [ '편집', '길이, 구도, 순서, 실행 취소' ], [ '자막', '글꼴 5가지, 글자색 8가지, 윤곽선' ], [ '소리', '원본 소리와 내장 음악 10곡' ] ] ],
        [ '저장', [ [ '크기', '세로 1080×1920' ], [ '프레임', '30fps' ], [ '형식', 'MP4, 사진 앱에 저장하거나 공유' ], [ '프로젝트', '가장 최근 1개 보관' ] ] ],
        [ '개인정보와 지원', [ [ '계정과 광고', '없음' ], [ '사용 분석', '없음' ], [ '영상', '앱이 서버로 보내지 않음' ] ] ]
      ],
      links: [ '지원 및 문의', '개인정보처리방침', '이용약관' ]
    },
    faq: {
      title: '자주 묻는 질문',
      items: [
        [ 'Mellow는 어떤 앱인가요?', '1초에서 5초짜리 세로 영상을 이어 붙이고 자막과 음악을 더해 짧은 브이로그를 만드는 iPhone 앱입니다.' ],
        [ '어떤 iPhone에서 쓸 수 있나요?', 'iOS 18.0 이상이 필요합니다. iPhone 12 이후의 기본 크기와 큰 화면 모델에 맞춰 만들고 시험했습니다.' ],
        [ '찍은 영상이 서버로 올라가나요?', '아니요. 촬영과 편집, 저장은 iPhone 안에서 이루어집니다. 직접 공유할 때만 영상이 밖으로 나갑니다. iCloud 사진처럼 iPhone 자체 기능은 iPhone 설정을 따릅니다.' ],
        [ '이미 찍어 둔 영상도 쓸 수 있나요?', '1초 이상인 세로 QuickTime 영상(H.264, HEVC)을 사진 앱에서 가져올 수 있습니다. 긴 영상은 최대 5초 구간을 골라 씁니다.' ],
        [ '프로젝트를 여러 개 보관할 수 있나요?', '1.0은 가장 최근 프로젝트 하나를 보관합니다. 새 프로젝트를 시작하면 확인을 거쳐 이전 프로젝트를 바꾸므로, 완성한 영상은 먼저 사진 앱에 저장해 두세요.' ],
        [ 'Mellow에서 지우면 사진 앱의 원본도 지워지나요?', '아니요. Mellow 안의 복사본만 지워지고 사진 앱의 영상은 그대로 남습니다.' ]
      ]
    },
    cta: { title: '오늘의 몇 초부터.', text: '무료로 받아 첫 클립을 찍어 보세요.', qr: 'iPhone 카메라로 비추면 App Store가 열립니다.' },
    credit: 'Apple, Apple 로고, iPhone은 미국과 그 밖의 나라에서 등록된 Apple Inc.의 상표입니다. App Store는 Apple Inc.의 서비스표입니다.'
  },
  en: {
    meta: [
      'Mellow — an iPhone app for vlogs made a few seconds at a time',
      'Join clips of one to five seconds, add captions and music, and keep the day as a vertical vlog. Free for iPhone, with no account, no ads and no uploads.'
    ],
    label: 'App for iPhone · Free',
    line: 'Little moments, lasting memories.',
    text: 'Join a few seconds from here and there into a short vlog of your own day.',
    tryIt: 'Try it in your browser first',
    facts: 'iOS 18.0 or later · English, Korean, Japanese',
    reel: {
      title: 'Three little moments',
      group: 'Three moments by the sea in Kamakura',
      names: [ 'Coast road', 'Waves', 'Beach' ],
      captions: [ 'Along the sea', 'Where the waves reach', 'A walk on the sand' ],
      alts: [ 'A coastal road in Kamakura passing outside a window', 'Waves rolling up to the sand', 'A distant figure walking along the shore with a board' ],
      play: 'Play the three moments',
      pause: 'Pause',
      resume: 'Keep watching',
      again: 'From the start',
      one: 'Play {name} only',
      loading: 'Loading',
      note: 'Filmed by Chris in Kamakura. There is no sound.',
      failed: 'The video did not load, so you are seeing photos instead.'
    },
    lab: {
      title: 'Make one before you install it.',
      text: 'Six steps, from recording to saving, that you can try right on this page.',
      tabs: [ 'Capture', 'Edit', 'Caption', 'Music', 'Preview', 'Export' ],
      tabsLabel: 'Steps',
      mode: [ 'Try it', 'Real app screens' ],
      modeLabel: 'What the screen shows',
      reset: 'Start over',
      note: 'A browser simulation made with real travel footage. The app itself looks different.',
      realNote: 'Real screens from Mellow 1.0.',
      steps: [
        [
          'One tap, a few seconds.',
          'Pick a length from one to five seconds and start recording. It stops by itself, or earlier if you like.',
          'This page never uses your camera or microphone. In the app, each clip is saved to Photos, and you choose clips when you start a project. Vertical videos you already have work too.'
        ],
        [ 'Only the good part, in your order.', 'Choose a clip, move it, and keep just the part you want. Drag it, or use the buttons.', 'In the app you can also change the framing.' ],
        [
          'A place, a time, a thought.',
          'Write straight onto the clip you chose. Try another color, size or position.',
          'What you type stays on this screen. It is never stored or sent. The app also has five fonts, outlines and opacity.'
        ],
        [
          'Music beside the sound of the place.',
          'Choose one of ten tracks and balance it with the original sound. The music fades in and out to fit your video.',
          'This page makes no sound. You can hear the tracks in the app.'
        ],
        [ 'Watch it through before you save.', 'See your order, lengths and captions play as one video.', '' ],
        [ 'Save it to Photos, or send it on.', 'Mellow saves a vertical 1080 × 1920 MP4 at 30 fps. You can also send it from the iOS share sheet.', 'This simulation does not create a video file.' ]
      ],
      alts: [
        'Recording a seaside road, with clip lengths from one to five seconds',
        'Editing three clips on one screen',
        'Adding the caption KAMAKURA 08:57 over a clip',
        'Setting the original sound and the music separately',
        'Reviewing the finished video',
        'The final review screen with its save and share buttons'
      ],
      ui: {
        length: 'Clip length',
        sec: '{n} s',
        record: 'Start recording',
        stop: 'Stop',
        recording: 'Recording',
        added: 'Added a {n}-second clip. You now have {c}.',
        short: 'Too short. 1 second minimum',
        full: 'This simulation holds up to six clips.',
        clips: 'Clips',
        clip: 'Clip {n}, {name}, {s} seconds',
        back: 'Earlier',
        forward: 'Later',
        remove: 'Delete',
        undo: 'Undo',
        moved: 'Moved to position {n}.',
        removed: 'Clip deleted. You can undo this.',
        last: 'Keep at least one clip.',
        start: 'Start',
        end: 'End',
        trim: 'Trim',
        caption: 'Caption',
        sample: 'A little moment from today.',
        placeholder: 'Enter a caption',
        color: 'Text color',
        colors: [
          'White',  'Black',
          'Yellow', 'Apricot',
          'Pink',   'Mint',
          'Sky',    'Lavender'
        ],
        pos: 'Position',
        positions: [ 'Top', 'Middle', 'Bottom' ],
        size: 'Size',
        sizes: [ 'Small', 'Medium', 'Large' ],
        music: 'Background music',
        none: 'No music',
        original: 'Original sound (chosen clip)',
        volume: 'Music volume',
        levels: 'A drawing of the original sound set for each clip and the music across the whole video',
        play: 'Play',
        pause: 'Pause',
        restart: 'Restart',
        seek: 'Playback position',
        result: 'Clips: {c}, {t} s in all',
        resetDone: 'Everything is back to the start.',
        store: 'Get Mellow on the App Store'
      },
      media: [ 'Coast road', 'Waves', 'Beach', 'Coast road, a new take', 'Waves, a new take', 'Beach, a new take' ]
    },
    film: {
      title: 'Made with Mellow.',
      text: 'A few little moments,\none story to remember.',
      facts: '4 clips. 20 seconds. One memory.',
      parts: [ 'Kamakura', 'Enoden', 'Tokyo' ],
      note: 'Edited and saved in Mellow. It plays without sound here.',
      alt: 'A travel video made in Mellow', play: 'Play the video', pause: 'Pause', resume: 'Keep watching', again: 'From the start', seek: 'Playback position', failed: 'The video did not load.'
    },
    story: {
      title: 'A small idea that began on a trip.',
      text: [
        'When you travel, there are moments you want to remember for a long time.',
        'The view passing a train window,\nan alley you turned into by chance,\nthe sea you came across on a walk.',
        'What if you kept a few seconds of each, and joined them into one video when the day was over?',
        'That is how I started making Mellow.',
        'Open the app, catch a few seconds, and join them in the order you like.',
        'So that an ordinary today is there to look back on, someday.'
      ],
      sign: 'Chris'
    },
    info: {
      title: 'Product information',
      groups: [
        [
          'Availability',
          [ [ 'Name', 'Mellow: Everyday Vlog' ], [ 'Price', 'Free' ], [ 'Device', 'iPhone with iOS 18.0 or later' ], [ 'Languages', 'English, Korean, Japanese' ], [ 'Version', '1.0 (December 25, 2026)' ] ]
        ],
        [
          'Recording and editing',
          [
            [ 'Recording', 'One to five seconds, rear and front cameras' ],
            [ 'Editing', 'Length, framing, order, undo' ],
            [ 'Captions', 'Five fonts, eight colors, outlines' ],
            [ 'Sound', 'Original sound and ten built-in tracks' ]
          ]
        ],
        [ 'Export', [ [ 'Size', 'Vertical 1080 × 1920' ], [ 'Frame rate', '30 fps' ], [ 'Format', 'MP4, saved to Photos or shared' ], [ 'Projects', 'Keeps the most recent one' ] ] ],
        [ 'Privacy and support', [ [ 'Account and ads', 'None' ], [ 'Analytics', 'None' ], [ 'Your videos', 'The app does not send them to a server' ] ] ]
      ],
      links: [ 'Support', 'Privacy Policy', 'Terms of Use' ]
    },
    faq: {
      title: 'Questions',
      items: [
        [ 'What is Mellow?', 'An iPhone app that joins vertical clips of one to five seconds, with captions and music, into a short vlog.' ],
        [ 'Which iPhones does it work on?', 'You need iOS 18.0 or later. It is designed and tested for iPhone 12 and later models with standard and larger screens.' ],
        [
          'Are my videos uploaded anywhere?',
          'No. Recording, editing and saving happen on your iPhone. A video leaves it only when you choose to share it. iPhone features such as iCloud Photos follow your iPhone settings.'
        ],
        [ 'Can I use videos I already have?', 'Yes, vertical QuickTime videos (H.264 or HEVC) of at least one second, from Photos. From a longer video you choose a part of up to five seconds.' ],
        [ 'Can I keep several projects?', 'Version 1.0 keeps one, the most recent. Starting a new project replaces it after you confirm, so save the finished video to Photos first.' ],
        [ 'If I delete a clip in Mellow, is the original deleted too?', 'No. Only Mellow’s own copy is removed. The video in Photos stays where it is.' ]
      ]
    },
    cta: { title: 'Start with a few seconds of today.', text: 'Free to download. Record your first clip.', qr: 'Point your iPhone camera here to open the App Store.' },
    credit: 'Apple, the Apple logo and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc.'
  },
  ja: {
    meta: [ 'Mellow — 数秒ずつ撮ってつくるiPhoneのVlogアプリ', '1秒から5秒の短い動画をつなぎ、字幕と音楽を添えて縦型Vlogをつくる無料のiPhoneアプリです。アカウントも広告もなく、アプリが動画をサーバーに送ることもありません。' ],
    label: 'iPhoneアプリ · 無料',
    line: '小さな瞬間を、\u200bずっと残る思い出に。',
    text: '数秒ずつ撮った日々の場面をつなげて、自分だけの短いVlogをつくれます。',
    tryIt: 'まずはブラウザで試す',
    facts: 'iOS 18.0以降 · 日本語、英語、韓国語',
    reel: {
      title: '3つの瞬間',
      group: '鎌倉の海で撮った3つの場面',
      names: [ '海沿いの道', '波', '砂浜' ],
      captions: [ '海に沿って', '波の届くところ', '砂の上を歩く' ],
      alts: [ '窓の外を流れる鎌倉の海沿いの道', '砂浜に寄せる波', 'ボードを持って波打ち際を歩く人の遠い姿' ],
      play: '3つの瞬間を続けて見る',
      pause: '一時停止',
      resume: '続きを見る',
      again: '最初から',
      one: '{name}の場面だけ見る',
      loading: '読み込み中',
      note: 'Chrisが鎌倉で撮った動画です。音は出ません。',
      failed: '動画を読み込めなかったため、写真で表示しています。'
    },
    lab: {
      title: '入れる前に、\u200bひとつ\u200bつくってみませんか。',
      text: '撮影から保存までの6つの手順を、このページで試せます。',
      tabs: [ '撮影', '編集', '字幕', '音楽', '確認', '保存' ],
      tabsLabel: '手順',
      mode: [ '試す', '実際の画面' ],
      modeLabel: '表示する画面',
      reset: '最初に戻す',
      note: '実際の旅の動画でつくったブラウザ用の体験です。実際のアプリとは画面が異なります。',
      realNote: 'Mellow 1.0の実際の画面です。',
      steps: [
        [ '一度押せば、\u200b数秒だけ。', '1秒から5秒まで長さを選んで、撮影を始めてください。時間になると自動で止まります。途中で止めることもできます。', 'このページはカメラもマイクも使いません。実際のアプリでは、撮ったクリップは写真アプリに保存され、プロジェクトをつくるときに選びます。すでにある縦向きの動画も使えます。' ],
        [ '好きなところだけを、\u200b好きな順番で。', 'クリップを選んで前後に動かし、必要な長さだけ残します。ドラッグでも、ボタンでも動かせます。', 'アプリでは構図も調整できます。' ],
        [ '場所、時間、\u200bちょっとした思い。', '選んだクリップの上にそのまま書き込みます。文字色やサイズ、位置を変えてみてください。', '入力した文字はこの画面だけで使い、保存も送信もしません。アプリでは5種類の書体、縁取り、不透明度も選べます。' ],
        [ '音楽と、\u200bその場の音を一緒に。', '10曲から1曲を選び、元の音とのバランスを整えます。音楽は動画の長さに合わせて、フェードインで始まり、フェードアウトで終わります。', 'このページでは音は出ません。曲はアプリで聴けます。' ],
        [ '保存する前に、\u200b最初から最後まで。', '選んだ順番と長さ、字幕がつながった様子を確かめてください。', '' ],
        [ '写真アプリに保存して、\u200b好きな場所へ。', '縦向き1080×1920の動画を、30fpsのMP4で保存します。iOSの共有シートからそのまま送ることもできます。', 'この体験では動画ファイルはつくられません。' ]
      ],
      alts: [ '海沿いの道を撮影する画面。長さは1秒から5秒まで選べる', '3つのクリップを並べて編集する画面', '動画にKAMAKURA 08:57の字幕を入れる画面', '元の音とBGMの大きさを別々に調整する画面', '完成した動画を確認する画面', '保存と共有のボタンがある最終確認の画面' ],
      ui: {
        length: '撮影の長さ',
        sec: '{n}秒',
        record: '撮影を始める',
        stop: '止める',
        recording: '撮影中',
        added: '{n}秒のクリップを追加しました。全部で{c}個です。',
        short: '短すぎます。最低1秒',
        full: 'この体験で使えるクリップは6個までです。',
        clips: 'クリップ',
        clip: 'クリップ{n}、{name}、{s}秒',
        back: '前へ',
        forward: '後ろへ',
        remove: '削除',
        undo: '取り消す',
        moved: '{n}番目に移動しました。',
        removed: 'クリップを削除しました。取り消すことができます。',
        last: 'クリップは1個以上必要です。',
        start: '開始',
        end: '終了',
        trim: '長さ調整',
        caption: '字幕',
        sample: '今日も、いい一日。',
        placeholder: '字幕を入力',
        color: '文字色',
        colors: [ '白', '黒', '黄', 'アプリコット', 'ピンク', 'ミント', 'スカイ', 'ラベンダー' ],
        pos: '位置',
        positions: [ '上', '中央', '下' ],
        size: 'サイズ',
        sizes: [ '小', '中', '大' ],
        music: 'BGM',
        none: 'BGMなし',
        original: '元の音（選んだクリップ）',
        volume: 'BGMの音量',
        levels: 'クリップごとの元の音と、全体にかかるBGMの大きさを表した図',
        play: '再生',
        pause: '一時停止',
        restart: '最初から',
        seek: '再生位置',
        result: 'クリップ{c}個、{t}秒',
        resetDone: '最初の状態に戻しました。',
        store: 'App StoreでMellowを入手'
      },
      media: [ '海沿いの道', '波', '砂浜', '海沿いの道、新しく撮った場面', '波、新しく撮った場面', '砂浜、新しく撮った場面' ]
    },
    film: {
      title: 'Made with Mellow.',
      text: '小さな瞬間が集まって、\nひとつの物語になります。',
      facts: '4 clips. 20 seconds. One memory.',
      parts: [ 'Kamakura', 'Enoden', 'Tokyo' ],
      note: 'この動画はMellowで編集して保存しました。ここでは音なしで再生されます。',
      alt: 'Mellowでつくった旅の動画', play: '動画を再生', pause: '一時停止', resume: '続きを見る', again: '最初から', seek: '再生位置', failed: '動画を読み込めませんでした。'
    },
    story: {
      title: '旅から始まった、\u200b小さなアイデア。',
      text: [ '旅をしていると、ずっと覚えていたい瞬間があります。', '電車の窓を流れていく景色、\nふと入った路地、\n歩いていて出会った海。', 'そんな瞬間を数秒ずつ撮っておいて、一日の終わりにひとつの動画につなげたらどうだろう、と考えました。', 'そうして、Mellowをつくり始めました。', 'アプリを開いて、数秒撮って、好きな順番につなげる。', 'なんでもない今日を、いつかまた見返せるように。' ],
      sign: 'Chris'
    },
    info: {
      title: '製品情報',
      groups: [
        [ '対応環境', [ [ '名前', 'Mellow: 日常Vlog' ], [ '価格', '無料' ], [ 'デバイス', 'iPhone、iOS 18.0以降' ], [ '言語', '日本語、英語、韓国語' ], [ 'バージョン', '1.0（2026年12月25日）' ] ] ],
        [ '撮影と編集', [ [ '撮影', '1秒から5秒、背面・前面カメラ' ], [ '編集', '長さ、構図、順番、取り消し' ], [ '字幕', '書体5種類、文字色8色、縁取り' ], [ '音', '元の音と内蔵BGM10曲' ] ] ],
        [ '保存', [ [ 'サイズ', '縦向き1080×1920' ], [ 'フレーム', '30fps' ], [ '形式', 'MP4、写真アプリに保存または共有' ], [ 'プロジェクト', '最新の1つを保存' ] ] ],
        [ 'プライバシーとサポート', [ [ 'アカウントと広告', 'なし' ], [ '利用状況の分析', 'なし' ], [ '動画', 'アプリがサーバーに送ることはありません' ] ] ]
      ],
      links: [ 'サポート', 'プライバシーポリシー', '利用規約' ]
    },
    faq: {
      title: 'よくある質問',
      items: [
        [ 'Mellowはどんなアプリですか？', '1秒から5秒の縦向き動画をつなぎ、字幕と音楽を添えて短いVlogをつくるiPhoneアプリです。' ],
        [ 'どのiPhoneで使えますか？', 'iOS 18.0以降が必要です。iPhone 12以降の、標準サイズと大きい画面のモデルに合わせて設計し、確認しています。' ],
        [ '撮った動画はサーバーに送られますか？', 'いいえ。撮影も編集も保存もiPhoneの中で行います。動画が外に出るのは、自分で共有したときだけです。iCloud写真などiPhone自体の機能は、iPhoneの設定に従います。' ],
        [ 'すでに撮ってある動画も使えますか？', '写真アプリにある、1秒以上の縦向きQuickTime動画（H.264、HEVC）を使えます。長い動画からは、最大5秒の範囲を選べます。' ],
        [ 'プロジェクトを複数残せますか？', 'バージョン1.0で保存できるプロジェクトは、最新の1つだけです。新しいプロジェクトを始めると、確認のあとで前のプロジェクトと置き換わります。完成した動画は先に写真アプリへ保存してください。' ],
        [ 'Mellowで削除すると、写真アプリの元の動画も消えますか？', 'いいえ。Mellowの中のコピーだけが削除され、写真アプリの動画はそのまま残ります。' ]
      ]
    },
    cta: { title: '今日の数秒から。', text: '無料で入手して、最初のクリップを撮ってみてください。', qr: 'iPhoneのカメラをかざすと、App Storeが開きます。' },
    credit: 'Apple、Appleロゴ、iPhoneは、米国およびその他の国や地域で登録されたApple Inc.の商標です。App StoreはApple Inc.のサービスマークです。'
  }
} as const;
