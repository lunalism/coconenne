// The English edition's interior previews (DEC-125). The English PDFs are the owner's own files; their pages, sizes, links
// and bookmarks were compared with the Korean originals (docs/VALIDATION.md): the same page number is the same page in
// English. So the English edition shows the same pages, colours and sizes as the Korean one (lib/diary-previews.ts), and
// only the printed words and the captions that quote them differ. Pure module (relative imports only).
//
// The pictures themselves stay out of the public repository until the owner approves that (.gitignore). A build without
// them shows the Korean edition only, as before (next.config.ts sets DIARY_EN_PREVIEWS).
import { diaryPreviewAssets, previewSrc, sourceStem, type DiaryPreviewColour, type DiaryPreviewGroup, type DiaryPreviewPage } from './diary-previews.ts';

export type DiaryEdition = 'ko' | 'en';
export const englishPreviewFolder = '/previews/diary-en';
export const englishPreviewSrc = (koreanSrc: string) => koreanSrc.replace('/previews/diary/diary-', `${englishPreviewFolder}/diary-en-`);
export const englishSourceStem = (group: DiaryPreviewGroup, colour: DiaryPreviewColour) => `${sourceStem(group, colour)}_EN`;
/** Folder of an English source inside the owner's English package. */
export const englishSourceFolder = (group: DiaryPreviewGroup) => (group.months === 6 ? '6month' : `${group.months / 12}year`);
export const englishPreviewAssets = () => diaryPreviewAssets().map((asset) => ({ ...asset, src: englishPreviewSrc(previewSrc(asset.group, asset.colour, asset.page.page)) }));

