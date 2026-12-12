// Ready-made Korean purchase and download notices for Studio → 설정 → 구매·다운로드 안내 (“기본 안내문 불러오기”).
//
// Editor-only starting text. Imported ONLY by the Studio editor (components/studio-notices.tsx) and tests; never by
// checkout, downloads or any customer page, and never used as a fallback: customers see and accept only the version
// the operator saved and activated in the database (consent_documents). tests/notice-templates.test.ts checks this.
//
// Format: plain text. A line “[제목]” is a section heading and a line starting “- ” is a list item; the customer
// renderer (components/notice-text.tsx) shows those as such and everything else as written. No HTML, no links.
//
// Content follows the owner-confirmed policy (DEC-061), the owner-approved usage scope (DEC-066) and the
// implemented flow (docs/PURCHASE_NOTICE_DRAFT.md §3): customers download the registered file itself, byte for byte.
// Wording covers workbooks and diaries alike (“디지털 상품”). It claims no identification, monitoring or copy protection.
// It states no price, bank details, contact details, processing time or re-download period: seller and
// contact details come from Studio → 판매자·고객지원 and are shown next to the notice; the open owner decisions are
// listed in docs/PURCHASE_NOTICE_DRAFT.md §6. Changing this text changes only what the button loads next time;
// active and retired versions are stored in the database and never change.
import { NOTICE_ID, type NoticeKind } from './notices.ts';

export type NoticeTemplate = { title: string; body: string };

/** Revision of the template text, shown in Studio so a loaded draft can be traced to the text it came from. */
export const NOTICE_TEMPLATE_REVISION = '2026-12-12-3';

export const noticeTemplates: Record<NoticeKind, NoticeTemplate> = {
  purchase: {
    title: '주문 전에 확인해 주세요',
    body: `[상품]
- 이 상품은 PDF 파일로 받는 디지털 상품입니다. 인쇄물은 배송되지 않습니다.
- 이 화면에 표시된 상품과 가격으로 주문합니다. 주문한 뒤 가격이 바뀌어도 이 주문의 금액은 바뀌지 않습니다.

[이용 범위]
- 구매한 분이 자신의 기기에서 사용하고, 개인적인 용도로 인쇄해 쓸 수 있습니다.
- 파일이나 인쇄물을 다른 사람과 공유하거나 재판매·재배포할 수 없습니다.

[결제와 입금 기한]
- 결제는 계좌이체로만 받습니다. 입금할 계좌와 금액은 주문한 뒤 주문 상세에 표시됩니다.
- 운영자가 실제 입금 내역을 확인하면 결제가 완료되고, 그때부터 내 서재에서 파일을 받을 수 있습니다.
- 주문한 때부터 24시간 안에 입금해 주세요. 정확한 입금 기한은 주문 상세에 표시됩니다.
- 기한까지 입금이 확인되지 않고 ‘입금했습니다’ 알림도 없으면 주문은 자동으로 취소됩니다.
- 입금한 뒤 기한 안에 ‘입금했습니다’를 누르면, 운영자가 입금 내역을 확인할 때까지 자동 취소가 멈춥니다. 이 알림만으로 결제가 확인되거나 파일이 열리지는 않습니다.
- 기한이 지난 뒤에는 ‘입금했습니다’를 누를 수 없습니다.
- 주문이 취소된 뒤에 입금하셨다면 주문번호와 함께 문의해 주세요. 운영자가 입금 내역을 확인한 뒤 처리 방법을 안내합니다.

[취소와 환불]
- 입금하기 전에는 주문 상세에서 주문을 취소할 수 있습니다.
- 결제가 확인된 뒤에도 파일 전체를 받은 것이 확인되기 전에는 주문 상세에서 단순 변심에 따른 환불을 요청할 수 있습니다. 받기에 실패했거나 중단되었거나 완료가 확인되지 않은 시도는 받은 것으로 보지 않습니다.
- 파일 전체를 받은 것이 확인된 뒤에는 단순 변심에 따른 환불을 받을 수 없습니다.
- 파일이 열리지 않거나 손상되었거나 상품 설명과 다르면, 받은 뒤에도 주문 상세의 ‘환불 및 구제 요청’으로 알려 주세요. 파일을 받은 날부터 3개월 안에, 또는 그 사실을 안 날이나 알 수 있었던 날부터 30일 안에 요청할 수 있습니다.
- 환불은 입금받은 금액을 계좌이체로 돌려드리며, 관련 법령에서 정한 기한 안에 처리합니다.
- 미성년자가 법정대리인의 동의 없이 주문한 경우 본인이나 법정대리인이 계약을 취소할 수 있습니다. 그 밖의 소비자 권리는 관련 법령에 따릅니다.

[문의]
- 판매자 정보와 문의처는 이 화면의 ‘판매자 정보 · 문의’와 사이트 하단에 표시됩니다. 문의할 때는 주문번호를 함께 알려 주세요.`,
  },
  download: {
    title: '파일을 받기 전에 확인해 주세요',
    body: `[받는 방법]
- 이 안내를 확인하고 ‘교재 파일 받기’를 누르면 PDF 파일 전체를 이 브라우저로 받습니다.
- 받은 파일은 구매 안내의 이용 범위 안에서, 구매한 분의 기기와 개인 인쇄에만 사용해 주세요.
- 다 받으면 ‘PDF 저장’을 눌러 기기에 저장해 주세요. 저장하기 전에 페이지를 닫거나 새로 고치면 다시 받아야 합니다.
- ‘전체 파일을 수신했습니다’는 파일 전체가 손상 없이 이 브라우저에 도착한 것을 확인했다는 뜻이며, 기기에 저장되었다는 뜻은 아닙니다. 저장한 파일이 열리는지 확인해 주세요.

[환불]
- 파일 전체를 받은 것이 확인되면, 그 뒤에는 단순 변심에 따른 환불을 받을 수 없습니다.
- 받기에 실패했거나 중단되었거나 완료가 확인되지 않은 시도는 받은 것으로 보지 않습니다.
- 파일이 열리지 않거나 손상되었거나 상품 설명과 다르면, 받은 뒤에도 주문 상세의 ‘환불 및 구제 요청’으로 알려 주세요.

[다시 받기]
- 결제가 확인된 주문은 내 서재에서 다시 받을 수 있고, 받을 때마다 이 안내를 확인합니다. 한 번에 하나씩 받을 수 있습니다.
- 환불을 요청한 주문은 새로 받을 수 없습니다. 받은 파일은 기기에 따로 보관해 주세요.

[받기가 안 될 때]
- 인터넷 연결이 안정적인 곳에서 다시 시도하거나, 다른 브라우저나 기기에서 시도해 주세요. 받는 도중에 중단되면 처음부터 다시 받습니다.
- 그래도 안 되면 주문번호와 사용한 기기·브라우저를 주문 상세나 사이트 하단에 표시된 문의처로 알려 주세요.`,
  },
};

/** Seoul calendar date, e.g. 2026-12-12 (version ids are dated in the operator's time zone). */
const seoulDate = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/**
 * A version id that no stored version uses (ids are unique across both kinds and every status, and are never
 * reused once activated): `<kind>-<Seoul date>`, then `-2`, `-3`, … SQL still refuses a taken id (CN_CONSENT_ID_TAKEN).
 */
export function suggestNoticeId(kind: NoticeKind, taken: Iterable<string>, now = new Date()) {
  const used = new Set(taken);
  const base = `${kind}-${seoulDate(now)}`;
  for (let n = 1; ; n += 1) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!used.has(id) && NOTICE_ID.test(id)) return id;
  }
}
