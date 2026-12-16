/**
 * Interior previews shown on /free-workbook and the monthly detail pages. Each image
 * is one page of the owner's final PDF (same files and SHA-256 as the covers),
 * rendered whole at 150 dpi (1241×1754, the A4 ratio) without cropping or
 * editing. `page` is the PDF page number (the free workbook prints body
 * numbers = PDF page − 2, so its “첫 페이지” is PDF page 3, not the cover). Captions describe only what the page
 * itself shows; the day-1 facts below were extracted from the PDF text layer and
 * checked against the rendered pages (HANDOFF session 7).
 * Paid PDFs themselves never enter Git or public assets.
 */
import { freeWorkbook, issues, type Issue } from './catalog.ts';

export type Preview = {
  src: string;
  page: number;
  total: number;
  title: string;
  caption: string;
  alt: string;
  /** Pixel size when not A4 (workbooks are 1241×1754; diaries 1200×1600). */
  width?: number;
  height?: number;
  /** Which colour this page shows when an edition comes in several (diaries, DEC-075). */
  colourNote?: string;
  /** A smaller image for the viewer's thumbnail rail (defaults to src). */
  thumb?: string;
  /** Served by a gated route handler, not from public/: skip the image optimizer (it would cache the file). */
  unoptimized?: boolean;
  exactColour?: boolean;
};

export const previewSize = { width: 1241, height: 1754 } as const;

const free = (page: number, title: string, caption: string, alt: string): Preview => ({
  src: `/previews/bimoji-free-workbook-p${String(page).padStart(2, '0')}.jpg`,
  page, total: freeWorkbook.pages, title, caption, alt,
});

export const freePreviews: readonly Preview[] = [
  free(3, '교정 전 기록',
    '견본을 보지 않고 평소 필체로 ありがとう · おはよう · コーヒー · 東京 · 今日も一日お疲れさま。를 써 둡니다. 글자 모양 · 간격 · 균형을 5점 만점으로 스스로 평가해 출발점을 남깁니다.',
    '교정 전 기록 페이지(본문 1쪽): 평소 필체로 다섯 표현을 쓰는 줄 칸과 글자 모양·간격·균형 자기 평가란'),
  free(5, '기본 획 · 가로선과 세로선',
    '힘을 빼고 일정한 속도로 가로선과 세로선을 긋습니다. 진한 견본 옆의 회색 선을 따라 그은 뒤 빈칸에서 반복합니다.',
    '기본 획 연습 페이지: 가로선과 세로선 견본, 회색 따라 긋기 칸과 빈칸이 줄지어 있는 격자'),
  free(9, '히라가나 · あ〜た행',
    'あ행부터 た행까지 20자를 로마자와 함께 익힙니다. 검은 견본을 보고 회색 3칸을 따라 쓴 뒤, 중심선에 맞춰 크기를 유지하며 빈칸에 반복합니다.',
    '히라가나 연습 페이지: あ행부터 た행까지 글자별 로마자, 검은 견본, 회색 따라쓰기 3칸과 빈칸'),
  free(47, '한자와 가나의 균형 · 時間',
    '今日 · 明日 · 今週 · 朝ご飯 · 夜ご飯을 한국어 뜻, 로마자와 함께 씁니다. 한자는 조금 크게, 가나는 살짝 작게 써서 단어 전체의 중심을 맞춥니다.',
    '한자와 가나 단어 연습 페이지: 今日, 明日, 今週, 朝ご飯, 夜ご飯과 뜻, 로마자, 회색 견본, 쓰기 줄'),
  free(53, '일상 회화 문장 · 朝',
    'おはよう。よく眠れた？처럼 아침에 주고받는 문장 4개를 따라 씁니다. 문장 전체의 기준선을 유지하고 쉼표 · 마침표 뒤의 여백도 확인합니다.',
    '아침 회화 문장 연습 페이지: 문장 4개와 한국어 뜻, 로마자, 회색 따라쓰기 줄'),
  free(74, '교정 후 비교 · これからの文字',
    '바로 앞 73쪽 ‘最後の記録’에서 3쪽 ‘교정 전 기록’과 같은 다섯 표현을 다시 쓴 뒤, 이 쪽에서 3쪽의 첫 기록과 비교해 앞으로 교정할 글자를 골라 칸에 연습합니다. 가장 좋아진 점과 다음 목표를 적고, 하루를 돌아보는 표현 12개도 함께 실려 있습니다.',
    '교정 후 비교 페이지: 3쪽 교정 전 기록과 비교해 교정할 글자를 연습하는 격자, 가장 좋아진 점과 다음 목표 기입란, 振り返りと明日 표현 12개'),
];

