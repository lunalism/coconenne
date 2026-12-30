// Mellow's privacy policy. Apart from the site's own policy (lib/policies/privacy.ts); the two are never mixed. Pure data.
import type { AppText } from '../types.ts';
import type { PolicyLocale } from '../../policies/types.ts';

/** In force since 2026-12-24 at lunalism.github.io/Mellow/privacy/, word for word. Never edit. */
export const mellowPrivacyOriginal: Record<PolicyLocale, AppText> = {
  ko: {
    title: '개인정보처리방침',
    description: 'Mellow는 iPhone 안에서 작업하도록 만들어졌습니다. 이 방침은 Mellow가 무엇에 접근하고, 그 정보를 어디에 보관하며, 사용자가 이를 어떻게 관리할 수 있는지 설명합니다.',
    summary: [
      'Mellow 앱 자체는 개인정보를 수집하거나 전송하지 않습니다. 앱은 영상, 소리, 프로젝트, 설정, 사용 정보를 개발자나 제3자에게 보내지 않습니다.',
      '사용자가 직접 지원 이메일을 보내면, 보낸 사람의 이메일 주소와 메시지에 적은 내용을 받게 됩니다. **문의 이메일**을 확인해 주세요.',
      'Mellow에는 계정, 광고, 분석, 추적 기능이 없으며 외부 SDK를 포함하지 않습니다.',
      'Mellow가 미디어를 iPhone 밖으로 보내는 것은 사용자가 직접 공유할 때뿐입니다. iCloud 사진이나 기기 백업처럼 Mellow 밖의 iPhone 기능은 iPhone 설정을 따릅니다.'],
    clauses: [
      { id: 'camera', title: '카메라와 마이크', body: [
        '카메라는 미리보기를 보여 주고, 셔터를 눌렀을 때 클립을 촬영하는 데 씁니다. 마이크는 선택 사항이며 클립의 소리를 녹음하는 데만 씁니다. 허용하지 않으면 소리 없이 촬영됩니다. 촬영한 클립은 사진 보관함에 저장됩니다.'] },
      { id: 'photos', title: '사진 보관함', body: [
        { list: [
          '**영상 고르기:** Mellow는 시스템 사진 선택 화면을 씁니다. 사용자가 고른 영상만 Mellow에 전달되며, Mellow는 보관함을 읽는 권한을 요청하지 않습니다.',
          '**저장:** Mellow는 항목 추가 권한만 요청합니다. 촬영한 클립과 저장을 선택한 완성 영상을 보관함에 추가하며, 보관함에 있던 항목을 바꾸거나 지우지 않습니다. iCloud 사진이 켜져 있으면 Mellow가 추가한 항목을 포함해 보관함의 항목은 iCloud 설정에 따라 Apple이 동기화합니다.'] }] },
      { id: 'stored', title: 'iPhone에 저장되는 정보', body: [
        { list: [
          '**프로젝트:** 프로젝트의 클립과 편집 내용(순서, 길이, 구도, 자막, 음악 선택, 음량 설정). Mellow 전용 앱 저장 공간에 보관됩니다.',
          '**고른 영상의 사본:** 프로젝트에 넣은 영상의 작업용 사본과 썸네일.',
          '**임시 파일:** 촬영, 가져오기, 내보내기 중에 쓰는 파일. 필요가 없어지면, 그리고 앱을 다음에 실행할 때 Mellow가 정리합니다.',
          '**저장을 기다리는 클립:** 촬영한 클립을 사진 앱에 저장하지 못하면 Mellow가 보관했다가 다음에 앱을 실행할 때 다시 저장해 봅니다.',
          '**완성 영상:** 사진 앱에 저장될 때까지(저장 후에는 Mellow를 다음에 실행할 때 삭제) 또는 사용자가 버릴 때까지 Mellow 저장 공간에 남습니다.',
          '**설정:** 고른 촬영 길이, 안내 화면을 마쳤는지 같은 몇 가지 설정.'] },
        '촬영하거나 고른 영상 파일에는 촬영 날짜나 위치 같은 메타데이터가 들어 있을 수 있습니다. Mellow는 영상과 소리를 프로젝트를 만드는 데 쓰고, 완성 영상에는 원본의 위치 같은 설명 메타데이터를 복사하지 않으며, 파일이나 메타데이터를 iPhone 밖으로 보내지 않습니다.'] },
      { id: 'backups', title: '기기 백업', body: [
        'Mellow의 정보는 iPhone의 앱 저장 공간에 보관되지만, iCloud 백업이나 컴퓨터 백업을 사용하면 iOS가 그 일부를 iPhone 백업에 포함할 수 있습니다. Mellow는 영상 사본, 저장을 기다리는 클립, 완성 영상을 백업에서 제외하도록 iOS에 요청합니다. 클립 순서, 편집 설정, 자막 내용 같은 프로젝트 정보와 Mellow 설정은 일반 앱 저장 공간에 보관되며, iOS가 백업에 포함할 수 있습니다. 백업은 사용자의 설정에 따라 iOS, iCloud 또는 컴퓨터가 만들고 보관하며, Mellow가 백업을 보내거나 받지는 않습니다.'] },
      { id: 'sent', title: 'iPhone 밖으로 전송되는 정보', body: [
        'Mellow에는 네트워크 기능이 없으며 개발자나 제3자에게 정보를 보내지 않습니다. 앱 안의 지원 및 문의, 개인정보처리방침 링크는 이 웹페이지를 브라우저로 엽니다.'] },
      { id: 'website', title: '이 웹사이트', body: [
        '이 웹사이트는 GitHub Pages에서 호스팅됩니다. 방문하면 GitHub가 보안을 위해 방문자의 IP 주소를 기록하고 보관하며, 자세한 내용은 [GitHub 개인정보처리방침(GitHub Privacy Statement)](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)에 나와 있습니다. 이 웹사이트에는 분석, 광고, 추적 기능이 없고 다른 사이트의 리소스를 불러오지 않습니다. 언어를 고르면 브라우저가 그 선택을 기기에 기억하며(로컬 저장소), 개발자에게 보내지 않습니다.'] },
      { id: 'emails', title: '문의 이메일', body: [
        '[chris@lunalism.com](mailto:chris@lunalism.com)로 이메일을 보내면, 보낸 사람의 이메일 주소와 iPhone 모델, 문제 설명, 첨부 파일 등 메시지에 적은 내용을 받게 됩니다. 이 정보는 답장하고, 알려 주신 문제를 조사하고 해결하는 데만 씁니다. Mellow는 스스로 아무것도 보내지 않으며, 이메일은 사용자가 직접 보낼 때만 전달됩니다. 문의 이메일의 삭제를 원하시면 같은 주소에서 [chris@lunalism.com](mailto:chris@lunalism.com)로 어떤 메시지인지 알려 주세요. 메일함에서 삭제하겠습니다. 이메일 전송은 사용자와 개발자의 이메일 서비스가 각자의 정책에 따라 처리합니다.'] },
      { id: 'sharing', title: '공유', body: [
        '공유를 누르면 iOS 공유 시트가 사용자가 고른 앱, 서비스, 사람에게 영상을 보냅니다. 받는 쪽이 영상을 어떻게 쓰고 보관하고 공유하는지는 Mellow가 관리하지 않으며, 그쪽의 개인정보처리방침이 적용됩니다.'] },
      { id: 'apple', title: 'Apple이 제공하는 서비스', body: [
        '사용자가 iPhone 설정에서 앱 개발자와 분석 정보 공유를 허용한 경우, Apple이 충돌 보고서와 사용 통계를 앱 개발자에게 제공할 수 있습니다. 이는 Apple의 개인정보처리방침에 따라 Apple이 처리하며, Mellow 자체에는 충돌 보고나 분석 기능이 없습니다.'] },
      { id: 'retention', title: '보관과 삭제', body: [
        { list: [
          'Mellow에서 프로젝트나 클립을 지우면 Mellow 안의 사본이 지워집니다. 사진 보관함의 항목에는 영향이 없습니다.',
          'iPhone에서 Mellow 앱을 삭제하면 프로젝트, 영상 사본, 저장하지 않은 완성 영상, 설정 등 Mellow 앱 저장 공간의 정보가 삭제됩니다. 그 전에 만든 iPhone 백업에는 **기기 백업**에서 설명한 정보가 백업을 삭제하거나 교체할 때까지 남아 있을 수 있습니다.',
          '사진 앱에 저장했거나 공유한 영상은 저장하거나 보낸 곳에 그대로 남습니다.'] }] },
      { id: 'choices', title: '사용자의 선택', body: [
        '카메라, 마이크, 사진 접근은 언제든 **설정 → 앱 → Mellow**에서 허용하거나 철회할 수 있습니다. 마이크 없이도 Mellow를 쓸 수 있으며, 촬영에는 카메라가 필요합니다.'] },
      { id: 'children', title: '아동', body: [
        'Mellow는 아동을 포함해 누구의 정보도 의도적으로 수집하지 않습니다.'] },
      { id: 'changes', title: '방침의 변경', body: [
        '이 방침이 바뀌면 이 페이지와 시행일을 업데이트합니다.'] },
      { id: 'contact', title: '문의', body: [
        '개인정보 관련 문의나 삭제 요청은 [chris@lunalism.com](mailto:chris@lunalism.com)로 보내 주세요.'] }],
  },
  en: {
    title: 'Privacy Policy',
    description: 'Mellow is designed to do its work on your iPhone. This policy explains what Mellow accesses, where that information is kept, and how you can control it.',
    summary: [
      'The Mellow app itself does not collect or transmit personal data: it does not send your videos, audio, projects, settings or usage information to the developer or to third parties.',
      'If you choose to email support, we receive your email address and whatever you include in your message. See **Support emails**.',
      'Mellow has no account, advertising, analytics or tracking, and contains no third-party SDKs.',
      'Mellow sends your media off your iPhone only when you choose to share it. iPhone features outside Mellow, such as iCloud Photos and device backups, follow your iPhone settings.'],
    clauses: [
      { id: 'camera', title: 'Camera and microphone', body: [
        'The camera is used to show the preview and to record clips when you tap the shutter. The microphone is optional and is used only to record sound with your clips; without it, clips are recorded without sound. Recorded clips are saved to your Photos library.'] },
      { id: 'photos', title: 'Photos library', body: [
        { list: [
          '**Choosing videos:** Mellow uses the system Photos picker. Only the videos you select are made available to Mellow; Mellow does not ask for permission to read your library.',
          '**Saving:** Mellow asks only for permission to add items. It adds the clips you record and the finished videos you save. Mellow does not change or delete existing items in your library. If iCloud Photos is turned on, items in your library, including those Mellow adds, are synced by Apple under your iCloud settings.'] }] },
      { id: 'stored', title: 'Information stored on your iPhone', body: [
        { list: [
          '**Project:** the clips in your project and your edits — order, length, framing, captions, music choice and volume settings — kept in Mellow\'s private app storage.',
          '**Copies of selected videos:** Mellow keeps its own working copies of the videos you add to a project, plus thumbnails.',
          '**Temporary files:** files used while recording, importing and exporting. Mellow removes them when they are no longer needed, including when the app next starts.',
          '**Clips waiting to be saved:** if a recorded clip can\'t be saved to Photos, Mellow keeps it and tries again the next time the app starts.',
          '**Finished videos:** a finished video is kept in Mellow\'s storage until it has been saved to Photos (it is then removed when Mellow next starts) or until you discard it.',
          '**Settings:** a few preferences, such as the recording length you chose and whether you completed the introduction screens.'] },
        'Video files you record or select can contain metadata, such as the recording date or location. Mellow uses the video and audio to make your project, writes finished videos without copying descriptive metadata such as location from your source videos, and does not send files or their metadata off your iPhone.'] },
      { id: 'backups', title: 'Device backups', body: [
        'Mellow\'s information stays in its app storage on your iPhone, but iOS may include part of it in an iPhone backup if you use iCloud Backup or back up to a computer. Mellow asks iOS to exclude its video copies, recordings waiting to be saved and finished videos from backups. Project information, such as clip order, edit settings and caption text, and Mellow\'s settings are kept in standard app storage, which iOS may include in a backup. Backups are made and stored by iOS, iCloud or your computer under your settings; Mellow does not send or receive them.'] },
      { id: 'sent', title: 'Information sent off your iPhone', body: [
        'Mellow has no networking features and does not transmit information to the developer or to third parties. The Support and Privacy Policy links in the app open these web pages in your browser.'] },
      { id: 'website', title: 'This website', body: [
        'This website is hosted on GitHub Pages. When you visit it, GitHub logs and stores your IP address for security purposes, as described in the [GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). The website has no analytics, advertising or tracking and loads nothing from other sites. When you choose a language, your browser remembers it on your device (local storage); it is not sent to us.'] },
      { id: 'emails', title: 'Support emails', body: [
        'If you email us at [chris@lunalism.com](mailto:chris@lunalism.com), we receive your email address and whatever you include in your message, such as your iPhone model, a description of the problem or attachments. We use this only to reply to you and to investigate and fix the problem you report. Mellow does not send anything to us on its own; an email reaches us only when you send it. To have your support emails deleted, email [chris@lunalism.com](mailto:chris@lunalism.com) from the same address and tell us which messages; we will delete them from our mailbox. Your own email provider and ours handle the delivery of emails under their own policies.'] },
      { id: 'sharing', title: 'Sharing', body: [
        'When you tap Share, the iOS share sheet sends the video to the app, service or person you choose. Mellow does not control how the recipient or service uses, stores or shares the video; their privacy policies apply.'] },
      { id: 'apple', title: 'Services provided by Apple', body: [
        'Apple may provide app developers with crash reports and usage statistics if you have chosen to share analytics with app developers in your iPhone settings. This is handled by Apple under Apple\'s privacy policy; Mellow itself does not include any crash reporting or analytics.'] },
      { id: 'retention', title: 'Retention and deletion', body: [
        { list: [
          'Deleting a project or clip in Mellow removes Mellow\'s copies. Items in your Photos library are not affected.',
          'Deleting the Mellow app from your iPhone removes the information stored in Mellow\'s app storage, including projects, video copies, unsaved finished videos and settings. An iPhone backup made earlier may still contain the parts described under **Device backups** until that backup is deleted or replaced.',
          'Videos you saved to Photos or shared remain where you saved or sent them.'] }] },
      { id: 'choices', title: 'Your choices', body: [
        'You can allow or revoke Camera, Microphone and Photos access at any time in **Settings → Apps → Mellow**. Mellow keeps working without the microphone, and recording requires the camera.'] },
      { id: 'children', title: 'Children', body: [
        'Mellow does not knowingly collect information from anyone, including children.'] },
      { id: 'changes', title: 'Changes to this policy', body: [
        'If this policy changes, we will update this page and its effective date.'] },
      { id: 'contact', title: 'Contact', body: [
        'For privacy questions or deletion requests, email [chris@lunalism.com](mailto:chris@lunalism.com).'] }],
  },
  ja: {
    title: 'プライバシーポリシー',
    description: 'Mellow は iPhone の中で処理を行うように作られています。このポリシーでは、Mellow がアクセスするもの、その情報の保管場所、そしてお客様による管理方法を説明します。',
    summary: [
      'Mellow アプリ自体は個人データを収集・送信しません。アプリは動画・音声・プロジェクト・設定・利用情報を開発者や第三者に送信しません。',
      'ご自身でサポートにメールを送った場合は、送信者のメールアドレスとメッセージに書かれた内容を受け取ります。**お問い合わせメール**をご覧ください。',
      'Mellow にはアカウント・広告・分析・トラッキングの機能がなく、第三者の SDK も含みません。',
      'Mellow がメディアを iPhone の外に送るのは、ご自身で共有したときだけです。iCloud 写真やデバイスのバックアップなど、Mellow 以外の iPhone の機能は iPhone の設定に従います。'],
    clauses: [
      { id: 'camera', title: 'カメラとマイク', body: [
        'カメラは、プレビューの表示と、シャッターをタップしたときのクリップ撮影に使用します。マイクは任意で、クリップの音声の録音にのみ使用します。許可しない場合は音声なしで撮影されます。撮影したクリップは写真ライブラリに保存されます。'] },
      { id: 'photos', title: '写真ライブラリ', body: [
        { list: [
          '**動画の選択：**Mellow はシステムの写真ピッカーを使用します。Mellow に渡されるのは選んだ動画だけで、Mellow がライブラリの読み取りの許可を求めることはありません。',
          '**保存：**Mellow が求めるのは項目の追加の許可のみです。撮影したクリップと、保存を選んだ完成動画をライブラリに追加し、既存の項目を変更・削除することはありません。iCloud 写真がオンの場合、Mellow が追加した項目を含むライブラリの項目は、iCloud の設定に従って Apple が同期します。'] }] },
      { id: 'stored', title: 'iPhone に保存される情報', body: [
        { list: [
          '**プロジェクト：**プロジェクト内のクリップと編集内容（順番・長さ・構図・字幕・BGM の選択・音量の設定）。Mellow 専用のアプリ領域に保存されます。',
          '**選んだ動画のコピー：**プロジェクトに追加した動画の作業用コピーとサムネイル。',
          '**一時ファイル：**撮影・読み込み・書き出し中に使うファイル。不要になったとき、また次回の起動時に Mellow が削除します。',
          '**保存待ちのクリップ：**撮影したクリップを写真アプリに保存できなかった場合、Mellow が保管し、次回の起動時にもう一度保存を試みます。',
          '**完成した動画：**写真アプリに保存されるまで（保存後は次回 Mellow 起動時に削除）、または破棄するまで Mellow の領域に残ります。',
          '**設定：**選んだ撮影時間や、案内画面を完了したかどうかなどのいくつかの設定。'] },
        '撮影または選択した動画ファイルには、撮影日時や位置情報などのメタデータが含まれる場合があります。Mellow は動画と音声をプロジェクトの作成に使用し、完成した動画には元の動画の位置情報などの説明的なメタデータをコピーせず、ファイルやメタデータを iPhone の外に送信しません。'] },
      { id: 'backups', title: 'デバイスのバックアップ', body: [
        'Mellow の情報は iPhone のアプリ領域に保存されますが、iCloud バックアップやコンピュータへのバックアップを使用している場合、iOS がその一部を iPhone のバックアップに含めることがあります。Mellow は、動画のコピー、保存待ちのクリップ、完成した動画をバックアップから除外するよう iOS に指定しています。クリップの順番・編集の設定・字幕の文字などのプロジェクト情報と Mellow の設定は通常のアプリ領域に保存され、iOS がバックアップに含めることがあります。バックアップはお客様の設定に従って iOS・iCloud・コンピュータが作成・保管するもので、Mellow がバックアップを送受信することはありません。'] },
      { id: 'sent', title: 'iPhone の外に送信される情報', body: [
        'Mellow には通信機能がなく、開発者や第三者に情報を送信しません。アプリ内のサポートとプライバシーポリシーのリンクは、このウェブページをブラウザで開きます。'] },
      { id: 'website', title: 'このウェブサイト', body: [
        'このウェブサイトは GitHub Pages でホストされています。閲覧すると、GitHub がセキュリティのために閲覧者の IP アドレスを記録・保存します。詳しくは[GitHub プライバシーステートメント（GitHub Privacy Statement）](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)をご覧ください。このウェブサイトには分析・広告・トラッキングの機能がなく、ほかのサイトから何も読み込みません。言語を選ぶと、ブラウザがその選択をお使いの端末に記憶します（ローカルストレージ）。開発者に送信されることはありません。'] },
      { id: 'emails', title: 'お問い合わせメール', body: [
        '[chris@lunalism.com](mailto:chris@lunalism.com) にメールを送ると、送信者のメールアドレスと、iPhone の機種・問題の説明・添付ファイルなど、メッセージに書かれた内容を受け取ります。これらは、返信と、お知らせいただいた問題の調査・修正のためにのみ使用します。Mellow が自動的に何かを送信することはなく、メールが届くのはご自身で送信したときだけです。お問い合わせメールの削除をご希望の場合は、同じアドレスから [chris@lunalism.com](mailto:chris@lunalism.com) 宛てに対象のメッセージをお知らせください。メールボックスから削除します。メールの配信は、お客様と開発者それぞれのメールサービスが各社のポリシーに従って処理します。'] },
      { id: 'sharing', title: '共有', body: [
        '共有をタップすると、iOS の共有シートがお客様の選んだアプリ・サービス・相手に動画を送ります。受け取った側が動画をどのように使用・保管・共有するかを Mellow が管理することはできず、その側のプライバシーポリシーが適用されます。'] },
      { id: 'apple', title: 'Apple が提供するサービス', body: [
        'お客様が iPhone の設定で App デベロッパとの解析データの共有を許可している場合、Apple がクラッシュレポートや利用統計を開発者に提供することがあります。これは Apple のプライバシーポリシーに基づき Apple が処理するもので、Mellow 自体にはクラッシュレポートや分析の機能はありません。'] },
      { id: 'retention', title: '保管と削除', body: [
        { list: [
          'Mellow でプロジェクトやクリップを削除すると、Mellow 内のコピーが削除されます。写真ライブラリの項目には影響しません。',
          'iPhone から Mellow アプリを削除すると、プロジェクト・動画のコピー・保存していない完成動画・設定など、Mellow のアプリ領域の情報が削除されます。それ以前に作成した iPhone のバックアップには、**デバイスのバックアップ**で説明した情報が、そのバックアップを削除または置き換えるまで残る場合があります。',
          '写真アプリに保存した動画や共有した動画は、保存先・送信先にそのまま残ります。'] }] },
      { id: 'choices', title: 'お客様の選択', body: [
        'カメラ・マイク・写真へのアクセスは、いつでも**設定 → アプリ → Mellow** で許可または取り消しができます。マイクがなくても Mellow は使用でき、撮影にはカメラが必要です。'] },
      { id: 'children', title: 'お子様', body: [
        'Mellow は、お子様を含むどなたの情報も意図的に収集しません。'] },
      { id: 'changes', title: 'ポリシーの変更', body: [
        'このポリシーを変更する場合は、このページと施行日を更新します。'] },
      { id: 'contact', title: 'お問い合わせ', body: [
        'プライバシーに関するお問い合わせや削除のご依頼は [chris@lunalism.com](mailto:chris@lunalism.com) までお送りください。'] }],
  },
};

