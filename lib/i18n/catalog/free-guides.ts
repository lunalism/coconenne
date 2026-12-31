// Guide and FAQ text of the two free workbook landing pages (SEO Phase 3, DEC-088). Pure module.
//
// Every statement is checked against the workbook itself (docs/SEO.md “Free workbook pages”):
//   Korean page  /free-workbook: Bimoji_Vol01_83p_Free_Optimized.pdf (83 A4 pages; page 2 = contents and plan:
//     basic course pages 1–72 of the text, 2–3 pages a day, 12 days of 3 pages and 18 of 2, extra practice after it,
//     no stroke-order diagrams; kana and sentences carry romaji, words and sentences their Korean meaning).
//   English page /en/free-workbook/korean-handwriting: COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf (83 A4 pages;
//     page 2 = “83-page expanded beginner workbook”, the 30-day plan, English explanations, the contents and the
//     licence line “For personal study and home printing. No unauthorized sharing, resale or redistribution.”).
// The Korean workbook prints no licence. The owner approved one personal-use policy for both free workbooks
// (2026-12-16, DEC-088); the Korean PDF is to print the same notice in its next editorial revision.
// An answer may hold paragraphs separated by a blank line; the page shows each as its own paragraph.
// Nothing here repeats the workbook's pages; it describes them. {size} and {pages} are filled in by the page.

export type GuideEntry = { term: string; detail: string };
export type FaqEntry = { q: string; a: string };

export type FreeGuide = {
  /** Search title (absolute, as approved) and description: only while the download is offered. */
  search: { title: string; description: string };
  /** Shorter sharing text: messenger previews cut long titles. */
  social: { title: string; description: string };
  guideTitle: string;
  guide: readonly GuideEntry[];
  faqTitle: string;
  faq: readonly FaqEntry[];
  relatedTitle: string;
  related: readonly { href: string; label: string; note: string; lang?: string }[];
};

export const koreanFreeGuide: FreeGuide = {
  search: {
    title: '일본어 손글씨 교정 무료 PDF | 83쪽·30일 연습장 · coconenne',
    description: '로그인 없이 무료로 받는 일본어 손글씨 교정 워크북. 히라가나부터 가타카나, 한자, 일상 문장과 손편지까지 하루 2~3쪽씩 연습해 보세요.',
  },
  social: { title: '하루 한 장, 일본어 손글씨 교정', description: '무료 PDF 83쪽 · 30일 과정 · 로그인 없이 받기' },
  guideTitle: '워크북 안내',
  guide: [
    { term: '이런 분께', detail: '일본어 글씨를 또박또박, 보기 좋게 쓰고 싶은 분을 위한 교재입니다. 히라가나·가타카나 기본 46자부터 다시 시작하고, 설명은 한국어로 되어 있습니다.' },
    { term: '연습하는 내용', detail: '기본 획, 히라가나·가타카나와 탁음·요음, 비슷한 글자 교정, 일상 단어와 자주 쓰는 한자, 일상 회화 문장, 감성 문장 필사, 가로쓰기와 세로쓰기, 손편지와 메시지 카드까지 이어집니다.' },
    { term: '담긴 구성', detail: '교정 전 기록으로 시작해 교정 후 비교로 30일 기본 과정을 마칩니다. 그 뒤에 일본어 일기와 주제별 자유쓰기 추가 연습이 있습니다. 필순 도해는 실려 있지 않습니다.' },
    { term: '종이에 인쇄할 때', detail: 'A4 크기 PDF입니다. 인쇄 설정에서 ‘실제 크기’ 또는 100%를 고르면 칸 크기가 그대로 유지됩니다.' },
    { term: '태블릿에서 쓸 때', detail: 'PDF에 손글씨를 쓸 수 있는 노트 앱에서 열면 펜으로 바로 따라 쓸 수 있습니다.' },
    { term: '파일', detail: 'PDF {pages}쪽 · {size}' },
  ],
  faqTitle: '자주 묻는 질문',
  faq: [
    { q: '일본어를 처음 배우는 사람도 사용할 수 있나요?', a: '네. 히라가나·가타카나 기본 46자부터 시작하고, 글자와 문장에 로마자 표기가, 단어와 문장에 한국어 뜻이 함께 실려 있습니다. 문법이나 읽기를 가르치는 교재는 아니고 글씨 연습에 집중합니다. 필순 도해는 없으니 획순은 표준 필순 자료로 확인하세요.' },
    { q: '정말 무료인가요?', a: '네. 결제 없이 전체 83쪽 PDF를 무료로 받을 수 있습니다.' },
    { q: '회원가입이 필요한가요?', a: '아니요. 로그인이나 회원가입 없이 이 페이지의 버튼으로 바로 받을 수 있습니다.' },
    { q: '하루에 몇 쪽씩 연습하면 되나요?', a: '하루 2~3쪽씩, 견본 → 따라쓰기 → 혼자 쓰기 순서로 연습하세요. 30일 중 12일은 3쪽, 18일은 2쪽을 쓰면 교정 후 비교까지 기본 과정을 마칩니다.' },
    { q: '프린터로 출력할 수 있나요?', a: '네. A4 크기 PDF라 가정용 프린터로 인쇄할 수 있습니다. 인쇄 설정에서 실제 크기(100%)를 고르세요.' },
    { q: '아이패드에서도 사용할 수 있나요?', a: '네. PDF에 손글씨를 쓸 수 있는 노트 앱에서 열면 태블릿 펜으로 바로 쓸 수 있습니다.' },
    { q: '어떤 내용을 연습할 수 있나요?', a: '기본 획과 히라가나·가타카나, 탁음·반탁음·요음, 비슷한 글자 교정, 일상 단어, 자주 사용하는 한자, 한자와 가나의 균형, 일상 회화 문장, 감성 문장 필사, 가로쓰기와 세로쓰기, 손편지와 메시지 카드를 연습합니다.' },
    // The approved licence, clause “free” (lib/policies/license.ts), which replaced the narrower notice of DEC-088 (P4.12). Paragraphs: blank line.
    { q: '다른 사람에게 워크북을 공유해도 되나요?', a: '개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다. 학원이나 유료 강의에서 쓰려면 먼저 문의해 주세요. PDF 파일을 다른 사람에게 보내거나 인터넷에 올리는 것, 판매하는 것은 허용되지 않습니다.\n\n주변 분들에게도 소개하고 싶으시다면 이 페이지의 링크를 공유해 주세요. 누구나 회원가입 없이 무료로 다운로드할 수 있습니다.' },
  ],
  relatedTitle: '함께 보면 좋은 교재',
  related: [
    { href: '/books', label: '365일 일본어 바른 글씨 습관', note: '월간 교재 12권 · 하루 3쪽씩 이어 쓰는 교재' },
  ],
};

