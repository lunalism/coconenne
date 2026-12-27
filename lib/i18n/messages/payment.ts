// Wording for card and wallet payments. No payment brand is named or pictured until it has been confirmed in the account.
import type { Locale } from '../config.ts';
import type { CardPhase } from '../../payments/state.ts';

type Copy = {
  method: string; card: string; cardHint: string; bank: string; bankHint: string; soon: string; test: string;
  title: string; seller: string; sellerName: string; product: string; amount: string; included: string; delivery: string; deliveryText: string; refund: string; refundText: (days: number) => string; pay: (price: string) => string; opening: string;
  phase: Record<CardPhase, { title: string; text: string }>; open: string; retry: string; checking: string; checkingText: string; slowTitle: string; slowText: string; check: string; closed: string; failedOpen: string; library: string;
  partial: (amount: string) => string; refunding: string; disputed: string; approved: string; completed: string; refundedAt: string; approvedIf: (amount: string) => string; restricted: string; until: (day: string) => string;
};
const ko: Copy = {
  method: '결제 방법', card: '카드·간편결제', cardHint: '결제가 확인되면 바로 내 서재에서 받을 수 있습니다', bank: '계좌이체', bankHint: '운영자가 입금을 확인한 뒤 받을 수 있습니다', soon: '(준비중)', test: '시험 결제입니다. 실제로 돈이 빠져나가지 않습니다.',
  title: '카드·간편결제로 주문', seller: '결제 처리', sellerName: 'Paddle (결제와 영수증 발행을 맡는 판매 대행사)', product: '상품', amount: '결제 금액', included: '부가세 포함', delivery: '제공 방법', deliveryText: '결제 확인 뒤 내 서재에서 PDF 내려받기 · 배송 없음',
  refund: '환불', refundText: (days) => `결제일부터 ${days}일 안에는 파일을 받은 뒤에도 단순 변심으로 환불받을 수 있습니다. 파일에 문제가 있으면 그 뒤에도 요청할 수 있습니다.`, pay: (price) => `${price} 결제하러 가기`, opening: '주문을 만드는 중…',
  phase: {
    unpaid: { title: '아직 결제하지 않았습니다', text: '아래 버튼을 누르면 결제 창이 열립니다. 결제를 마치면 이 화면에서 바로 확인합니다.' },
    failed: { title: '결제가 되지 않았습니다', text: '카드사나 결제 수단에서 승인하지 않았습니다. 결제된 금액은 없습니다. 다른 결제 수단으로 다시 시도해 주세요.' },
    processing: { title: '결제됨 · 상품 준비 중', text: '결제를 받았고 파일을 준비하고 있습니다. 다시 결제하지 마세요. 준비되면 내 서재에 나타납니다.' },
    attention: { title: '결제를 확인하고 있습니다', text: '결제는 되었지만 자동으로 확인하지 못했습니다. 운영자가 확인해 상품을 드리거나 전액 돌려드립니다. 다시 결제하지 마세요.' },
    delivered: { title: '결제 완료', text: '이제 파일을 받을 수 있습니다.' },
    cancelled: { title: '취소된 주문입니다', text: '결제된 금액은 없습니다.' },
    refunded: { title: '환불된 주문입니다', text: '결제한 수단으로 환불되었습니다. 카드사에 따라 명세서에 나타나기까지 며칠 걸릴 수 있습니다.' },
  },
  open: '결제하기', retry: '다시 결제하기', checking: '결제를 확인하는 중…', checkingText: '이 화면을 닫지 마세요. 보통 몇 초 안에 끝납니다.', slowTitle: '확인이 늦어지고 있습니다', slowText: '결제는 안전하게 기록됩니다. 다시 결제하지 말고 잠시 뒤 확인해 주세요. 이 화면을 닫아도 결제가 확인되면 내 서재에 나타납니다.',
  check: '다시 확인', closed: '결제를 마치지 않고 창을 닫았습니다. 결제된 금액은 없습니다.', failedOpen: '결제 창을 열지 못했습니다. 결제된 금액은 없습니다. 광고 차단 기능을 끄거나 다른 브라우저에서 다시 시도해 주세요.', library: '내 서재에서 받기',
  partial: (amount) => `${amount}을 부분 환불했습니다. 파일은 계속 받을 수 있습니다.`, refunding: '결제사에서 환불을 처리하고 있습니다.', disputed: '카드사에 이의가 제기되어 새 다운로드가 중지되었습니다.',
  refundedAt: '환불 완료 시각', approved: '환불이 승인되었습니다. 결제한 수단으로 돌려드리며, 결제사가 처리를 마치면 ‘환불 완료’로 바뀝니다.', completed: '결제한 수단으로 환불했습니다. 이 주문의 파일은 더 이상 받을 수 없습니다.', approvedIf: (amount) => `승인되면 결제한 수단으로 ${amount} 전액을 돌려드리고, 거절되면 다시 받을 수 있습니다.`, restricted: '단순 변심 환불 기간이 지나 파일에 문제가 있을 때만 요청할 수 있습니다.', until: (day) => `단순 변심 환불은 ${day}까지 요청할 수 있습니다.`,
};
const en: Copy = {
  method: 'Payment method', card: 'Card or digital wallet', cardHint: 'Your file is ready in My library as soon as the payment is confirmed', bank: 'Bank transfer (Korea)', bankHint: 'Your file is ready once we’ve confirmed the deposit', soon: '(Coming soon)', test: 'This is a test payment. No money is taken.',
  title: 'Pay by card or digital wallet', seller: 'Payment handled by', sellerName: 'Paddle, our reseller, which also issues your receipt', product: 'Product', amount: 'Total', included: 'tax included', delivery: 'Delivery', deliveryText: 'PDF download in My library after payment. Nothing is shipped.',
  refund: 'Refunds', refundText: (days) => `You can change your mind within ${days} days of paying, even after downloading. If something is wrong with the file, you can ask later too.`, pay: (price) => `Continue to pay ${price}`, opening: 'Creating your order…',
  phase: {
    unpaid: { title: 'Not paid yet', text: 'Choose the button below to open the payment window. We confirm the payment on this page.' },
    failed: { title: 'The payment didn’t go through', text: 'Your card or wallet didn’t approve it, and you haven’t been charged. Please try another payment method.' },
    processing: { title: 'Paid. Preparing your file', text: 'We’ve received your payment and are getting the file ready. Please don’t pay again. It will appear in My library.' },
    attention: { title: 'We’re checking your payment', text: 'You’ve paid, but we couldn’t confirm it automatically. We’ll either deliver your product or refund you in full. Please don’t pay again.' },
    delivered: { title: 'Payment complete', text: 'Your file is ready to download.' },
    cancelled: { title: 'This order was cancelled', text: 'You haven’t been charged.' },
    refunded: { title: 'This order was refunded', text: 'We’ve returned the money to the way you paid. It can take a few days to show on your statement.' },
  },
  open: 'Pay now', retry: 'Try again', checking: 'Confirming your payment…', checkingText: 'Please keep this page open. It usually takes a few seconds.', slowTitle: 'This is taking longer than usual', slowText: 'Your payment is safely recorded. Please don’t pay again. You can close this page: the file will appear in My library once the payment is confirmed.',
  check: 'Check again', closed: 'You closed the window before paying. You haven’t been charged.', failedOpen: 'The payment window couldn’t open. You haven’t been charged. Please turn off your ad blocker or try another browser.', library: 'Go to My library',
  partial: (amount) => `We refunded ${amount} of this payment. You can still download the file.`, refunding: 'The payment company is processing your refund.', disputed: 'This payment is disputed with the card company, so new downloads are paused.',
  refundedAt: 'Refunded', approved: 'Your refund is approved. The money goes back to the way you paid, and this changes to “Refund complete” once the payment company has finished.', completed: 'We’ve returned the money to the way you paid. The file for this order is no longer available.', approvedIf: (amount) => `If we approve it, ${amount} goes back to the way you paid. If not, you can download the file again.`, restricted: 'The time for changing your mind has passed. You can still ask if something is wrong with the file.', until: (day) => `You can change your mind until ${day}.`,
};
/** Japanese pages do not sell yet; they would read English until a reviewed translation exists. */
export const paymentCopy: Record<Locale, Copy> = { ko, en, ja: en };
