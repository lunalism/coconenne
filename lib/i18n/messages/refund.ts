// Refund request and refund status on the customer's order page, in each storefront language (migration 16, DEC-099).
// Pure module (relative imports) for node --test.
//
// Korean is what customers see today: the order and library pages are Korean-only (lib/i18n/config.ts
// koreanOnlySections). The English wording is ready for the English order page; the Japanese wording is a draft that
// needs its own review before any Japanese order page exists. Nothing here decides anything: the database does.
import { refundReasonLabel, refundStateLabel, refundStateText, type RefundReason, type RefundState } from '../../commerce/refunds.ts';
import type { Locale } from '../config.ts';

export type RefundCopy = {
  intl: string;
  state: Record<RefundState, string>;
  stateText: Record<RefundState, string>;
  reason: Record<RefundReason, string>;
  /** The order's own status, named apart from the progress of the refund. */
  orderInfo: string; orderStatusLabel: string; orderStatus: { refund_requested: string; refunded: string };
  progress: string;
  requestedAt: string; note: string; approvedAt: string; rejection: string; amount: string; amountDue: string; transferredAt: string;
  earlier: (count: number) => string;
  formTitle: string; reasonField: string; restricted: string; noteField: string; optional: (max: number) => string;
  placeholder: Record<RefundReason, string>;
  /** Two sentences before the request, and the detail behind them. */
  pause: string; pauseAfter: string; outcome: (amount: string) => string;
  detailTitle: string; detail: string[];
  confirm: string; submit: string; pending: string;
  errors: Record<'CN_CHANGE_OF_MIND_RESTRICTED' | 'CN_REFUND_CONFIRM_REQUIRED' | 'CN_REFUND_NOTE_INVALID' | 'CN_REFUND_STATE', string>;
};

const ko: RefundCopy = {
  intl: 'ko-KR',
  state: refundStateLabel, stateText: refundStateText, reason: refundReasonLabel,
  orderInfo: '주문 정보', orderStatusLabel: '주문 상태', orderStatus: { refund_requested: '환불 처리 중', refunded: '환불된 주문' },
  progress: '환불 진행 상태',
  requestedAt: '요청', note: '남긴 설명', approvedAt: '승인', rejection: '거절 사유', amount: '환불 금액', amountDue: '환불 예정 금액', transferredAt: '송금 시각',
  earlier: (count) => `이전 요청 ${count}건`,
  formTitle: '환불 및 구제 요청', reasonField: '사유',
  restricted: '전체 파일 수신이 확인된 주문이라 단순 변심 사유는 선택할 수 없습니다.',
  noteField: '설명', optional: (max) => `(선택, ${max}자 이내)`,
  placeholder: {
    change: '남기고 싶은 말이 있으면 적어 주세요. 비워 두셔도 됩니다.',
    remedy: '사용한 기기, 열리지 않는 페이지, 안내와 다른 부분을 적어 주시면 확인이 빨라집니다.',
  },
  pause: '요청하면 이 주문의 새 다운로드가 중지', pauseAfter: '됩니다.',
  outcome: (amount) => `승인되면 결제하신 금액 전액(${amount})을 송금해 드리고, 거절되면 다시 받을 수 있습니다.`,
  detailTitle: '자세한 안내',
  detail: ['결과는 이 화면에 표시됩니다.', '이미 시작된 다운로드는 끝까지 진행되지만 수신 확인으로 기록되지 않습니다.', '승인과 송금은 따로 진행됩니다. 실제로 송금한 뒤에 ‘환불 완료’로 바뀝니다.'],
  confirm: '위 내용을 확인했고 환불을 요청합니다.', submit: '환불 요청하기', pending: '요청하는 중…',
  errors: {
    CN_CHANGE_OF_MIND_RESTRICTED: '전체 파일 수신이 확인되어 단순 변심 환불은 제한됩니다. 파일이나 상품에 문제가 있다면 ‘안내와 다르거나 정상 제공되지 않음’을 선택해 주세요.',
    CN_REFUND_CONFIRM_REQUIRED: '요청 전 안내를 확인하고 체크해 주세요. 아직 요청되지 않았습니다.',
    CN_REFUND_NOTE_INVALID: '설명은 500자 이내로 적어 주세요. 아직 요청되지 않았습니다.',
    CN_REFUND_STATE: '그 사이 이 요청의 상태가 바뀌었습니다. 화면을 새로 고쳐 확인해 주세요.',
  },
};

