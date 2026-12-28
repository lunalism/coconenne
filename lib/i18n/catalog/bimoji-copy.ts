// English and Japanese translations of the reviewed Korean catalog copy (lib/catalog.ts, lib/previews.ts) for the
// en/ja storefronts. They present the same products as the Korean storefront: the same PDFs, covers, previews and
// facts. Only the wording is translated; facts are unchanged, and every count is derived from the issue data.
// The workbooks are explained in Korean, so “Korean meanings” stays a fact about the files. Japanese printed in
// the books (expressions, sentences, grammar, page labels) is kept exactly as printed.
// Pending owner review.
// Pure module (relative imports, no React/Next) so it can run under node --test.
import { freeWorkbook, type Issue } from '../../catalog.ts';
import { freePreviews as koFreePreviews, issuePreviews as koIssuePreviews, type Preview } from '../../previews.ts';

export type BimojiLocale = 'en' | 'ja';

export type BimojiLocaleCopy = {
  seriesTitle: string;
  issueTitle: (issue: Issue) => string;
  issueShort: (issue: Issue) => string;
  /** Translation of issue.theme; in ja, themes printed in Japanese (August–December) are kept verbatim. */
  theme: (issue: Issue) => { text: string; lang: 'en' | 'ja' };
  /** Mentions the printed cover title 365日の美文字習慣 N月号. */
  coverAlt: (issue: Issue) => string;
  summary: string;
  facts: (issue: Issue) => readonly string[];
  /** Same src/page/total and order as the Korean previews; only title, caption and alt are translated. */
  previews: (issue: Issue) => Preview[];
  usage: readonly string[];
  free: { title: string; label: string; coverAlt: string; plan: string; steps: string; topics: readonly string[] };
  freePreviews: readonly Preview[];
  freeUsage: readonly string[];
};

type Text = Pick<Preview, 'title' | 'caption' | 'alt'>;

/**
 * Day 1 of each issue as printed (PDF pages 3–5), mirroring the day-1 data in lib/previews.ts, with the Korean
 * day theme translated. The printed Japanese must stay identical to lib/previews.ts.
 */
type Day1 = {
  dayTheme: Record<BimojiLocale, string>;
  expressions: readonly string[];
  sentence: string;
  grammar: string | null;
};