/** Source PDF SHA-256 by file stem; the same 55 values as the owner's English_Localization_Validation.json. */
export const englishSourceSha256: Readonly<Record<string, string>> = {
  coconenne_1year_dated_2027_photo_aqua_2027_EN: 'a6e122257ac4ce18f7865a1663275b088b463865fdd840ba7c29eea4554c9e4c',
  coconenne_1year_dated_2027_photo_dusty_blue_EN: '67a6a13c78bdb541c864d6bc25370b57c92d4e4dccd030b2736437b2d5c7379a',
  coconenne_1year_dated_2027_photo_oatmeal_EN: '2a8dcccef3b467f52ca1fa1159c9192c157af93ff6ba6b8001099b6cae430b9f',
  coconenne_1year_dated_2027_photo_rose_beige_EN: 'e6daa74cb757710fa347d4f97e249278d9fe8d0216a31b7b52f7baa1849805a8',
  coconenne_1year_dated_2027_photo_sage_EN: '2e6af0882395ba99e36b7823e6f3532ddf5508a35ffbdabd56231254226c8e71',
  coconenne_1year_undated_photo_aqua_2027_EN: '86b7bc7d4a62fe4aa23220a6ba0a05007cade89afa609e3b7753afebaf821944',
  coconenne_1year_undated_photo_dusty_blue_EN: '951c3c5763ff39973101d51dde4053eab60faca398fcafb0bfd88382acd7c7b9',
  coconenne_1year_undated_photo_oatmeal_EN: 'cf321beb5cb87cbfc1cec66442e1178c1f4e45b54800173a538287d327f02fe4',
  coconenne_1year_undated_photo_rose_beige_EN: '47e6a106620b59047065df5280ed95aca6134c9180478c99aff18490232a4cd3',
  coconenne_1year_undated_photo_sage_EN: '4f20e00b0320bca6bf5230a2032de7db1a26043f6f476203cc464f96b8cef57d',
  coconenne_2year_dated_2027_2028_photo_aqua_2027_EN: '5dad5d21a947d85b16c09cc02dd88d8ee25a5b326d85de9fd4689d0f31a34724',
  coconenne_2year_dated_2027_2028_photo_dusty_blue_EN: '90bec47500fbc578e62ce2c1b842ed365406b0a3ec43a9f7119d54575131457f',
  coconenne_2year_dated_2027_2028_photo_oatmeal_EN: 'a1ee016c26d771e28a611eeb97b81a7cc94d075e97bd395e0b5b199509786493',
  coconenne_2year_dated_2027_2028_photo_rose_beige_EN: '0606e09459d14fdc167ce5431f76b17ed62668a01f7a53eec72d3ea352a5f9dd',
  coconenne_2year_dated_2027_2028_photo_sage_EN: '0c172719f3d026885bfa09600fb718f3c41ef16ad9df05fea033c38a70e4439f',
  coconenne_2year_undated_photo_aqua_2027_EN: 'e0004d7fdf1806f169d9062db1a995f72d248267864615f3e211343702d60a38',
  coconenne_2year_undated_photo_dusty_blue_EN: 'fc7952ebd7c4dbd746f5cdbd122b8e3effbe47e79cdb49c2580cc5ec06adddfa',
  coconenne_2year_undated_photo_oatmeal_EN: '8405d047c45ba65dcc89a7172d6106dedac1e1b9a33d4d5ee4d4e4974eb9d65f',
  coconenne_2year_undated_photo_rose_beige_EN: 'b5ca77a3b801ff2a57e78ec33919bef0c5fb7a7fb5d1f5fbea4e9b88e5392bcf',
  coconenne_2year_undated_photo_sage_EN: 'ab5d75fd6f339eddedf6a880cbf8d23d3413e6664f6c586774fb286f15cfe2a9',
  coconenne_3year_dated_2027_2029_photo_aqua_2027_EN: 'b2e09f3519c982abc83196ffc212acdefc8d60f7ba6439beb157d9935a7c705e',
  coconenne_3year_dated_2027_2029_photo_dusty_blue_EN: '6db14c1c5826cb20178ac1e82d905377fb744ef813649d49117e9a2c859599dc',
  coconenne_3year_dated_2027_2029_photo_oatmeal_EN: 'aa9a3c565d4242ccf41d0c09500fdf1c4674af50652e708f427f52f89787bd34',
  coconenne_3year_dated_2027_2029_photo_rose_beige_EN: '83622642a8273d3ff3a7a4b9e64693e6f9fc96d9abf10f658d4cdddd475baa91',
  coconenne_3year_dated_2027_2029_photo_sage_EN: '15c5f96af77b54f021732a867a21169816a8f8bcfa6d763006a995fe90582923',
  coconenne_3year_undated_photo_aqua_2027_EN: '5ec38000a63be29a76da95745784d8d3eabb605640ba8865453c682448e9c07d',
  coconenne_3year_undated_photo_dusty_blue_EN: 'a4ab589c410e1540660a3df86ddc77aefc69ece48d59670741fad4931230d709',
  coconenne_3year_undated_photo_oatmeal_EN: 'b2b03d71204c2bc17c7eca41465be953eff017d22ed6c9f6edf29af590e7ffad',
  coconenne_3year_undated_photo_rose_beige_EN: 'f2eb6c2f00aecaac443637294c0b8a6d5ba26a2ec4302f5bd00758fb0e4be127',
  coconenne_3year_undated_photo_sage_EN: 'fd074b16e7f4207db035fcf9f8b104d3e077585d5778720419568a97fc4efffb',
  coconenne_4year_dated_2027_2030_photo_aqua_2027_EN: '29e67f913cbd85bf5fa56ebf24d117fd75a5cfa854ef2a32ffd8cded5c48a90a',
  coconenne_4year_dated_2027_2030_photo_dusty_blue_EN: 'd7dee5b05822b373fbc79bf6303878c145becae8b6bf08c9f771f1f619fa7346',
  coconenne_4year_dated_2027_2030_photo_oatmeal_EN: '7b928c43f84bf8bf145383e1d2c3fbd1f0673633cdc382feb84428ba32e8713c',
  coconenne_4year_dated_2027_2030_photo_rose_beige_EN: '3d7b4e88f78da65174bbed1501d505b490b481d030e9be0d7efe01305aa1bb1b',
  coconenne_4year_dated_2027_2030_photo_sage_EN: 'd76766038cbadc3bd86a65bb9d33298bb5d1a9a8ae774d1ab4648e76072068d4',
  coconenne_4year_undated_photo_aqua_2027_EN: 'ac896e55f30990fe905561385bbfbd8ab24622a657daecdbe76725b61f9031c5',
  coconenne_4year_undated_photo_dusty_blue_EN: 'e40ea76d19f15808c4dfa0f11451eddfb8e71e4df4c907e2e9e36d4b16a5f7bf',
  coconenne_4year_undated_photo_oatmeal_EN: '708e2d65c8b7ddc386442c607dddf1ea57268646f65972268d009de10f3b6988',
  coconenne_4year_undated_photo_rose_beige_EN: '6c38b11fbe052f195a5fcf147ce36bf9dae0ba66c68bfa8daf7ee5b7658fac7b',
  coconenne_4year_undated_photo_sage_EN: 'dc7cf2577730def974a883d9bf07d74493cfd9e0b04de12b60c03912ae32a0ad',
  coconenne_5year_dated_2027_2031_photo_aqua_2027_EN: '3347ffabec41123fe86d13631537038ca8afc873e807338d513b0a52ab1f3052',
  coconenne_5year_dated_2027_2031_photo_dusty_blue_EN: '96401df997ef3f22030ed77f31d19591bf602298287bb82a95d9e27dd3b394a5',
  coconenne_5year_dated_2027_2031_photo_oatmeal_EN: 'fcba0343a5fec36685aaff4e09c8bfc4ed9cb58e1dcf6513e7b61ca85f75284d',
  coconenne_5year_dated_2027_2031_photo_rose_beige_EN: '951130adfb432ab9ec0b88eb63374d3ac1aa78ca578d7662a045d9ef79044c7b',
  coconenne_5year_dated_2027_2031_photo_sage_EN: 'a39a568148c5c6390a3af50ae33a1eee58ec674a921170f6cdd4d51c96801d50',
  coconenne_5year_undated_photo_aqua_2027_EN: '3116515f5156589f14d5affaa4c0403717e7aa0733c591a91c5c790e861d7848',
  coconenne_5year_undated_photo_dusty_blue_EN: 'b0b106c83e778f25009682212114fe201731dccc5cf74a046ed4232f2e24d8b5',
  coconenne_5year_undated_photo_oatmeal_EN: '89b61d7d04b17b0505c6030019b731d7ec4ed6fbf007a6dcf1b3921f321c0f8c',
  coconenne_5year_undated_photo_rose_beige_EN: '1e7c19b3ca9a9c689c6f0217ebbc5d0c834ced173186204f483c97aa5218effb',
  coconenne_5year_undated_photo_sage_EN: 'a3783acb37296f6267f2fe69fdb1f312d99368c31d4fb1a98d0d4584e548ae71',
  coconenne_6month_undated_photo_aqua_2027_EN: 'e992e330915c3c9d9026439253cd66506a0d5dc4e0c831ac745cb6c64d8d33e0',
  coconenne_6month_undated_photo_dusty_blue_EN: 'c547363091f1f32a2bed36cfd53375a3cfa1701666d5c966650146783d2a0478',
  coconenne_6month_undated_photo_oatmeal_EN: '692d9ad9ba9ceb839aa9d68a3d9808872dbf1f1e22f7e3ffe89bf2ecfe6e3247',
  coconenne_6month_undated_photo_rose_beige_EN: '71dcc5204ffb0b420959ee1a711f86c7650cd76c6f9e84eeeeb37ecfa977db6c',
  coconenne_6month_undated_photo_sage_EN: '52a59c5ebbae6acf5c25b6d51ef22a799d7692be80f0208786d543403ffa45c2',
};

