// Mellow's support page: word for word the page at lunalism.github.io/Mellow/support/ of 2026-12-24 (P4.10-A.6). Pure data.
// Studio imports it as the first draft; changes are made and published there (Studio → 앱).
import type { AppText } from '../types.ts';
import type { PolicyLocale } from '../../policies/types.ts';

export const mellowSupport: Record<PolicyLocale, AppText> = {
  ko: {
    title: 'Mellow 지원 및 문의',
    description: 'Mellow는 일상의 짧은 순간을 세로 브이로그로 만드는 iPhone 앱입니다. 1~5초 클립을 촬영하거나 사진 보관함에서 영상을 고른 뒤, 길이와 구도를 다듬고 자막과 배경음악을 더해 완성한 영상을 사진 앱에 저장하거나 공유할 수 있습니다.',
    summary: [
      '**현재 버전:** {{app.version}}',
      '**필요 조건:** iOS {{app.min_os}} 이상의 iPhone',
      '**지원 언어:** 영어, 한국어, 일본어 (iPhone의 언어 설정을 따릅니다)',
      '**영상:** 세로 9:16, 1080p, 30fps'],
    clauses: [
      { id: 'notice-one-project', title: 'Mellow는 저장된 프로젝트를 하나만 보관합니다.', body: [
        { list: [
          '저장된 프로젝트가 있을 때 **새 프로젝트 시작**을 누르면 확인을 요청합니다. **새 프로젝트 만들기**를 고르면 새 프로젝트가 마지막으로 저장한 프로젝트를 교체합니다.',
          '교체는 고른 영상으로 새 프로젝트가 만들어진 뒤에만 일어납니다. 영상 고르기를 취소하거나 새 프로젝트를 만들지 못하면 저장된 프로젝트는 그대로 남습니다.',
          '교체된 프로젝트는 편집 내용과 자막을 포함해 Mellow에서 되돌릴 수 없습니다. 아직 저장하지 않은 완성 영상이 있으면 Mellow가 한 번 더 확인합니다. 새 프로젝트를 시작하기 전에 완성 영상을 사진 앱에 저장해 두세요.',
          '프로젝트가 교체되어도 사진 보관함의 영상은 지워지지 않습니다.'] }] },
      { id: 'record', title: '촬영', body: [
        { steps: [
          'Mellow를 열면 카메라가 먼저 나타납니다.',
          '미리보기 아래에서 **1s**~**5s** 중 길이를 고릅니다.',
          '셔터를 누르면 고른 길이 즈음에서 자동으로 멈춥니다. 다시 누르면 더 일찍 멈출 수 있습니다.',
          '촬영한 클립은 사진 보관함에 저장됩니다.'] }] },
      { id: 'clips', title: '프로젝트에 클립 넣기', body: [
        { steps: [
          '**프로젝트**를 누른 뒤 **새 프로젝트 시작**을 누릅니다.',
          '사진 선택 화면에서 세로 영상을 고릅니다. 1초~약 5초 영상은 그대로 들어가고, 더 긴 영상은 **구간 선택**으로 최대 5초를 골라 넣습니다.',
          '이어서 만들려면 **프로젝트**에서 **기존 프로젝트 불러오기**를 누릅니다.'] }] },
      { id: 'edit', title: '클립 편집', body: [
        { list: [
          '**길이**로 클립의 앞뒤를 자르고, **구도**로 화면에 보일 부분을 조정합니다.',
          '**순서**로 클립을 옮기고, **삭제**로 프로젝트에서 클립을 뺍니다.',
          '**클립 추가**로 프로젝트 끝에 영상을 더 넣습니다.'] }] },
      { id: 'captions', title: '자막', body: [
        { list: [
          '**자막**을 열고 **자막 추가**를 눌러 클립에 글자를 넣습니다.',
          '**글꼴**, **글자 크기**, **글자색**, **불투명도**, **위치**를 바꿀 수 있습니다.',
          '**이전 클립 자막 복사**로 앞 클립의 자막을 그대로 가져옵니다.'] }] },
      { id: 'sound', title: '소리', body: [
        { list: [
          '**소리 편집**에서 클립마다 **원본 소리**의 크기를 정하거나 음소거합니다.',
          '**전체 영상 배경음악**을 포함된 10곡 중에서 고르거나 **음악 없음**을 고르고, 음량을 정합니다. 음악은 클립 사이에서 끊기지 않고 이어지며 시작과 끝에서 자동으로 페이드됩니다.',
          '포함된 음악은 Mellow로 만들어 내보낸 영상에 사용할 수 있습니다.'] }] },
      { id: 'save', title: '저장 또는 공유', body: [
        { steps: [
          '**최종 확인**에서 전체 영상을 재생해 봅니다.',
          '**영상 저장**을 누르면 사진 앱에 저장되고, **공유**를 누르면 iOS 공유 시트로 보낼 수 있습니다.',
          '저장하거나 공유해도 프로젝트는 바뀌지 않습니다.'] }] },
      { id: 'permissions', title: '권한 문제 해결', body: [
        { list: [
          '**카메라**: 클립을 촬영하려면 필요합니다.',
          '**마이크**: 선택 사항입니다. 허용하지 않으면 소리 없이 촬영됩니다.',
          '**사진**: Mellow는 사진 보관함에 영상을 추가하는 권한만 요청합니다. 영상 고르기는 시스템 사진 선택 화면을 쓰며, 고른 영상만 Mellow에 전달됩니다.'] },
        '권한을 거절했다면 **설정 → 앱 → Mellow**에서 카메라나 마이크를 켜거나 사진 추가를 허용해 주세요. 권한이 필요할 때 Mellow 안내에 **설정 열기** 버튼이 나타납니다.'] },
      { id: 'storage', title: '저장 공간과 내보내기', body: [
        { list: [
          '영상을 가져오거나 저장하려면 iPhone에 여유 공간이 필요합니다. 부족하면 Mellow가 알려 주며, 완성 영상은 얼마나 더 필요한지도 보여 줍니다. 공간을 확보한 뒤 다시 시도해 주세요.',
          '촬영한 클립을 사진 앱에 저장하지 못하면 Mellow가 보관했다가 다음에 앱을 실행할 때 다시 저장해 봅니다.',
          '완성 영상 저장에 실패하면 사진 권한을 확인하고 **영상 저장**을 다시 눌러 주세요. 저장하지 않은 완성 영상은 저장하거나 버릴 때까지 Mellow에 남아 있습니다.'] }] },
      { id: 'faq', title: '자주 묻는 질문', body: [
        { heading: '내 영상이 어딘가에 업로드되나요?' },
        '아니요. 촬영, 편집, 내보내기는 iPhone 안에서 이루어집니다. Mellow에는 계정이 없고, 영상·소리·프로젝트를 개발자나 다른 누구에게도 보내지 않습니다. Mellow가 영상을 iPhone 밖으로 보내는 것은 사용자가 직접 공유할 때뿐입니다. iCloud 사진이나 기기 백업 같은 iPhone 자체 기능은 iPhone 설정에 따라 동작합니다. 자세한 내용은 [개인정보처리방침](/apps/mellow/privacy)을 확인해 주세요.',
        { heading: 'Mellow에서 클립이나 프로젝트를 지우면 사진 앱의 영상도 지워지나요?' },
        '아니요. Mellow 안의 사본만 지워지고, 사진 보관함의 영상은 그대로 남습니다.',
        { heading: '가져올 수 없는 영상이 있어요.' },
        'Mellow 1.0은 1초 이상인 세로 영상(QuickTime, H.264 또는 HEVC)을 가져옵니다. 가로·정사각형 영상과 일부 다른 형식은 지원하지 않습니다.',
        { heading: '프로젝트는 몇 개까지 보관되나요?' },
        'Mellow 1.0은 가장 최근 프로젝트 하나를 보관합니다. 새 프로젝트를 시작하면 확인 후 기존 프로젝트가 교체됩니다. 이 페이지 위쪽의 **Mellow는 저장된 프로젝트를 하나만 보관합니다**를 확인해 주세요.',
        { heading: '가로 영상도 찍을 수 있나요?' },
        '1.0에서는 지원하지 않습니다. Mellow는 세로 9:16 영상을 촬영하고 내보냅니다.',
        { heading: '어떤 iPhone에서 쓸 수 있나요?' },
        'iOS 18.0 이상이 필요합니다. iPhone 12 이후의 표준 및 큰 화면 모델을 기준으로 만들고 시험했습니다.'] },
      { id: 'contact', title: '문의', body: [
        '질문, 문제, 의견은 {{app.email}}로 보내 주세요. iPhone 모델, iOS 버전, Mellow 버전을 함께 적어 주시고, 요청하지 않는 한 개인 영상은 보내지 마세요. 문의 이메일을 어떻게 다루는지는 [개인정보처리방침](/apps/mellow/privacy)에 있습니다.'] },
      { id: 'privacy', title: '개인정보', body: [
        '[Mellow 개인정보처리방침](/apps/mellow/privacy)을 확인해 주세요.'] }],
  },
  en: {
    title: 'Mellow Support',
    description: 'Mellow is an iPhone app for turning short everyday moments into a vertical vlog. Record clips of 1 to 5 seconds, or choose videos from your Photos library, then trim and frame them, add captions and background music, and save the finished video to Photos or share it.',
    summary: [
      '**Current version:** {{app.version}}',
      '**Requires:** iPhone with iOS {{app.min_os}} or later',
      '**Languages:** English, Korean, Japanese (Mellow follows your iPhone\'s language settings)',
      '**Video:** vertical 9:16, 1080p, 30 fps'],
    clauses: [
      { id: 'notice-one-project', title: 'Mellow keeps only one saved project.', body: [
        { list: [
          'When you already have a saved project, tapping **Start New Project** asks you to confirm. If you choose **Create New Project**, the new project replaces your last saved project.',
          'The replacement happens only after the new project has been created from the videos you chose. If you cancel choosing videos, or the new project can\'t be created, your saved project stays as it is.',
          'A replaced project, including its edits and captions, can\'t be restored in Mellow. If a finished video of it hasn\'t been saved yet, Mellow asks once more first. Save the finished video to Photos before you start a new project.',
          'Replacing a project never deletes the videos in your Photos library.'] }] },
      { id: 'record', title: 'Record', body: [
        { steps: [
          'Open Mellow. The camera opens first.',
          'Choose a length from **1s** to **5s** below the preview.',
          'Tap the shutter. Recording stops by itself at about the chosen length, or tap again to stop early.',
          'Each clip is saved to your Photos library.'] }] },
      { id: 'clips', title: 'Choose clips for a project', body: [
        { steps: [
          'Tap **Projects**, then **Start New Project**.',
          'Pick vertical videos in the Photos picker. Videos of 1 to about 5 seconds are added as they are. For a longer video, use **Select Range** to choose a part of up to 5 seconds.',
          'To continue later, open **Projects** and tap **Load Existing Project**.'] }] },
      { id: 'edit', title: 'Edit clips', body: [
        { list: [
          '**Length** trims the start and end of a clip, and **Framing** adjusts what part of the picture is shown.',
          '**Order** moves clips, and **Delete** removes a clip from the project.',
          '**Add Clips** adds more videos to the end of the project.'] }] },
      { id: 'captions', title: 'Captions', body: [
        { list: [
          'Open **Captions** and tap **Add Caption** to put text on a clip.',
          'Change the **Font**, **Font Size**, **Text Color**, **Opacity** and **Position**.',
          '**Copy Previous Clip Captions** reuses the captions of the clip before.'] }] },
      { id: 'sound', title: 'Sound', body: [
        { list: [
          'In **Sound Editing**, set the **Original Sound** of each clip, or mute it.',
          'Choose **Background Music for the Entire Video** from the 10 included tracks, or **No Music**, and set its volume. The music plays across clips and fades in and out automatically.',
          'You can use the included music in the videos you create and export with Mellow.'] }] },
      { id: 'save', title: 'Save or share', body: [
        { steps: [
          'On **Final Review**, play the whole video.',
          'Tap **Save Video** to add it to Photos, or **Share** to send it with the iOS share sheet.',
          'Saving or sharing does not change your project.'] }] },
      { id: 'permissions', title: 'Permissions', body: [
        { list: [
          '**Camera** is needed to record clips.',
          '**Microphone** is optional. Without it, clips are recorded without sound.',
          '**Photos**: Mellow asks only to add videos to your library. Choosing videos uses the system Photos picker, which gives Mellow only the videos you select.'] },
        'If you declined a permission, open **Settings → Apps → Mellow** and turn on Camera or Microphone, or allow Photos to add items. When Mellow needs a permission, its message includes **Open Settings**.'] },
      { id: 'storage', title: 'Storage and export', body: [
        { list: [
          'Importing and saving videos need free space on your iPhone. If there isn\'t enough, Mellow tells you, and for a finished video shows how much more space is needed. Free up space and try again.',
          'If a recorded clip can\'t be saved to Photos, Mellow keeps it and tries again the next time the app starts.',
          'If saving a finished video fails, check the Photos permission and tap **Save Video** again. A finished video that hasn\'t been saved stays in Mellow until you save it or discard it.'] }] },
      { id: 'faq', title: 'Frequently asked questions', body: [
        { heading: 'Are my videos uploaded anywhere?' },
        'No. Recording, editing and exporting happen on your iPhone. Mellow has no account and does not send your videos, audio or projects to the developer or to anyone else. Mellow sends a video off your iPhone only when you choose to share it. Your iPhone\'s own features, such as iCloud Photos or device backups, work under your iPhone settings; see the [Privacy Policy](/apps/mellow/privacy).',
        { heading: 'If I delete a clip or project in Mellow, are my Photos deleted?' },
        'No. Deleting in Mellow removes only Mellow\'s own copies. The videos in your Photos library stay as they are.',
        { heading: 'Why can\'t I import some videos?' },
        'Mellow 1.0 imports vertical videos (QuickTime, H.264 or HEVC) that are at least 1 second long. Horizontal or square videos and some other formats are not supported.',
        { heading: 'How many projects can I keep?' },
        'Mellow 1.0 keeps one saved project: your most recent one. Starting a new project replaces it after you confirm. See **Mellow keeps only one saved project** at the top of this page.',
        { heading: 'Can I record horizontal videos?' },
        'Not in version 1.0. Mellow records and exports vertical 9:16 videos.',
        { heading: 'Which iPhones are supported?' },
        'Mellow requires iOS 18.0 or later. It is designed and tested for iPhone 12 and later models with standard and larger screens.'] },
      { id: 'contact', title: 'Contact', body: [
        'For questions, problems or feedback, email {{app.email}}. Please include your iPhone model, iOS version and Mellow version, and do not send private videos unless we ask for them. How support emails are handled is described in the [Privacy Policy](/apps/mellow/privacy).'] },
      { id: 'privacy', title: 'Privacy', body: [
        'Read the [Mellow Privacy Policy](/apps/mellow/privacy).'] }],
  },
  ja: {
    title: 'Mellow サポート',
    description: 'Mellow は、日常の短いひとときを縦型の Vlog にまとめる iPhone アプリです。1〜5 秒のクリップを撮影するか写真ライブラリから動画を選び、長さや構図を整え、字幕や BGM を加えて、完成した動画を写真アプリに保存したり共有したりできます。',
    summary: [
      '**現在のバージョン：**{{app.version}}',
      '**動作環境：**iOS {{app.min_os}} 以降の iPhone',
      '**対応言語：**英語・韓国語・日本語（iPhone の言語設定に従います）',
      '**動画：**縦向き 9:16・1080p・30fps'],
    clauses: [
      { id: 'notice-one-project', title: 'Mellow が保存できるプロジェクトは 1 つだけです。', body: [
        { list: [
          '保存したプロジェクトがあるときに**新規プロジェクト**をタップすると、確認が表示されます。**新規プロジェクトを作成**を選ぶと、新しいプロジェクトが最後に保存したプロジェクトと置き換わります。',
          '置き換えは、選んだ動画で新しいプロジェクトが作成されたあとにだけ行われます。動画の選択をキャンセルした場合や、新しいプロジェクトを作成できなかった場合は、保存したプロジェクトはそのまま残ります。',
          '置き換えられたプロジェクトは、編集内容や字幕も含めて Mellow で元に戻すことはできません。まだ保存していない完成動画がある場合は、Mellow がもう一度確認します。新しいプロジェクトを始める前に、完成した動画を写真アプリに保存してください。',
          'プロジェクトが置き換えられても、写真ライブラリの動画は削除されません。'] }] },
      { id: 'record', title: '撮影', body: [
        { steps: [
          'Mellow を開くと、最初にカメラが表示されます。',
          'プレビューの下で **1s**〜**5s** から長さを選びます。',
          'シャッターをタップすると、選んだ長さのあたりで自動的に止まります。もう一度タップすると早めに止められます。',
          '撮影したクリップは写真ライブラリに保存されます。'] }] },
      { id: 'clips', title: 'プロジェクトにクリップを入れる', body: [
        { steps: [
          '**プロジェクト**をタップし、**新規プロジェクト**をタップします。',
          '写真ピッカーで縦向きの動画を選びます。1〜約 5 秒の動画はそのまま追加され、それより長い動画は**範囲を選択**で最大 5 秒を選んで追加します。',
          '続きから作るときは、**プロジェクト**で**保存したプロジェクトを開く**をタップします。'] }] },
      { id: 'edit', title: 'クリップの編集', body: [
        { list: [
          '**長さ**でクリップの前後をカットし、**構図**で表示する範囲を調整します。',
          '**順番**でクリップを並べ替え、**削除**でプロジェクトからクリップを外します。',
          '**クリップを追加**でプロジェクトの最後に動画を追加します。'] }] },
      { id: 'captions', title: '字幕', body: [
        { list: [
          '**字幕**を開き、**字幕を追加**でクリップに文字を入れます。',
          '**書体**・**文字サイズ**・**文字色**・**不透明度**・**位置**を変更できます。',
          '**前のクリップの字幕をコピー**で、ひとつ前のクリップの字幕を使えます。'] }] },
      { id: 'sound', title: 'サウンド', body: [
        { list: [
          '**サウンド編集**で、クリップごとに**元の音**の音量を調整したり、ミュートしたりできます。',
          '**動画全体のBGM**を収録の 10 曲から選ぶか **BGMなし** を選び、音量を設定します。BGM はクリップをまたいで途切れずに流れ、始まりと終わりで自動的にフェードします。',
          '収録の BGM は、Mellow で作成して書き出した動画に使用できます。'] }] },
      { id: 'save', title: '保存・共有', body: [
        { steps: [
          '**最終チェック**で動画全体を再生します。',
          '**動画を保存**で写真アプリに保存、**共有**で iOS の共有シートから送れます。',
          '保存や共有をしてもプロジェクトは変わりません。'] }] },
      { id: 'permissions', title: 'アクセス許可のトラブル', body: [
        { list: [
          '**カメラ**：クリップの撮影に必要です。',
          '**マイク**：任意です。許可しない場合は音声なしで撮影されます。',
          '**写真**：Mellow が求めるのは写真ライブラリへの動画の追加の許可のみです。動画の選択にはシステムの写真ピッカーを使い、選んだ動画だけが Mellow に渡されます。'] },
        '許可しなかった場合は、**設定 → アプリ → Mellow** でカメラやマイクをオンにするか、写真の追加を許可してください。許可が必要なときは、Mellow の案内に**設定を開く**ボタンが表示されます。'] },
      { id: 'storage', title: '空き容量と書き出し', body: [
        { list: [
          '動画の読み込みや保存には iPhone の空き容量が必要です。足りない場合は Mellow がお知らせし、完成した動画ではあとどれくらい必要かも表示します。空き容量を確保してからもう一度お試しください。',
          '撮影したクリップを写真アプリに保存できなかった場合、Mellow が保管し、次回アプリを起動したときにもう一度保存を試みます。',
          '完成した動画の保存に失敗した場合は、写真の許可を確認し、**動画を保存**をもう一度タップしてください。保存していない完成動画は、保存するか破棄するまで Mellow に残ります。'] }] },
      { id: 'faq', title: 'よくある質問', body: [
        { heading: '動画はどこかにアップロードされますか？' },
        'いいえ。撮影・編集・書き出しは iPhone の中で行われます。Mellow にはアカウントがなく、動画・音声・プロジェクトを開発者やほかの誰かに送信することはありません。Mellow が動画を iPhone の外に送るのは、ご自身で共有したときだけです。iCloud 写真やデバイスのバックアップなど iPhone 自体の機能は、iPhone の設定に従って動作します。詳しくは[プライバシーポリシー](/apps/mellow/privacy)をご確認ください。',
        { heading: 'Mellow でクリップやプロジェクトを削除すると、写真アプリの動画も消えますか？' },
        'いいえ。削除されるのは Mellow 内のコピーだけで、写真ライブラリの動画はそのまま残ります。',
        { heading: '読み込めない動画があります。' },
        'Mellow 1.0 が読み込めるのは、1 秒以上の縦向きの動画（QuickTime、H.264 または HEVC）です。横向き・正方形の動画や一部の形式には対応していません。',
        { heading: 'プロジェクトはいくつ保存できますか？' },
        'Mellow 1.0 は最新のプロジェクトを 1 つ保存します。新規プロジェクトを始めると、確認のあとで置き換えられます。このページ上部の**Mellow が保存できるプロジェクトは 1 つだけです**をご確認ください。',
        { heading: '横向きの動画は撮れますか？' },
        '1.0 では対応していません。Mellow は縦向き 9:16 の動画を撮影・書き出します。',
        { heading: 'どの iPhone で使えますか？' },
        'iOS 18.0 以降が必要です。iPhone 12 以降の標準サイズおよび大きな画面のモデルを基準に設計・テストしています。'] },
      { id: 'contact', title: 'お問い合わせ', body: [
        'ご質問、不具合、ご意見は {{app.email}} までお送りください。iPhone の機種、iOS のバージョン、Mellow のバージョンをお書き添えください。こちらからお願いしない限り、個人的な動画は送らないでください。お問い合わせメールの取り扱いは[プライバシーポリシー](/apps/mellow/privacy)に記載しています。'] },
      { id: 'privacy', title: 'プライバシー', body: [
        '[Mellow プライバシーポリシー](/apps/mellow/privacy)をご確認ください。'] }],
  },
};