/** Draft for this site: only “sent off your iPhone” and “this website” differ, because the pages have a new host. */
export const mellowPrivacy: Record<PolicyLocale, AppText> = {
  ko: {
    title: '개인정보처리방침',
    description: 'Mellow는 iPhone 안에서 작업하도록 만들어졌습니다. 이 방침은 Mellow가 무엇에 접근하고, 그 정보를 어디에 보관하며, 사용자가 이를 어떻게 관리할 수 있는지 설명합니다.',
    summary: [
      'Mellow 앱 자체는 개인정보를 수집하거나 전송하지 않습니다. 앱은 영상, 소리, 프로젝트, 설정, 사용 정보를 개발자나 제3자에게 보내지 않습니다.',
      '사용자가 직접 지원 이메일을 보내면, 보낸 사람의 이메일 주소와 메시지에 적은 내용을 받게 됩니다. **문의 이메일**을 확인해 주세요.',
      'Mellow에는 계정, 광고, 분석, 추적 기능이 없으며 외부 SDK를 포함하지 않습니다.',
      'Mellow가 미디어를 iPhone 밖으로 보내는 것은 사용자가 직접 공유할 때뿐입니다. iCloud 사진이나 기기 백업처럼 Mellow 밖의 iPhone 기능은 iPhone 설정을 따릅니다.'],
    clauses: [
      { id: 'camera', title: '카메라와 마이크', body: [
        '카메라는 미리보기를 보여 주고, 셔터를 눌렀을 때 클립을 촬영하는 데 씁니다. 마이크는 선택 사항이며 클립의 소리를 녹음하는 데만 씁니다. 허용하지 않으면 소리 없이 촬영됩니다. 촬영한 클립은 사진 보관함에 저장됩니다.'] },
      { id: 'photos', title: '사진 보관함', body: [
        { list: [
          '**영상 고르기:** Mellow는 시스템 사진 선택 화면을 씁니다. 사용자가 고른 영상만 Mellow에 전달되며, Mellow는 보관함을 읽는 권한을 요청하지 않습니다.',
          '**저장:** Mellow는 항목 추가 권한만 요청합니다. 촬영한 클립과 저장을 선택한 완성 영상을 보관함에 추가하며, 보관함에 있던 항목을 바꾸거나 지우지 않습니다. iCloud 사진이 켜져 있으면 Mellow가 추가한 항목을 포함해 보관함의 항목은 iCloud 설정에 따라 Apple이 동기화합니다.'] }] },
      { id: 'stored', title: 'iPhone에 저장되는 정보', body: [
        { list: [
          '**프로젝트:** 프로젝트의 클립과 편집 내용(순서, 길이, 구도, 자막, 음악 선택, 음량 설정). Mellow 전용 앱 저장 공간에 보관됩니다.',
          '**고른 영상의 사본:** 프로젝트에 넣은 영상의 작업용 사본과 썸네일.',
          '**임시 파일:** 촬영, 가져오기, 내보내기 중에 쓰는 파일. 필요가 없어지면, 그리고 앱을 다음에 실행할 때 Mellow가 정리합니다.',
          '**저장을 기다리는 클립:** 촬영한 클립을 사진 앱에 저장하지 못하면 Mellow가 보관했다가 다음에 앱을 실행할 때 다시 저장해 봅니다.',
          '**완성 영상:** 사진 앱에 저장될 때까지(저장 후에는 Mellow를 다음에 실행할 때 삭제) 또는 사용자가 버릴 때까지 Mellow 저장 공간에 남습니다.',
          '**설정:** 고른 촬영 길이, 안내 화면을 마쳤는지 같은 몇 가지 설정.'] },
        '촬영하거나 고른 영상 파일에는 촬영 날짜나 위치 같은 메타데이터가 들어 있을 수 있습니다. Mellow는 영상과 소리를 프로젝트를 만드는 데 쓰고, 완성 영상에는 원본의 위치 같은 설명 메타데이터를 복사하지 않으며, 파일이나 메타데이터를 iPhone 밖으로 보내지 않습니다.'] },
      { id: 'backups', title: '기기 백업', body: [
        'Mellow의 정보는 iPhone의 앱 저장 공간에 보관되지만, iCloud 백업이나 컴퓨터 백업을 사용하면 iOS가 그 일부를 iPhone 백업에 포함할 수 있습니다. Mellow는 영상 사본, 저장을 기다리는 클립, 완성 영상을 백업에서 제외하도록 iOS에 요청합니다. 클립 순서, 편집 설정, 자막 내용 같은 프로젝트 정보와 Mellow 설정은 일반 앱 저장 공간에 보관되며, iOS가 백업에 포함할 수 있습니다. 백업은 사용자의 설정에 따라 iOS, iCloud 또는 컴퓨터가 만들고 보관하며, Mellow가 백업을 보내거나 받지는 않습니다.'] },
      { id: 'sent', title: 'iPhone 밖으로 전송되는 정보', body: [
        'Mellow에는 네트워크 기능이 없으며 개발자나 제3자에게 정보를 보내지 않습니다. 앱 안의 지원 및 문의, 개인정보처리방침 링크는 웹페이지를 브라우저로 엽니다. Mellow 1.0의 링크는 GitHub Pages에 있는 기존 안내를 엽니다.'] },
      { id: 'website', title: '이 웹사이트', body: [
        '이 페이지는 coconenne.net에 있으며 Netlify, Inc.(미국)가 호스팅합니다. 방문하면 IP 주소, 브라우저 정보, 요청한 주소와 접속 시각이 Netlify의 서버로 전송됩니다. Netlify는 접속 기록을 30일, 별도 보관소에 최대 13개월 보관하고, 보안·오남용 기록을 365일, 별도 보관소에 최대 6년 보관합니다. 자세한 내용은 [Netlify 개인정보 안내](https://www.netlify.com/privacy/)에 나와 있습니다.',
        '이 웹사이트에는 분석, 광고, 추적 기능이 없고 다른 사이트의 리소스를 불러오지 않습니다. 언어를 직접 고르면 그 선택을 기억하는 쿠키(cn_locale)가 1년 동안 저장되고, 이 웹사이트를 열 때 함께 전송됩니다. 예약된 글이 공개될 때 화면을 한 번만 새로 고치기 위한 표시가 브라우저 탭에 남을 수 있으며, 탭을 닫으면 지워집니다.',
        'Mellow 1.0 앱의 링크가 여는 기존 안내 페이지(lunalism.github.io/Mellow)는 GitHub Pages에서 호스팅됩니다. 그 페이지를 방문하면 GitHub가 보안을 위해 방문자의 IP 주소를 기록하고 보관하며, 자세한 내용은 [GitHub 개인정보처리방침(GitHub Privacy Statement)](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)에 나와 있습니다. 그 페이지에서 고른 언어는 브라우저가 기기에 기억하며(로컬 저장소), 개발자에게 보내지 않습니다.',
        'coconenne.net의 상품, 무료 교재와 문의에 관한 개인정보는 [coconenne 개인정보 처리방침](/privacy)에서 따로 설명합니다.'] },
      { id: 'emails', title: '문의 이메일', body: [
        '{{app.email}}로 이메일을 보내면, 보낸 사람의 이메일 주소와 iPhone 모델, 문제 설명, 첨부 파일 등 메시지에 적은 내용을 받게 됩니다. 이 정보는 답장하고, 알려 주신 문제를 조사하고 해결하는 데만 씁니다. Mellow는 스스로 아무것도 보내지 않으며, 이메일은 사용자가 직접 보낼 때만 전달됩니다. 문의 이메일의 삭제를 원하시면 같은 주소에서 {{app.email}}로 어떤 메시지인지 알려 주세요. 메일함에서 삭제하겠습니다. 이메일 전송은 사용자와 개발자의 이메일 서비스가 각자의 정책에 따라 처리합니다.'] },
      { id: 'sharing', title: '공유', body: [
        '공유를 누르면 iOS 공유 시트가 사용자가 고른 앱, 서비스, 사람에게 영상을 보냅니다. 받는 쪽이 영상을 어떻게 쓰고 보관하고 공유하는지는 Mellow가 관리하지 않으며, 그쪽의 개인정보처리방침이 적용됩니다.'] },
      { id: 'apple', title: 'Apple이 제공하는 서비스', body: [
        '사용자가 iPhone 설정에서 앱 개발자와 분석 정보 공유를 허용한 경우, Apple이 충돌 보고서와 사용 통계를 앱 개발자에게 제공할 수 있습니다. 이는 Apple의 개인정보처리방침에 따라 Apple이 처리하며, Mellow 자체에는 충돌 보고나 분석 기능이 없습니다.'] },
      { id: 'retention', title: '보관과 삭제', body: [
        { list: [
          'Mellow에서 프로젝트나 클립을 지우면 Mellow 안의 사본이 지워집니다. 사진 보관함의 항목에는 영향이 없습니다.',
          'iPhone에서 Mellow 앱을 삭제하면 프로젝트, 영상 사본, 저장하지 않은 완성 영상, 설정 등 Mellow 앱 저장 공간의 정보가 삭제됩니다. 그 전에 만든 iPhone 백업에는 **기기 백업**에서 설명한 정보가 백업을 삭제하거나 교체할 때까지 남아 있을 수 있습니다.',
          '사진 앱에 저장했거나 공유한 영상은 저장하거나 보낸 곳에 그대로 남습니다.'] }] },
      { id: 'choices', title: '사용자의 선택', body: [
        '카메라, 마이크, 사진 접근은 언제든 **설정 → 앱 → Mellow**에서 허용하거나 철회할 수 있습니다. 마이크 없이도 Mellow를 쓸 수 있으며, 촬영에는 카메라가 필요합니다.'] },
      { id: 'children', title: '아동', body: [
        'Mellow는 아동을 포함해 누구의 정보도 의도적으로 수집하지 않습니다.'] },
      { id: 'changes', title: '방침의 변경', body: [
        '이 방침이 바뀌면 이 페이지와 시행일을 업데이트합니다.'] },
      { id: 'contact', title: '문의', body: [
        '개인정보 관련 문의나 삭제 요청은 {{app.email}}로 보내 주세요.'] }],
  },
  en: {
    title: 'Privacy Policy',
    description: 'Mellow is designed to do its work on your iPhone. This policy explains what Mellow accesses, where that information is kept, and how you can control it.',
    summary: [
      'The Mellow app itself does not collect or transmit personal data: it does not send your videos, audio, projects, settings or usage information to the developer or to third parties.',
      'If you choose to email support, we receive your email address and whatever you include in your message. See **Support emails**.',
      'Mellow has no account, advertising, analytics or tracking, and contains no third-party SDKs.',
      'Mellow sends your media off your iPhone only when you choose to share it. iPhone features outside Mellow, such as iCloud Photos and device backups, follow your iPhone settings.'],
    clauses: [
      { id: 'camera', title: 'Camera and microphone', body: [
        'The camera is used to show the preview and to record clips when you tap the shutter. The microphone is optional and is used only to record sound with your clips; without it, clips are recorded without sound. Recorded clips are saved to your Photos library.'] },
      { id: 'photos', title: 'Photos library', body: [
        { list: [
          '**Choosing videos:** Mellow uses the system Photos picker. Only the videos you select are made available to Mellow; Mellow does not ask for permission to read your library.',
          '**Saving:** Mellow asks only for permission to add items. It adds the clips you record and the finished videos you save. Mellow does not change or delete existing items in your library. If iCloud Photos is turned on, items in your library, including those Mellow adds, are synced by Apple under your iCloud settings.'] }] },
      { id: 'stored', title: 'Information stored on your iPhone', body: [
        { list: [
          '**Project:** the clips in your project and your edits — order, length, framing, captions, music choice and volume settings — kept in Mellow\'s private app storage.',
          '**Copies of selected videos:** Mellow keeps its own working copies of the videos you add to a project, plus thumbnails.',
          '**Temporary files:** files used while recording, importing and exporting. Mellow removes them when they are no longer needed, including when the app next starts.',
          '**Clips waiting to be saved:** if a recorded clip can\'t be saved to Photos, Mellow keeps it and tries again the next time the app starts.',
          '**Finished videos:** a finished video is kept in Mellow\'s storage until it has been saved to Photos (it is then removed when Mellow next starts) or until you discard it.',
          '**Settings:** a few preferences, such as the recording length you chose and whether you completed the introduction screens.'] },
        'Video files you record or select can contain metadata, such as the recording date or location. Mellow uses the video and audio to make your project, writes finished videos without copying descriptive metadata such as location from your source videos, and does not send files or their metadata off your iPhone.'] },
      { id: 'backups', title: 'Device backups', body: [
        'Mellow\'s information stays in its app storage on your iPhone, but iOS may include part of it in an iPhone backup if you use iCloud Backup or back up to a computer. Mellow asks iOS to exclude its video copies, recordings waiting to be saved and finished videos from backups. Project information, such as clip order, edit settings and caption text, and Mellow\'s settings are kept in standard app storage, which iOS may include in a backup. Backups are made and stored by iOS, iCloud or your computer under your settings; Mellow does not send or receive them.'] },
      { id: 'sent', title: 'Information sent off your iPhone', body: [
        'Mellow has no networking features and does not transmit information to the developer or to third parties. The Support and Privacy Policy links in the app open web pages in your browser. In Mellow 1.0, those links open the earlier pages on GitHub Pages.'] },
      { id: 'website', title: 'This website', body: [
        'This page is on coconenne.net, which is hosted by Netlify, Inc. (United States). When you visit it, your IP address, browser details, the address requested and the time of access are sent to Netlify’s servers. Netlify keeps access logs for 30 days and in an archive for up to 13 months, and security and abuse logs for 365 days and in an archive for up to 6 years. See Netlify’s [privacy information](https://www.netlify.com/privacy/).',
        'The website has no analytics, advertising or tracking and loads nothing from other sites. When you choose a language, a cookie (cn_locale) remembers your choice for one year and is sent to this website when you open it. The browser tab may also hold a marker that lets the page refresh just once when a scheduled text is published; it is removed when you close the tab.',
        'The earlier pages that the links in Mellow 1.0 open (lunalism.github.io/Mellow) are hosted on GitHub Pages. When you visit them, GitHub logs and stores your IP address for security purposes, as described in the [GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). If you choose a language there, your browser remembers it on your device (local storage); it is not sent to us.',
        'Personal data relating to the products, free workbooks and enquiries on coconenne.net is described separately in the [coconenne privacy policy](/privacy).'] },
      { id: 'emails', title: 'Support emails', body: [
        'If you email us at {{app.email}}, we receive your email address and whatever you include in your message, such as your iPhone model, a description of the problem or attachments. We use this only to reply to you and to investigate and fix the problem you report. Mellow does not send anything to us on its own; an email reaches us only when you send it. To have your support emails deleted, email {{app.email}} from the same address and tell us which messages; we will delete them from our mailbox. Your own email provider and ours handle the delivery of emails under their own policies.'] },
      { id: 'sharing', title: 'Sharing', body: [
        'When you tap Share, the iOS share sheet sends the video to the app, service or person you choose. Mellow does not control how the recipient or service uses, stores or shares the video; their privacy policies apply.'] },
      { id: 'apple', title: 'Services provided by Apple', body: [
        'Apple may provide app developers with crash reports and usage statistics if you have chosen to share analytics with app developers in your iPhone settings. This is handled by Apple under Apple\'s privacy policy; Mellow itself does not include any crash reporting or analytics.'] },
      { id: 'retention', title: 'Retention and deletion', body: [
        { list: [
          'Deleting a project or clip in Mellow removes Mellow\'s copies. Items in your Photos library are not affected.',
          'Deleting the Mellow app from your iPhone removes the information stored in Mellow\'s app storage, including projects, video copies, unsaved finished videos and settings. An iPhone backup made earlier may still contain the parts described under **Device backups** until that backup is deleted or replaced.',
          'Videos you saved to Photos or shared remain where you saved or sent them.'] }] },
      { id: 'choices', title: 'Your choices', body: [
        'You can allow or revoke Camera, Microphone and Photos access at any time in **Settings → Apps → Mellow**. Mellow keeps working without the microphone, and recording requires the camera.'] },
      { id: 'children', title: 'Children', body: [
        'Mellow does not knowingly collect information from anyone, including children.'] },
      { id: 'changes', title: 'Changes to this policy', body: [
        'If this policy changes, we will update this page and its effective date.'] },
      { id: 'contact', title: 'Contact', body: [
        'For privacy questions or deletion requests, email {{app.email}}.'] }],
  },
  ja: {
    title: 'プライバシーポリシー',
    description: 'Mellow は iPhone の中で処理を行うように作られています。このポリシーでは、Mellow がアクセスするもの、その情報の保管場所、そしてお客様による管理方法を説明します。',
    summary: [
      'Mellow アプリ自体は個人データを収集・送信しません。アプリは動画・音声・プロジェクト・設定・利用情報を開発者や第三者に送信しません。',
      'ご自身でサポートにメールを送った場合は、送信者のメールアドレスとメッセージに書かれた内容を受け取ります。**お問い合わせメール**をご覧ください。',
      'Mellow にはアカウント・広告・分析・トラッキングの機能がなく、第三者の SDK も含みません。',
      'Mellow がメディアを iPhone の外に送るのは、ご自身で共有したときだけです。iCloud 写真やデバイスのバックアップなど、Mellow 以外の iPhone の機能は iPhone の設定に従います。'],
    clauses: [
      { id: 'camera', title: 'カメラとマイク', body: [
        'カメラは、プレビューの表示と、シャッターをタップしたときのクリップ撮影に使用します。マイクは任意で、クリップの音声の録音にのみ使用します。許可しない場合は音声なしで撮影されます。撮影したクリップは写真ライブラリに保存されます。'] },
      { id: 'photos', title: '写真ライブラリ', body: [
        { list: [
          '**動画の選択：**Mellow はシステムの写真ピッカーを使用します。Mellow に渡されるのは選んだ動画だけで、Mellow がライブラリの読み取りの許可を求めることはありません。',
          '**保存：**Mellow が求めるのは項目の追加の許可のみです。撮影したクリップと、保存を選んだ完成動画をライブラリに追加し、既存の項目を変更・削除することはありません。iCloud 写真がオンの場合、Mellow が追加した項目を含むライブラリの項目は、iCloud の設定に従って Apple が同期します。'] }] },
      { id: 'stored', title: 'iPhone に保存される情報', body: [
        { list: [
          '**プロジェクト：**プロジェクト内のクリップと編集内容（順番・長さ・構図・字幕・BGM の選択・音量の設定）。Mellow 専用のアプリ領域に保存されます。',
          '**選んだ動画のコピー：**プロジェクトに追加した動画の作業用コピーとサムネイル。',
          '**一時ファイル：**撮影・読み込み・書き出し中に使うファイル。不要になったとき、また次回の起動時に Mellow が削除します。',
          '**保存待ちのクリップ：**撮影したクリップを写真アプリに保存できなかった場合、Mellow が保管し、次回の起動時にもう一度保存を試みます。',
          '**完成した動画：**写真アプリに保存されるまで（保存後は次回 Mellow 起動時に削除）、または破棄するまで Mellow の領域に残ります。',
          '**設定：**選んだ撮影時間や、案内画面を完了したかどうかなどのいくつかの設定。'] },
        '撮影または選択した動画ファイルには、撮影日時や位置情報などのメタデータが含まれる場合があります。Mellow は動画と音声をプロジェクトの作成に使用し、完成した動画には元の動画の位置情報などの説明的なメタデータをコピーせず、ファイルやメタデータを iPhone の外に送信しません。'] },
      { id: 'backups', title: 'デバイスのバックアップ', body: [
        'Mellow の情報は iPhone のアプリ領域に保存されますが、iCloud バックアップやコンピュータへのバックアップを使用している場合、iOS がその一部を iPhone のバックアップに含めることがあります。Mellow は、動画のコピー、保存待ちのクリップ、完成した動画をバックアップから除外するよう iOS に指定しています。クリップの順番・編集の設定・字幕の文字などのプロジェクト情報と Mellow の設定は通常のアプリ領域に保存され、iOS がバックアップに含めることがあります。バックアップはお客様の設定に従って iOS・iCloud・コンピュータが作成・保管するもので、Mellow がバックアップを送受信することはありません。'] },
      { id: 'sent', title: 'iPhone の外に送信される情報', body: [
        'Mellow には通信機能がなく、開発者や第三者に情報を送信しません。アプリ内のサポートとプライバシーポリシーのリンクは、ウェブページをブラウザで開きます。Mellow 1.0 のリンクは、GitHub Pages にある従来のページを開きます。'] },
      { id: 'website', title: 'このウェブサイト', body: [
        'このページは coconenne.net にあり、Netlify, Inc.（アメリカ）がホスティングしています。閲覧すると、IP アドレス、ブラウザの情報、アクセスしたページの URL、アクセス日時が Netlify のサーバーに送信されます。Netlify はアクセス記録を 30 日間、別の保管先で最長 13 か月保管し、セキュリティ・不正利用の記録を 365 日間、別の保管先で最長 6 年保管します。詳しくは [Netlify のプライバシーの案内](https://www.netlify.com/privacy/)をご覧ください。',
        'このウェブサイトには分析・広告・トラッキングの機能がなく、ほかのサイトから何も読み込みません。言語を選ぶと、その選択を記憶する Cookie（cn_locale）が 1 年間保存され、このウェブサイトを開くときに送信されます。予約した文章が公開されるときに画面を一度だけ更新するための目印が、ブラウザのタブに残ることがあります。タブを閉じると消えます。',
        'Mellow 1.0 のリンクが開く従来のページ（lunalism.github.io/Mellow）は GitHub Pages でホストされています。閲覧すると、GitHub がセキュリティのために閲覧者の IP アドレスを記録・保存します。詳しくは [GitHub プライバシーステートメント（GitHub Privacy Statement）](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)をご覧ください。そのページで選んだ言語は、ブラウザがお使いの端末に記憶します（ローカルストレージ）。開発者に送信されることはありません。',
        'coconenne.net の商品、無料の教材、お問い合わせに関する個人情報については、[coconenne のプライバシーポリシー](/privacy)で別に説明しています。'] },
      { id: 'emails', title: 'お問い合わせメール', body: [
        '{{app.email}} にメールを送ると、送信者のメールアドレスと、iPhone の機種・問題の説明・添付ファイルなど、メッセージに書かれた内容を受け取ります。これらは、返信と、お知らせいただいた問題の調査・修正のためにのみ使用します。Mellow が自動的に何かを送信することはなく、メールが届くのはご自身で送信したときだけです。お問い合わせメールの削除をご希望の場合は、同じアドレスから {{app.email}} 宛てに対象のメッセージをお知らせください。メールボックスから削除します。メールの配信は、お客様と開発者それぞれのメールサービスが各社のポリシーに従って処理します。'] },
      { id: 'sharing', title: '共有', body: [
        '共有をタップすると、iOS の共有シートがお客様の選んだアプリ・サービス・相手に動画を送ります。受け取った側が動画をどのように使用・保管・共有するかを Mellow が管理することはできず、その側のプライバシーポリシーが適用されます。'] },
      { id: 'apple', title: 'Apple が提供するサービス', body: [
        'お客様が iPhone の設定で App デベロッパとの解析データの共有を許可している場合、Apple がクラッシュレポートや利用統計を開発者に提供することがあります。これは Apple のプライバシーポリシーに基づき Apple が処理するもので、Mellow 自体にはクラッシュレポートや分析の機能はありません。'] },
      { id: 'retention', title: '保管と削除', body: [
        { list: [
          'Mellow でプロジェクトやクリップを削除すると、Mellow 内のコピーが削除されます。写真ライブラリの項目には影響しません。',
          'iPhone から Mellow アプリを削除すると、プロジェクト・動画のコピー・保存していない完成動画・設定など、Mellow のアプリ領域の情報が削除されます。それ以前に作成した iPhone のバックアップには、**デバイスのバックアップ**で説明した情報が、そのバックアップを削除または置き換えるまで残る場合があります。',
          '写真アプリに保存した動画や共有した動画は、保存先・送信先にそのまま残ります。'] }] },
      { id: 'choices', title: 'お客様の選択', body: [
        'カメラ・マイク・写真へのアクセスは、いつでも**設定 → アプリ → Mellow** で許可または取り消しができます。マイクがなくても Mellow は使用でき、撮影にはカメラが必要です。'] },
      { id: 'children', title: 'お子様', body: [
        'Mellow は、お子様を含むどなたの情報も意図的に収集しません。'] },
      { id: 'changes', title: 'ポリシーの変更', body: [
        'このポリシーを変更する場合は、このページと施行日を更新します。'] },
      { id: 'contact', title: 'お問い合わせ', body: [
        'プライバシーに関するお問い合わせや削除のご依頼は {{app.email}} までお送りください。'] }],
  },
};
