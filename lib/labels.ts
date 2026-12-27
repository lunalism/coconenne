export const orderStatus = {
  awaiting_payment: '입금 대기',
  paid: '입금 확인',
  cancelled: '취소',
  refund_requested: '환불 검토',
  refunded: '환불 완료',
};

/** An order paid by card has no deposit: “결제 대기”, “결제 완료”. */
export const orderStatusOf = (order: { status: keyof typeof orderStatus; payment_method?: string }) =>
  order.payment_method === 'card' && order.status === 'awaiting_payment' ? '결제 대기' : order.payment_method === 'card' && order.status === 'paid' ? '결제 완료' : orderStatus[order.status];