const day1: Record<number, Day1> = {
  1: { dayTheme: { en: 'New Year greetings', ja: '新年のあいさつ' }, expressions: ['明けましておめでとうございます。', '今年もよろしくお願いします。', '素敵な一年になりますように。'], sentence: '今年は新しいことに挑戦したいです。', grammar: null },
  2: { dayTheme: { en: 'Late winter', ja: '冬の終わり' }, expressions: ['外は寒いですね。', '手が冷たい。', '暖房をつけましょう。'], sentence: '寒い日は家でゆっくり過ごしたいです。', grammar: '～たい' },
  3: { dayTheme: { en: 'Signs of spring', ja: '春の気配' }, expressions: ['春らしくなってきたね。', '日差しが暖かいですね。', 'そろそろ春かな。'], sentence: '少しずつ春らしくなってきました。', grammar: '～てくる' },
  4: { dayTheme: { en: 'A new school and work year, a fresh start', ja: '新年度と新しいスタート' }, expressions: ['新年度が始まったね。', '少し緊張しています。', 'これからよろしくお願いします。'], sentence: '新しい環境に早く慣れたいです。', grammar: '～たい' },
  5: { dayTheme: { en: 'The season of fresh greenery', ja: '新緑の季節' }, expressions: ['緑がまぶしいね。', '外の空気がおいしいね。', '窓を開けてもいいですか。'], sentence: '木々の緑を見ると、心が軽くなります。', grammar: '～と' },
  6: { dayTheme: { en: 'The rainy season begins', ja: '梅雨入り' }, expressions: ['梅雨に入ったね。', '湿度が高いですね。', '雨が続きそうだね。'], sentence: '雨が続くと、洗濯物が乾きにくくなります。', grammar: '～にくい' },
  7: { dayTheme: { en: 'Summer skies', ja: '夏空' }, expressions: ['空が真っ青だね。', '雲がきれいですね。', '夏らしくなったね。'], sentence: '夏空を見ると、元気が出ます。', grammar: '～と' },
  8: { dayTheme: { en: 'Midsummer heat', ja: '真夏の暑さ' }, expressions: ['暑さが厳しいね。', '涼しい所に行こう。', '少し涼んでいきませんか。'], sentence: '暑い日には、休みながら歩くようにしています。', grammar: '～ようにしている' },
  9: { dayTheme: { en: 'Early autumn', ja: '初秋' }, expressions: ['朝晩は涼しくなったね。', 'まだ暑さが残っていますね。', '秋が待ち遠しいな。'], sentence: '秋らしい空を見ると、散歩に出たくなります。', grammar: '～らしい' },
  10: { dayTheme: { en: 'Autumn deepens', ja: '秋の深まり' }, expressions: ['朝は肌寒いね。', '木々が色づいてきましたね。', '秋が深まってきたね。'], sentence: '朝の空気が少しずつ冷たくなってきました。', grammar: '～てくる' },
  11: { dayTheme: { en: 'A late-autumn morning', ja: '晩秋の朝' }, expressions: ['今朝は冷え込んだね。', '息が白くなるね。', '上着が必要ですね。'], sentence: '朝晩の冷え込みが厳しくなってきました。', grammar: '～てくる' },
  12: { dayTheme: { en: 'The start of winter', ja: '冬の始まり' }, expressions: ['いよいよ冬だね。', '風が冷たくなったね。', '冬の服を出しましょう。'], sentence: '朝起きるのが少しずつつらくなってきました。', grammar: '～てくる' },
};

/** Translations of the Korean themes printed on page 2 (January–July); August–December are printed in Japanese. */
const themes: Record<number, Record<BimojiLocale, string>> = {
  1: { en: 'New Year and everyday greetings', ja: '新年と日常のあいさつ' },
  2: { en: 'Late winter and warm feelings', ja: '冬の終わりと温かな気持ち' },
  3: { en: 'The start of spring and warm feelings', ja: '春の始まりと温かな気持ち' },
  4: { en: 'Cherry blossoms, new routines and time together', ja: '桜と新しい日常、ともに過ごす気持ち' },
  5: { en: 'Fresh greenery, travel and holidays together', ja: '新緑と旅、みんなで過ごす休日' },
  6: { en: 'Rainy season, hydrangeas and healthy days', ja: '梅雨とあじさい、健やかに過ごす毎日' },
  7: { en: 'Summer skies and Tanabata', ja: '夏空と七夕' },
  8: { en: 'Summer festivals and fireworks', ja: '夏祭りと花火' },
  9: { en: 'The arrival of autumn', ja: '秋の訪れ' },
  10: { en: 'The season of autumn leaves', ja: '紅葉の季節' },
  11: { en: 'Deepening autumn', ja: '深まる秋' },
  12: { en: 'Winter lights and Christmas', ja: '冬の灯りとクリスマス' },
};

const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const enMonth = (issue: Issue) => enMonths[issue.month - 1];
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Keeps every Korean preview (src, page, total, size, order) and replaces only its wording. */
const translate = (previews: readonly Preview[], text: Record<number, Text>): Preview[] =>
  previews.map((preview) => ({ ...preview, ...text[preview.page] }));

const enSeries = '365 Days of Beautiful Japanese Handwriting';
const jaSeries = '365日の美文字習慣';
const printedCover = (issue: Issue) => `${jaSeries} ${issue.month}月号`;