export const freeUsage: readonly string[] = [
  '첫날에는 3쪽 ‘교정 전 기록’에 견본을 보지 말고 평소 필체로 다섯 표현을 써 두세요. 과정을 마치면 73쪽에서 같은 표현을 다시 쓰고, 74쪽에서 3쪽의 첫 기록과 비교합니다.',
  '하루 2~3쪽씩, 견본 → 따라쓰기 → 혼자 쓰기 순서로 연습하세요. 30일 중 12일은 3쪽, 18일은 2쪽을 쓰면 교정 후 비교까지 기본 과정을 마칩니다.',
  '글자 모양보다 힘을 빼고 일정하게 쓰는 습관을 먼저 익히세요.',
  '기본 과정 뒤의 일본어 일기와 주제별 자유쓰기는 추가 연습입니다. 필순 도해는 실려 있지 않으니 획순은 표준 필순 자료로 확인하세요.',
];

type Day1 = { month: number; dayTheme: string; expressions: readonly string[]; sentence: string; grammar: string | null };

/** Day 1 of each issue (PDF pages 3–5), as printed. */
const day1: readonly Day1[] = [
  { month: 1, dayTheme: "새해 인사", expressions: ["明けましておめでとうございます。", "今年もよろしくお願いします。", "素敵な一年になりますように。"], sentence: "今年は新しいことに挑戦したいです。", grammar: null },
  { month: 2, dayTheme: "늦겨울", expressions: ["外は寒いですね。", "手が冷たい。", "暖房をつけましょう。"], sentence: "寒い日は家でゆっくり過ごしたいです。", grammar: "～たい" },
  { month: 3, dayTheme: "봄의 기척", expressions: ["春らしくなってきたね。", "日差しが暖かいですね。", "そろそろ春かな。"], sentence: "少しずつ春らしくなってきました。", grammar: "～てくる" },
  { month: 4, dayTheme: "신년도와 새 출발", expressions: ["新年度が始まったね。", "少し緊張しています。", "これからよろしくお願いします。"], sentence: "新しい環境に早く慣れたいです。", grammar: "～たい" },
  { month: 5, dayTheme: "신록의 계절", expressions: ["緑がまぶしいね。", "外の空気がおいしいね。", "窓を開けてもいいですか。"], sentence: "木々の緑を見ると、心が軽くなります。", grammar: "～と" },
  { month: 6, dayTheme: "장마의 시작", expressions: ["梅雨に入ったね。", "湿度が高いですね。", "雨が続きそうだね。"], sentence: "雨が続くと、洗濯物が乾きにくくなります。", grammar: "～にくい" },
  { month: 7, dayTheme: "여름 하늘", expressions: ["空が真っ青だね。", "雲がきれいですね。", "夏らしくなったね。"], sentence: "夏空を見ると、元気が出ます。", grammar: "～と" },
  { month: 8, dayTheme: "한여름 더위", expressions: ["暑さが厳しいね。", "涼しい所に行こう。", "少し涼んでいきませんか。"], sentence: "暑い日には、休みながら歩くようにしています。", grammar: "～ようにしている" },
  { month: 9, dayTheme: "초가을", expressions: ["朝晩は涼しくなったね。", "まだ暑さが残っていますね。", "秋が待ち遠しいな。"], sentence: "秋らしい空を見ると、散歩に出たくなります。", grammar: "～らしい" },
  { month: 10, dayTheme: "가을의 깊어짐", expressions: ["朝は肌寒いね。", "木々が色づいてきましたね。", "秋が深まってきたね。"], sentence: "朝の空気が少しずつ冷たくなってきました。", grammar: "～てくる" },
  { month: 11, dayTheme: "늦가을의 아침", expressions: ["今朝は冷え込んだね。", "息が白くなるね。", "上着が必要ですね。"], sentence: "朝晩の冷え込みが厳しくなってきました。", grammar: "～てくる" },
  { month: 12, dayTheme: "겨울의 시작", expressions: ["いよいよ冬だね。", "風が冷たくなったね。", "冬の服を出しましょう。"], sentence: "朝起きるのが少しずつつらくなってきました。", grammar: "～てくる" },
];

