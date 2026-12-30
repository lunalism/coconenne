// Mellow's terms page: which licence agreement applies. There were no separate terms before it, and it does not claim any. Pure data.
import type { AppText } from '../types.ts';
import type { PolicyLocale } from '../../policies/types.ts';

export const mellowTerms: Record<PolicyLocale, AppText> = {
  ko: {
    title: '이용약관',
    description: 'iPhone 앱 Mellow를 쓸 때 어떤 사용권 계약이 적용되는지, 그리고 영상과 음악에 대해 알아 둘 점을 안내합니다.',
    summary: [
      'App Store의 Mellow 페이지에 별도의 사용권 계약이 표시되어 있지 않으면 Apple의 표준 사용권 계약이 적용됩니다.',
      'Mellow는 무료이며 계정이 필요하지 않습니다.',
      '만든 영상은 iPhone에 있고, 개발자에게 전송되지 않습니다.'],
    clauses: [
      { id: 'agreement', title: '적용되는 사용권 계약', body: [
        'App Store에서 내려받은 앱에는 개발자가 별도의 사용권 계약을 제공하지 않는 한 Apple의 표준 최종 사용자 사용권 계약(EULA)이 적용됩니다. App Store의 Mellow 페이지에 별도의 계약이 표시되어 있지 않으면 Mellow에도 이 계약이 적용됩니다.',
        '[Apple 표준 사용권 계약 (영어)](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/)',
        '이 페이지는 안내이며, 위 계약을 대신하거나 바꾸지 않습니다.'] },
      { id: 'app', title: '앱 이용', body: [
        'Mellow는 무료로 내려받을 수 있고 계정을 만들지 않습니다. {{app.platform}}과 iOS {{app.min_os}} 이상이 필요합니다.'] },
      { id: 'videos', title: '촬영하고 만든 영상', body: [
        '직접 촬영하거나 만든 영상의 권리는 Mellow를 썼다는 이유로 개발자에게 넘어가지 않습니다. Mellow는 영상을 개발자에게 보내지 않습니다.',
        '다른 사람이 나오거나 다른 사람이 만든 영상과 음악을 쓸 때는 필요한 허락을 받아 주세요.'] },
      { id: 'music', title: '포함된 음악', body: [
        '포함된 음악은 Mellow로 만들어 내보낸 영상에 사용할 수 있습니다. 그 밖의 방법으로 쓰고 싶다면 먼저 이메일로 문의해 주세요.'] },
      { id: 'storage', title: '저장과 백업', body: [
        'Mellow는 저장된 프로젝트를 하나만 보관합니다. 새 프로젝트를 만들면 이전 프로젝트는 되돌릴 수 없으므로, 완성한 영상은 먼저 사진 앱에 저장해 주세요. 자세한 내용은 [지원 및 문의](/apps/mellow/support)에 있습니다.'] },
      { id: 'rights', title: '법으로 보장되는 권리', body: [
        '이 안내는 소비자에게 법으로 보장되는 권리를 줄이지 않습니다.'] },
      { id: 'contact', title: '문의', body: [
        '{{app.email}}로 보내 주세요. 개인정보는 [개인정보처리방침](/apps/mellow/privacy)에서 설명합니다.'] }],
  },
  en: {
    title: 'Terms of Use',
    description: 'Which license agreement applies when you use the iPhone app Mellow, and what to know about your videos and the included music.',
    summary: [
      'If the App Store page for Mellow shows no separate license agreement, Apple’s standard agreement applies.',
      'Mellow is free and needs no account.',
      'The videos you make stay on your iPhone and are not sent to the developer.'],
    clauses: [
      { id: 'agreement', title: 'The license agreement that applies', body: [
        'Apps downloaded from the App Store are covered by Apple’s Standard End User License Agreement (EULA) unless the developer provides a separate one. If the App Store page for Mellow shows no separate agreement, Apple’s standard agreement also applies to Mellow.',
        '[Apple’s Standard EULA](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/)',
        'This page is for information. It does not replace or change that agreement.'] },
      { id: 'app', title: 'Using the app', body: [
        'Mellow is free to download and has no accounts. It requires an {{app.platform}} with iOS {{app.min_os}} or later.'] },
      { id: 'videos', title: 'Videos you record and make', body: [
        'Using Mellow does not transfer any rights in the videos you record or make to the developer. Mellow does not send your videos to the developer.',
        'If your video shows other people, or uses video or music made by someone else, please get the permission you need.'] },
      { id: 'music', title: 'Included music', body: [
        'You can use the included music in the videos you create and export with Mellow. If you would like to use it in any other way, please email us first.'] },
      { id: 'storage', title: 'Saving and backups', body: [
        'Mellow keeps only one saved project. Creating a new project replaces the previous one, which can’t be restored, so save your finished video to Photos first. See [Support](/apps/mellow/support) for details.'] },
      { id: 'rights', title: 'Your legal rights', body: [
        'Nothing on this page limits the rights that the law gives you as a consumer.'] },
      { id: 'contact', title: 'Contact', body: [
        'Email {{app.email}}. Personal data is covered in the [Privacy Policy](/apps/mellow/privacy).'] }],
  },
  ja: {
    title: '利用規約',
    description: 'iPhone アプリ Mellow の利用に適用される使用許諾契約と、動画や収録 BGM について知っておいていただきたいことをご案内します。',
    summary: [
      'App Store の Mellow のページに個別の使用許諾契約が表示されていない場合は、Apple の標準の契約が適用されます。',
      'Mellow は無料で、アカウントは必要ありません。',
      '作成した動画は iPhone の中にあり、開発者に送信されることはありません。'],
    clauses: [
      { id: 'agreement', title: '適用される使用許諾契約', body: [
        'App Store からダウンロードしたアプリには、開発者が個別の契約を提供していない限り、Apple の標準の使用許諾契約（EULA）が適用されます。App Store の Mellow のページに個別の契約が表示されていない場合は、Mellow にもこの契約が適用されます。',
        '[Apple の標準使用許諾契約（英語）](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/)',
        'このページはご案内であり、上記の契約に代わるものでも、内容を変更するものでもありません。'] },
      { id: 'app', title: 'アプリの利用', body: [
        'Mellow は無料でダウンロードでき、アカウントの作成はありません。iOS {{app.min_os}} 以降の {{app.platform}} が必要です。'] },
      { id: 'videos', title: '撮影・作成した動画', body: [
        'Mellow を使ったことを理由に、ご自身で撮影・作成した動画の権利が開発者に移ることはありません。Mellow が動画を開発者に送信することもありません。',
        'ほかの人が映っている動画や、ほかの人が作った動画・音楽を使うときは、必要な許可を得てください。'] },
      { id: 'music', title: '収録の BGM', body: [
        '収録の BGM は、Mellow で作成して書き出した動画に使用できます。それ以外の方法で使いたい場合は、先にメールでお問い合わせください。'] },
      { id: 'storage', title: '保存とバックアップ', body: [
        'Mellow が保存できるプロジェクトは 1 つだけです。新しいプロジェクトを作成すると以前のプロジェクトは元に戻せないため、完成した動画は先に写真アプリに保存してください。詳しくは[サポート](/apps/mellow/support)をご覧ください。'] },
      { id: 'rights', title: '法律で認められた権利', body: [
        'このご案内は、法律で認められた消費者の権利を制限するものではありません。'] },
      { id: 'contact', title: 'お問い合わせ', body: [
        '{{app.email}} までお送りください。個人情報については[プライバシーポリシー](/apps/mellow/privacy)で説明しています。'] }],
  },
};