const enIssuePreviews = (issue: Issue): Preview[] => {
  const day = day1[issue.month];
  if (!day) return [];
  const short = `${enMonth(issue)} issue`;
  const on = `1 ${enMonth(issue)}, ‘${day.dayTheme.en}’`;
  return translate(koIssuePreviews(issue), {
    2: {
      title: 'Study guide and this month’s themes',
      caption: `How the three daily pages work, with study notes and the theme for each of the ${issue.days} days, all on one page.`,
      alt: `${short} study guide page: how the three daily pages work and a list of the ${issue.days} daily themes`,
    },
    3: {
      title: 'Day 1 (1/3) · Words',
      caption: `Five words for ${on}, each with furigana, romaji and its Korean meaning. Trace the grey model, then write each word yourself in the blank boxes.`,
      alt: `${short}, ${on} word practice page: five words with furigana, romaji, Korean meanings and grey model boxes`,
    },
    4: {
      title: 'Day 1 (2/3) · Everyday expressions',
      caption: `Three everyday expressions such as 「${day.expressions[0]}」, with notes on tone and when to use them. Practise by tracing (なぞり書き) and writing on your own (自分で書く).`,
      alt: `${short}, ${on} everyday expressions page: ${day.expressions.join(' ')}, each with its reading, Korean meaning, tone and tracing lines`,
    },
    5: {
      title: 'Day 1 (3/3) · Applied sentence and free writing',
      caption: `Check one applied sentence (「${day.sentence}」)${day.grammar ? ` and the grammar of the day (${day.grammar})` : ''}, trace the sentence twice, then write one to three sentences of your own in the 今日のひとこと (‘today’s note’) box. Tick boxes for size, spacing and writing without the model help you check your own work.`,
      alt: `${short}, ${on} applied sentence page: ${day.sentence}${day.grammar ? `, grammar of the day ${day.grammar}` : ''}, tracing lines and a box for free writing`,
    },
  });
};

const jaIssuePreviews = (issue: Issue): Preview[] => {
  const day = day1[issue.month];
  if (!day) return [];
  const short = `${issue.month}月号`;
  const on = `${issue.month}月1日「${day.dayTheme.ja}」`;
  return translate(koIssuePreviews(issue), {
    2: {
      title: '学習ガイドと今月のテーマ',
      caption: `1日3ページの構成と学習のポイント、${issue.days}日間それぞれのテーマを1ページにまとめています。`,
      alt: `${short}の学習ガイドページ：1日3ページの構成説明と${issue.days}日分のテーマ一覧`,
    },
    3: {
      title: '1日目 1/3・単語練習',
      caption: `${on}の単語5つを、ふりがな・ローマ字・韓国語の意味とあわせて確認し、グレーのお手本をなぞってから空欄に自分で書きます。`,
      alt: `${short} ${on}の単語練習ページ：単語5つとふりがな、ローマ字、韓国語の意味、グレーのお手本の枠`,
    },
    4: {
      title: '1日目 2/3・日常表現',
      caption: `「${day.expressions[0]}」などの日常表現3つを、話し方のニュアンスや使う場面まで確認し、なぞり書きと自分で書く欄で練習します。`,
      alt: `${short} ${on}の日常表現ページ：${day.expressions.join(' ')} それぞれの読み、韓国語の意味、話し方のニュアンスとなぞり書きの行`,
    },
    5: {
      title: '1日目 3/3・応用文と自由作文',
      caption: `応用文1つ（「${day.sentence}」）${day.grammar ? `と今日の文法（${day.grammar}）` : ''}を確認して2回なぞり書きし、「今日のひとこと」欄に自分の文を1〜3つ書きます。大きさ・間隔・お手本なしで書けたかを、チェック欄で自分で確かめます。`,
      alt: `${short} ${on}の応用文ページ：${day.sentence}${day.grammar ? `、今日の文法 ${day.grammar}` : ''}、なぞり書きの行と自由作文欄`,
    },
  });
};