const en: RefundCopy = {
  intl: 'en-US',
  state: { requested: 'Refund requested', reviewing: 'Refund under review', approved: 'Refund approved, transfer pending', completed: 'Refund complete', rejected: 'Refund request declined' },
  stateText: {
    requested: 'We’ve received your request. We’ll check your order and download record, then post the outcome here. New downloads for this order are paused in the meantime.',
    reviewing: 'We’re reviewing your request. New downloads for this order are paused in the meantime.',
    approved: 'Your refund is approved. The money hasn’t been sent yet. This page will say “Refund complete” once we’ve made the bank transfer. We’ll contact you separately to confirm the account to use.',
    completed: 'We’ve transferred your refund. The files in this order can no longer be downloaded. Your order and download record stay here.',
    rejected: 'We couldn’t accept this request. You can download the files in this order again.',
  },
  reason: { change: 'I changed my mind', remedy: 'Not as described, or not delivered properly' },
  orderInfo: 'Order information', orderStatusLabel: 'Order status', orderStatus: { refund_requested: 'Refund in progress', refunded: 'Refunded order' },
  progress: 'Refund progress',
  requestedAt: 'Requested', note: 'Your note', approvedAt: 'Approved', rejection: 'Reason', amount: 'Refund amount', amountDue: 'Amount to be refunded', transferredAt: 'Transferred',
  earlier: (count) => (count === 1 ? '1 earlier request' : `${count} earlier requests`),
  formTitle: 'Refund or remedy request', reasonField: 'Reason',
  restricted: 'We’ve confirmed that the complete file reached you, so a change of mind can’t be selected.',
  noteField: 'Details', optional: (max) => `(optional, up to ${max} characters)`,
  placeholder: {
    change: 'Anything you’d like to tell us. You can leave this blank.',
    remedy: 'Tell us your device, any page that won’t open, or what differs from the description.',
  },
  pause: 'Requesting a refund pauses new downloads for this order', pauseAfter: '.',
  outcome: (amount) => `If it’s approved, we’ll transfer the full amount you paid (${amount}). If it’s declined, you can download again.`,
  detailTitle: 'More details',
  detail: ['The outcome appears on this page.', 'A download that has already started can finish, but it won’t be recorded as received.', 'Approval and the transfer are separate steps. The status changes to “Refund complete” only after the money is sent.'],
  confirm: 'I’ve read this and want to request a refund.', submit: 'Request a refund', pending: 'Sending your request…',
  errors: {
    CN_CHANGE_OF_MIND_RESTRICTED: 'We’ve confirmed that the complete file reached you, so refunds for a change of mind no longer apply. If something is wrong with the file, choose “Not as described, or not delivered properly”.',
    CN_REFUND_CONFIRM_REQUIRED: 'Please read the notice and tick the box first. Nothing has been requested yet.',
    CN_REFUND_NOTE_INVALID: 'Please keep the details to 500 characters. Nothing has been requested yet.',
    CN_REFUND_STATE: 'This request has changed in the meantime. Please reload the page to see its current status.',
  },
};

// Draft: not reviewed, and shown nowhere on the public site.
const ja: RefundCopy = {
  intl: 'ja-JP',
  state: { requested: '返金リクエスト受付', reviewing: '返金を確認中', approved: '返金承認・送金待ち', completed: '返金完了', rejected: '返金リクエスト不承認' },
  stateText: {
    requested: 'リクエストを受け付けました。ご注文とファイルの受信記録を確認し、結果をこのページでお知らせします。確認中は、このご注文の新しいダウンロードを停止します。',
    reviewing: 'リクエストを確認しています。確認中は、このご注文の新しいダウンロードを停止します。',
    approved: '返金が承認されました。まだ送金前です。口座への送金が終わると「返金完了」に変わります。送金先の確認は別途ご案内します。',
    completed: '返金額を送金しました。このご注文のファイルはダウンロードできなくなりました。ご注文と受信の記録はそのまま残ります。',
    rejected: 'リクエストを承認できませんでした。このご注文のファイルは再びダウンロードできます。',
  },
  reason: { change: 'お客様のご都合', remedy: '説明と異なる、または正常に提供されていない' },
  orderInfo: 'ご注文情報', orderStatusLabel: 'ご注文の状態', orderStatus: { refund_requested: '返金手続き中', refunded: '返金済みのご注文' },
  progress: '返金の進行状況',
  requestedAt: 'リクエスト', note: 'ご記入内容', approvedAt: '承認', rejection: '理由', amount: '返金額', amountDue: '返金予定額', transferredAt: '送金日時',
  earlier: (count) => `以前のリクエスト ${count}件`,
  formTitle: '返金・対応のリクエスト', reasonField: '理由',
  restricted: 'ファイル全体の受信が確認されたため、「お客様のご都合」は選択できません。',
  noteField: '詳細', optional: (max) => `（任意、${max}文字以内）`,
  placeholder: { change: 'お伝えになりたいことがあればご記入ください。空欄でもかまいません。', remedy: 'ご使用の端末、開けないページ、説明と異なる点をご記入ください。' },
  pause: 'リクエストすると、このご注文の新しいダウンロードが停止', pauseAfter: 'します。',
  outcome: (amount) => `承認された場合は、お支払い額の全額（${amount}）を送金します。承認されなかった場合は、再びダウンロードできます。`,
  detailTitle: '詳しい案内',
  detail: ['結果はこのページに表示されます。', 'すでに始まったダウンロードは最後まで進みますが、受信確認としては記録されません。', '承認と送金は別の手続きです。実際に送金した後に「返金完了」に変わります。'],
  confirm: '上記の内容を確認し、返金をリクエストします。', submit: '返金をリクエスト', pending: '送信中…',
  errors: {
    CN_CHANGE_OF_MIND_RESTRICTED: 'ファイル全体の受信が確認されたため、お客様のご都合による返金はできません。ファイルに問題がある場合は「説明と異なる、または正常に提供されていない」をお選びください。',
    CN_REFUND_CONFIRM_REQUIRED: '案内を確認し、チェックを入れてください。まだリクエストされていません。',
    CN_REFUND_NOTE_INVALID: '詳細は500文字以内でご記入ください。まだリクエストされていません。',
    CN_REFUND_STATE: 'リクエストの状態が変わりました。ページを再読み込みしてご確認ください。',
  },
};

export const refundCopyIn: Record<Locale, RefundCopy> = { ko, en, ja };