/** Printed Korean label → the words printed in its place in the English edition. */
export const printedInEnglish: Readonly<Record<string, string>> = {
  '이 날짜가 있는 해의 칸에 기록해주세요': 'Write only in the years when this date occurs',
  '2027년 1월 1일 금요일': 'January 1, 2027 Friday',
  '이달에 남기고 싶은 것': 'What I want to remember this month',
  '이날을 기억할 한마디': 'A few words to remember',
  '시작할 때의 마음': 'How I feel as I begin',
  '20__년 __월': '20__ Yr __ Mo',
  '오늘의 기록': 'Today’s story',
  '오늘의 한 장': 'Today’s photo',
  '사진 한마디': 'Photo note',
  '여섯 달을 지나온 나에게': 'To myself, six months later',
  '일 년을 지나온 나에게': 'To myself, one year later',
  '두 해를 지나온 나에게': 'To myself, two years later',
  '세 해를 지나온 나에게': 'To myself, three years later',
  '네 해를 지나온 나에게': 'To myself, four years later',
  '다섯 해를 지나온 나에게': 'To myself, five years later',
};

/**
 * A caption, description or title written for the Korean edition, with the labels it quotes changed to what the English
 * edition prints. English readers need no gloss any more; Japanese readers keep theirs.
 */