export const bimojiCopy: Record<BimojiLocale, BimojiLocaleCopy> = {
  en: {
    seriesTitle: enSeries,
    issueTitle: (issue) => `${enSeries} — ${enMonth(issue)}`,
    issueShort: enMonth,
    theme: (issue) => ({ text: themes[issue.month]?.en ?? issue.theme, lang: 'en' }),
    coverAlt: (issue) => `Cover of ${enSeries} — ${enMonth(issue)} issue (printed cover title ${printedCover(issue)})`,
    summary: 'A monthly Japanese handwriting workbook: three pages a day of five words, three everyday expressions and one applied sentence, which you trace from a grey model and then write on your own. Kanji come with furigana, alongside romaji and Korean meanings.',
    facts: (issue) => [
      `A4 PDF · ${plural(issue.pages, 'page', 'pages')} (${plural(issue.practicePages, 'practice page', 'practice pages')})`,
      `${issue.days}-day course · 3 pages a day`,
      [
        plural(issue.words, 'word', 'words'),
        plural(issue.expressions, 'everyday expression', 'everyday expressions'),
        plural(issue.sentences, 'applied sentence', 'applied sentences'),
        ...(issue.grammar ? ['Grammar of the day'] : []),
      ].join(' · '),
    ],
    previews: enIssuePreviews,
    usage: [
      'Each day has three pages: words, then everyday expressions, then an applied sentence. Write the date in the box on each page.',
      'First check the reading with the furigana above the kanji, the romaji and the Korean meaning, then trace the grey model and write in the blank boxes yourself.',
      'In the 今日のひとこと (‘today’s note’) box on the day’s last page, write sentences of your own using what you learnt that day, and use the tick boxes to check size and spacing.',
      'It is an A4 PDF, so you can print it on paper or write on it on a tablet.',
    ],
    free: {
      title: 'One Page a Day: Japanese Handwriting Practice',
      label: 'Free handwriting practice workbook',
      coverAlt: `Cover of One Page a Day: Japanese Handwriting Practice (printed cover title ${freeWorkbook.printedTitle})`,
      plan: '30-day course · 2–3 pages a day',
      steps: 'Model → trace → write on your own',
      topics: [
        'Before: a record of your handwriting',
        'Basic strokes',
        'The 46 basic hiragana and katakana',
        'Voiced, semi-voiced and contracted sounds',
        'Focused practice on look-alike characters',
        'Everyday words',
        'Common kanji',
        'Balancing kanji and kana',
        'Everyday conversation',
        'Copying evocative sentences',
        'Horizontal and vertical writing',
        'Handwritten letters and message cards',
        'After: comparing your handwriting',
      ],
    },
    freePreviews: translate(koFreePreviews, {
      3: {
        title: 'Before: a record of your handwriting',
        caption: 'Without looking at a model, write ありがとう · おはよう · コーヒー · 東京 · 今日も一日お疲れさま。 in your usual hand. Rate your letter shapes, spacing and balance out of 5 to record where you are starting from.',
        alt: 'Before-practice record page (body page 1): lines for writing five expressions in your usual hand, and a self-assessment of letter shape, spacing and balance',
      },
      5: {
        title: 'Basic strokes · Horizontal and vertical lines',
        caption: 'Draw horizontal and vertical lines at a steady pace, with a relaxed hand. Trace the grey lines beside the dark model, then repeat in the blank boxes.',
        alt: 'Basic stroke practice page: a grid of horizontal and vertical line models, grey lines to trace and blank boxes',
      },
      9: {
        title: 'Hiragana · あ to た rows',
        caption: 'Learn the 20 characters from the あ row to the た row, each with its romaji. Look at the black model, trace the three grey boxes, then keep writing in the blank boxes at an even size, centred on the guide line.',
        alt: 'Hiragana practice page: each character from the あ row to the た row with its romaji, a black model, three grey boxes to trace and blank boxes',
      },
      47: {
        title: 'Balancing kanji and kana · 時間 (time)',
        caption: 'Write 今日 · 明日 · 今週 · 朝ご飯 · 夜ご飯 alongside their Korean meanings and romaji. Make the kanji a little larger and the kana slightly smaller so that each word is centred as a whole.',
        alt: 'Kanji and kana word practice page: 今日, 明日, 今週, 朝ご飯 and 夜ご飯 with Korean meanings, romaji, grey models and writing lines',
      },
      53: {
        title: 'Everyday conversation · 朝 (morning)',
        caption: 'Trace four sentences you might exchange in the morning, such as おはよう。よく眠れた？ Keep each sentence on a steady baseline and check the space after commas and full stops.',
        alt: 'Morning conversation practice page: four sentences with Korean meanings, romaji and grey tracing lines',
      },
      74: {
        title: 'After: comparing · これからの文字 (your handwriting from here)',
        caption: 'On page 73, 最後の記録 (‘final record’), you write the same five expressions as in the page 3 before-practice record. On this page, compare them with that first record, choose the characters you still want to improve and practise them in the boxes. Note your biggest improvement and your next goal; the page also has 12 expressions for looking back on the day.',
        alt: 'After-practice comparison page: a grid for practising characters chosen by comparing with the page 3 before-practice record, spaces for your biggest improvement and next goal, and 12 振り返りと明日 (looking back and tomorrow) expressions',
      },
    }),
    freeUsage: [
      'On day one, write the five expressions in your usual hand in the page 3 before-practice record, without looking at the models. When you finish the course, write the same expressions again on page 73 and compare them with your first record on page 74.',
      'Practise two or three pages a day, in order: model → trace → write on your own. Over the 30 days, 12 days of three pages and 18 days of two pages take you through the core course, up to the after-practice comparison.',
      'Before worrying about letter shapes, get used to writing with a relaxed hand at a steady pace.',
      'The Japanese diary and free writing by topic after the core course are extra practice. Stroke-order diagrams are not included, so check stroke order against a standard reference.',
    ],
  },
  ja: {
    seriesTitle: jaSeries,
    issueTitle: (issue) => `${jaSeries} ${issue.month}月号`,
    issueShort: (issue) => `${issue.month}月号`,
    theme: (issue) => ({ text: issue.themeLang === 'ja' ? issue.theme : themes[issue.month]?.ja ?? issue.theme, lang: 'ja' }),
    coverAlt: (issue) => `${printedCover(issue)}の表紙`,
    summary: '1日3ページで、単語5つ・日常表現3つ・応用文1つをグレーのお手本でなぞってから自分で書く、月刊の日本語手書き練習帳です。漢字にはふりがなを付け、ローマ字と韓国語の意味も載せています。',
    facts: (issue) => [
      `A4 PDF・全${issue.pages}ページ（練習ページ${issue.practicePages}ページ）`,
      `${issue.days}日間のコース・1日3ページ`,
      [
        `単語${issue.words}語`,
        `日常表現${issue.expressions}個`,
        `応用文${issue.sentences}文`,
        ...(issue.grammar ? ['今日の文法'] : []),
      ].join('・'),
    ],
    previews: jaIssuePreviews,
    usage: [
      '1日3ページを、単語 → 日常表現 → 応用文の順に書きます。各ページの日付欄に、書いた日を記入しておきましょう。',
      '漢字の上のふりがなとローマ字、韓国語の意味で読み方を先に確かめてから、グレーのお手本をなぞり、空欄に自分で書きます。',
      'その日の最後のページの「今日のひとこと」欄に、学んだ表現を使って自分の文を書き、チェック欄で大きさと間隔を確かめます。',
      'A4サイズのPDFなので、紙に印刷しても、タブレットに表示して書き込んでも使えます。',
    ],
    free: {
      title: freeWorkbook.printedTitle,
      label: '無料の手書き練習ワークブック',
      coverAlt: `${freeWorkbook.printedTitle}の表紙`,
      plan: '30日間のコース・1日2〜3ページ',
      steps: 'お手本 → なぞり書き → 自分で書く',
      topics: [
        '練習前の記録',
        '基本の線',
        'ひらがな・カタカナ 基本の46字',
        '濁音・半濁音・拗音',
        '似ている文字の集中練習',
        '日常の単語',
        'よく使う漢字',
        '漢字とかなのバランス',
        '日常会話の文',
        '心に響く文の書き写し',
        '横書きと縦書き',
        '手紙とメッセージカード',
        '練習後の比較',
      ],
    },
    freePreviews: translate(koFreePreviews, {
      3: {
        title: '練習前の記録',
        caption: 'お手本を見ずに、ふだんの字で「ありがとう」「おはよう」「コーヒー」「東京」「今日も一日お疲れさま。」を書いておきます。字の形・間隔・バランスを5点満点で自己評価し、スタート地点を記録します。',
        alt: '練習前の記録ページ（本文1ページ）：ふだんの字で5つの言葉を書く罫線と、字の形・間隔・バランスの自己評価欄',
      },
      5: {
        title: '基本の線・横線と縦線',
        caption: '力を抜いて、一定の速さで横線と縦線を引きます。濃いお手本の横にあるグレーの線をなぞってから、空欄で繰り返します。',
        alt: '基本の線の練習ページ：横線と縦線のお手本、グレーのなぞり線と空欄が並ぶマス目',
      },
      9: {
        title: 'ひらがな・あ行〜た行',
        caption: 'あ行からた行までの20字を、ローマ字とあわせて練習します。黒いお手本を見てグレーの3マスをなぞり、中心線に合わせて大きさをそろえながら空欄で繰り返します。',
        alt: 'ひらがなの練習ページ：あ行からた行までの各文字とローマ字、黒いお手本、グレーのなぞり3マスと空欄',
      },
      47: {
        title: '漢字とかなのバランス・時間',
        caption: '「今日」「明日」「今週」「朝ご飯」「夜ご飯」を、韓国語の意味・ローマ字とあわせて書きます。漢字は少し大きく、かなはやや小さく書いて、言葉全体の中心をそろえます。',
        alt: '漢字とかなの単語練習ページ：今日、明日、今週、朝ご飯、夜ご飯と韓国語の意味、ローマ字、グレーのお手本、書き込み行',
      },
      53: {
        title: '日常会話の文・朝',
        caption: '「おはよう。よく眠れた？」のような、朝に交わす会話文を4つなぞり書きします。文全体の基準線を保ち、読点・句点のあとの余白も確かめます。',
        alt: '朝の会話文の練習ページ：4つの会話文と韓国語の意味、ローマ字、グレーのなぞり書き行',
      },
      74: {
        title: '練習後の比較・これからの文字',
        caption: '直前の73ページ「最後の記録」で、3ページ「練習前の記録」と同じ5つの言葉をもう一度書きます。このページでは3ページの最初の記録と見比べ、これから直したい字を選んで枠で練習します。いちばん良くなった点と次の目標を書き込む欄があり、一日を振り返る12の表現も載っています。',
        alt: '練習後の比較ページ：3ページの練習前の記録と見比べて直したい字を練習するマス目、いちばん良くなった点と次の目標の記入欄、「振り返りと明日」の12の表現',
      },
    }),
    freeUsage: [
      '初日は、3ページの「練習前の記録」に、お手本を見ずにふだんの字で5つの言葉を書いておきましょう。コースを終えたら73ページで同じ言葉をもう一度書き、74ページで3ページの最初の記録と見比べます。',
      '1日2〜3ページずつ、お手本 → なぞり書き → 自分で書くの順に練習しましょう。30日間のうち12日は3ページ、18日は2ページ書けば、練習後の比較までの基本コースを終えられます。',
      '字の形よりも先に、力を抜いて一定の速さで書く習慣を身につけましょう。',
      '基本コースのあとの日本語日記とテーマ別の自由書きは、追加の練習です。筆順の図解は載っていないため、書き順は標準的な筆順の資料で確かめてください。',
    ],
  },
};