const monthlySrc = (month: number, page: number) =>
  `/previews/bimoji-monthly-${String(month).padStart(2, '0')}-p${String(page).padStart(2, '0')}.jpg`;

export function issuePreviews(issue: Issue): Preview[] {
  const day = day1.find((entry) => entry.month === issue.month);
  if (!day) return [];
  const m = issue.month;
  const on = `${m}월 1일 ‘${day.dayTheme}’`;
  const base = { total: issue.pages };
  return [
    { ...base, src: monthlySrc(m, 2), page: 2, title: '학습 안내와 이달의 테마',
      caption: `하루 3쪽의 구성과 학습 안내, 그리고 ${issue.days}일 동안 날마다 다룰 테마를 한 쪽에 정리했습니다.`,
      alt: `${issue.shortTitle} 학습 안내 페이지: 하루 3쪽 구성 설명과 ${issue.days}일 테마 목록` },
    { ...base, src: monthlySrc(m, 3), page: 3, title: '1일차 1/3 · 단어 연습',
      caption: `${on}의 단어 5개를 후리가나 · 로마자 · 한국어 뜻과 함께 익히고, 회색 견본을 따라 쓴 뒤 빈칸에 직접 씁니다.`,
      alt: `${issue.shortTitle} ${on} 단어 연습 페이지: 단어 5개와 후리가나, 로마자, 뜻, 회색 견본 칸` },
    { ...base, src: monthlySrc(m, 4), page: 4, title: '1일차 2/3 · 일상 표현',
      caption: `「${day.expressions[0]}」 같은 일상 표현 3개를 말투와 사용 상황까지 확인하고, 따라쓰기(なぞり書き)와 직접 쓰기(自分で書く)로 연습합니다.`,
      alt: `${issue.shortTitle} ${on} 일상 표현 페이지: ${day.expressions.join(' ')} 각각의 읽기, 뜻, 말투와 따라쓰기 줄` },
    { ...base, src: monthlySrc(m, 5), page: 5, title: '1일차 3/3 · 응용 문장과 자유 작문',
      caption: `응용 문장 한 개(「${day.sentence}」)${day.grammar ? `와 오늘의 문법 ${day.grammar}를` : '를'} 확인하고 두 번 따라 쓴 뒤, 今日のひとこと 칸에 나만의 문장 1~3개를 적습니다. 크기 · 간격 · 견본 없이 쓰기 체크 칸으로 스스로 점검합니다.`,
      alt: `${issue.shortTitle} ${on} 응용 문장 페이지: ${day.sentence}${day.grammar ? `, 오늘의 문법 ${day.grammar}` : ''}, 따라쓰기 줄과 자유 작문 칸` },
  ];
}

export const issueUsage: readonly string[] = [
  '하루 3쪽을 단어 → 일상 표현 → 응용 문장 순서로 씁니다. 각 쪽의 날짜 칸에 쓴 날을 적어 두세요.',
  '한자 위 후리가나와 로마자, 한국어 뜻으로 읽기를 먼저 확인한 뒤 회색 견본을 따라 쓰고 빈칸에 직접 씁니다.',
  '마지막 쪽의 今日のひとこと 칸에 그날 배운 표현으로 나만의 문장을 적고, 체크 칸으로 크기와 간격을 점검합니다.',
  'A4 PDF라 종이에 인쇄하거나 태블릿에 펼쳐 쓸 수 있습니다.',
];

/** Every preview image path, for asset checks. */
export const allPreviewSources = [...freePreviews, ...issues.flatMap(issuePreviews)].map((preview) => preview.src);
