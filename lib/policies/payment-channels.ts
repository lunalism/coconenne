// How each payment method is refunded. The refund policy prints only the methods listed here, so a method can be added
// or reworded without touching the other clauses. List a method only once customers can really pay with it.
import type { Block } from './types.ts';

type PolicyLocale = 'ko' | 'en';

type Channel = { id: string; name: Record<PolicyLocale, string>; body: Record<PolicyLocale, readonly string[]> };

export const paymentChannels: readonly Channel[] = [{
  id: 'bank-transfer',
  name: { ko: '계좌이체', en: 'Bank transfer' },
  body: {
    ko: ['coconenne이 직접 판매하고 직접 환불합니다. 입금받은 금액 전액을 계좌로 돌려드리며, 환불에 드는 송금 수수료를 받지 않습니다.',
      '사이트는 환불 계좌번호를 입력받지 않습니다. 송금할 계좌는 문의처를 통해 따로 확인합니다.'],
    en: ['coconenne sells to you directly and refunds you directly. We return the full amount you paid by bank transfer and charge no transfer fee for the refund.',
      'The site doesn’t ask you to enter an account number for refunds. We confirm the account with you separately through our support contact.'],
  },
}];

/** Each method's refund rule on its own line, without a statement about which methods can be used today. */
export const channelLines = (locale: PolicyLocale): readonly string[] =>
  paymentChannels.flatMap((channel) => channel.body[locale].map((line) => `${channel.name[locale]}: ${line}`));

export const channelBlocks = (locale: PolicyLocale): readonly Block[] => [
  ...paymentChannels.flatMap((channel): Block[] => [{ list: channel.body[locale].map((line) => `${channel.name[locale]}: ${line}`) }]),
  locale === 'ko'
    ? '지금 이용할 수 있는 결제 방법은 위에 적은 방법뿐입니다. 다른 결제 방법이 생기면 이용을 시작하기 전에 그 방법의 환불 절차를 여기에 추가합니다. 결제를 맡은 사업자의 정책이 더 많은 권리를 드리면 그 권리도 그대로 보장합니다.'
    : 'The methods above are the only ones available today. If we add another, we’ll describe how its refunds work here before you can use it. If the payment company’s own policy gives you more rights, you keep those rights too.',
];