export function forEnglishEdition(text: string, locale: 'ko' | 'en' | 'ja'): string {
  let out = text;
  for (const [ko, en] of Object.entries(printedInEnglish)) {
    if (out === ko) return en;
    out = locale === 'en' ? out.replaceAll(new RegExp(`“${ko}” \\([^)]*\\)`, 'g'), `“${en}”`)
      : locale === 'ja' ? out.replaceAll(`「${ko}」`, `「${en}」`)
        : out.replaceAll(new RegExp(`‘?${ko}’?`, 'g'), `‘${en}’`);
  }
  return out;
}
/** Titles of the pages that are named after their printed heading. */
export const englishEditionTitle = (page: Pick<DiaryPreviewPage, 'title'>, title: string, locale: 'ko' | 'en' | 'ja') =>
  (locale === 'ja' ? title : printedInEnglish[page.title] && (locale === 'ko' || page.title.endsWith('나에게') || page.title === '오늘의 기록') ? printedInEnglish[page.title] : title);

const count = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'] as const;
/** Text that must be on the rendered page, or the render script stops. */
export function englishExpected(group: DiaryPreviewGroup, page: DiaryPreviewPage): string[] {
  const years = group.months / 12, n = count[years] ?? '', multi = years > 1, last = group.pages.at(-1) === page;
  if (last) return [`To myself, ${group.months === 6 ? 'six months' : years === 1 ? 'one year' : `${n} years`} later`];
  const header = page.expect.find((text) => /^[A-Z0-9 /-]+$/.test(text));
  switch (page.page) {
    case 2: return [...(header ? [header] : []), 'Write at your own pace', multi ? 'The same date on one page' : 'A day in words and a photo', group.dated ? (multi ? 'Leap years included' : 'Follow the dates') : 'Start in any month'];
    case 3: return ['How I feel as I begin', group.dated ? 'December' : `Month ${Math.min(group.months, 12)}`];
    case 4: return ['One day at a time.', 'What I want to remember this month', group.dated ? 'January' : 'Month 1'];
    case 5: return multi ? [`One day, ${n} different stories`, `Year ${years}`, years <= 3 ? 'A few words to remember' : years === 4 ? 'Photo note' : "Today's story"]
      : ["Today's story", 'A few words to remember', ...(group.dated ? ['January 1, 2027 Friday'] : [])];
    case 65: return ['February 29, 2028 Tuesday', 'February 29 does not occur in 2027'];
    default: throw new Error(`no English text known for ${group.key} p${page.page}`);
  }
}
