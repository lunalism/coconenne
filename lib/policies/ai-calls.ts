// The privacy clause for the telephone assistant, kept apart from the texts that go public with the move. Pure data and one function.
//
// It belongs in a privacy version of its own, published before the assistant's number is shown on the real site. What the account
// settings and a written answer of the telephone company have to settle is marked “확인 중 / To be confirmed / 確認中”: neither Studio
// nor the database publishes a text with such a mark (CN_POLICY_UNSETTLED), so it cannot go public half finished.
import type { Clause, PolicyLocale, PolicyText } from './types.ts';

export const aiCallsId = 'ai-calls';
export const aiCalls: Record<PolicyLocale, Clause> = {
  ko: { id: aiCallsId, title: 'AI 전화상담', body: [
    'AI 상담 번호로 전화하면 사람이 아니라 AI 상담원이 답하고, 통화는 녹음됩니다. 통화를 시작할 때 이 사실을 다시 알려 드립니다. 녹음을 원하지 않으면 전화를 끊고 이메일로 문의해 주세요. 이메일로도 똑같이 도와드립니다.',
    { label: 'AI 전화상담에서 처리하는 정보', head: ['구분', '내용'], rows: [
      ['처리하는 정보', '전화번호, 통화 시각과 통화시간, 녹음된 음성. 음성을 글로 옮긴 기록과 요약: 확인 중'],
      ['목적', '상품과 이용 방법 안내, 문의 내용 확인'],
      ['처리 근거', '확인 중'],
      ['맡긴 회사', '확인 중: 전화와 AI 상담을 제공하는 회사의 이름과 위탁 계약'],
      ['보유 기간', '확인 중: 녹음, 글로 옮긴 기록, 통화 기록 각각의 기간'],
      ['국외 이전', '확인 중: 받는 회사, 국가, 항목, 시기와 방법, 보유 기간'],
      ['AI 학습에 쓰는지', '확인 중'],
    ] },
    'AI 상담원은 주문 조회, 결제, 환불, 본인 확인을 하지 않습니다. 이름, 주소, 카드 번호 같은 개인정보와 결제정보는 말씀하지 마세요.',
    'AI 상담원은 정확한 안내를 위해 통화 중에 상품, 가격, 정책처럼 이 사이트에 공개된 정보를 조회합니다. 이때 찾는 상품을 가리키는 말만 사이트로 보내도록 되어 있습니다. 전화 서비스가 조회 요청에 전화번호를 함께 붙여 보내더라도 이 사이트는 전화번호와 통화 내용을 읽거나 저장하지 않습니다.',
    '녹음을 듣거나 지우고 싶으면 전화한 번호와 시각을 적어 아래 문의처의 이메일로 요청해 주세요.'] },
  en: { id: aiCallsId, title: 'Calls to the AI assistant', body: [
    'When you call the AI assistant’s number, an AI answers, not a person, and the call is recorded. You’re told this again when the call starts. If you don’t want to be recorded, please hang up and email us. We’ll help you in the same way.',
    { label: 'Data in calls to the AI assistant', head: ['Item', 'Details'], rows: [
      ['Data', 'Phone number, time and length of the call, recorded voice. Transcript and summary: to be confirmed'],
      ['Purpose', 'Answering questions about products and how to use them, checking what was asked'],
      ['Legal basis', 'To be confirmed'],
      ['Company that processes it for us', 'To be confirmed: name of the company that provides the calls and the AI, and our contract with it'],
      ['Kept for', 'To be confirmed: the period for recordings, transcripts and call records'],
      ['Transfers outside Korea', 'To be confirmed: recipient, country, data, time and method, period'],
      ['Use for AI training', 'To be confirmed'],
    ] },
    'The assistant doesn’t look up orders, take payments, give refunds or check who you are. Please don’t share personal or payment details, such as your name, address or card number.',
    'To answer correctly, the assistant looks up information that is public on this site during the call, such as products, prices and policies. It is set up to send only the words that name the product. The phone service may attach your phone number to that request; this site doesn’t read or keep the number or anything said in the call.',
    'To hear or delete a recording, email the contact below with the number you called from and the time of the call.'] },
  ja: { id: aiCallsId, title: 'AI電話サポート', body: [
    'AI電話サポートの番号に電話すると、人ではなくAIが応答し、通話は録音されます。このことは、通話の始めにもう一度お知らせします。録音を希望されない場合は、電話を切ってメールでお問い合わせください。メールでも同じようにご対応します。',
    { label: 'AI電話サポートで扱う情報', head: ['区分', '内容'], rows: [
      ['扱う情報', '電話番号、通話の日時と長さ、録音された音声。文字に起こした記録と要約：確認中'],
      ['目的', '商品と使い方のご案内、お問い合わせ内容の確認'],
      ['法的根拠', '確認中'],
      ['委託先', '確認中：電話とAIを提供する会社の名称と委託契約'],
      ['保管期間', '確認中：録音、文字に起こした記録、通話記録それぞれの期間'],
      ['国外への移転', '確認中：受け取る会社、国、項目、時期と方法、保管期間'],
      ['AIの学習への利用', '確認中'],
    ] },
    'AIは、ご注文の照会、お支払い、返金、ご本人の確認を行いません。お名前、ご住所、カード番号などの個人情報やお支払い情報は話さないでください。',
    'AIは、正しくご案内するために、商品、価格、ポリシーなど、このサイトで公開している情報を通話中に照会します。その際は、商品を示す言葉だけをサイトに送るように設定しています。電話サービスが照会に電話番号を付けて送る場合がありますが、このサイトは電話番号や通話の内容を読み取ったり保存したりしません。',
    '録音の確認や削除を希望される場合は、電話をかけた番号と日時を書いて、下記の窓口にメールでご連絡ください。'] },
};

/** A privacy text with the clause, before the security clause. Unchanged when it is already there. */
export const withAiCalls = (text: PolicyText, locale: PolicyLocale): PolicyText => {
  if (text.clauses.some(({ id }) => id === aiCallsId)) return text;
  const at = text.clauses.findIndex(({ id }) => id === 'security'), before = at < 0 ? text.clauses.length : at;
  return { ...text, clauses: [...text.clauses.slice(0, before), aiCalls[locale], ...text.clauses.slice(before)] };
};