export const englishFreeGuide: FreeGuide = {
  search: {
    title: 'Free Korean Handwriting Practice PDF | 83 Pages · coconenne',
    description: 'Learn to write Hangul with a free 30-day Korean handwriting workbook for beginners. 83 printable A4 pages with English explanations. No sign-in required.',
  },
  social: { title: 'Free Korean Handwriting Workbook', description: '83 printable A4 pages with English explanations. Free, no sign-in.' },
  guideTitle: 'About this workbook',
  guide: [
    { term: 'Who it’s for', detail: 'Beginners who want to write Korean by hand, starting from Hangul itself. The explanations are in English, with romanized reading aids.' },
    { term: 'What you’ll practice', detail: 'How Hangul works, basic and double consonants, basic and compound vowels, building syllables, batchim, and pronunciation. Then short words and phrases about music, dramas, food, beauty, and travel, plus a self-introduction, a fan letter, and a diary.' },
    { term: 'What’s inside', detail: 'Model letters to read, gray letters to trace, and space to write on your own. A suggested 30-day plan is printed at the top of each practice page, and the workbook ends with a progress check.' },
    { term: 'Printing', detail: 'Every page is A4. On A4 paper, choose “Actual size” (100%) so the writing guides keep their size. On US Letter paper, choose “Fit to page” so nothing is cut off.' },
    { term: 'On a tablet', detail: 'Open the PDF in a note-taking app that lets you write on PDFs, then practice with a stylus.' },
    { term: 'The file', detail: 'PDF · {pages} pages · {size}' },
  ],
  faqTitle: 'Frequently asked questions',
  faq: [
    { q: 'Is this Korean handwriting workbook free?', a: 'Yes. You can download the complete 83-page PDF for free.' },
    { q: 'Can complete beginners use this workbook?', a: 'Yes. It starts with how Hangul works and the basic consonants and vowels, then moves on to syllables, batchim, and short sentences.' },
    { q: 'Do I need to create an account?', a: 'No. You can download it right from this page without signing in.' },
    { q: 'What will I learn in 30 days?', a: 'You’ll practice writing Hangul letters and syllable blocks, including batchim. Then you’ll copy short everyday Korean: words and phrases about music, dramas, food, and travel, a self-introduction, a fan letter, and diary entries.' },
    { q: 'Can I print the workbook?', a: 'Yes. It’s an A4 PDF made for home printing. Print at actual size (100%) on A4 paper, or choose “Fit to page” on US Letter paper.' },
    { q: 'Can I use it on an iPad or tablet?', a: 'Yes. Open the PDF in a note-taking app that lets you write on PDFs, then write with a stylus.' },
    { q: 'Does it include English explanations?', a: 'Yes. The instructions and explanations are in English, with romanized reading aids. Romanization only approximates Korean sounds, so listen to spoken Korean as well.' },
    // The same licence as above.
    { q: 'Can I share the workbook with others?', a: 'You can freely print it for personal study and non-profit education, and hand out as many copies as your class needs at no charge. Contact us first if you’d like to use it in paid classes. Please don’t send the PDF file to others, post it online, or sell it.\n\nIf you’d like to recommend it to someone, please share the link to this page. Anyone can download the workbook for free without creating an account.' },
  ],
  relatedTitle: 'Keep going',
  related: [
    { href: '/books', label: '365 Days of Beautiful Korean Handwriting', note: '12 monthly workbooks with English explanations', lang: 'en' },
  ],
};
