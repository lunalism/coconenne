// Whether this deployment may take card payments, and with which settings. Pure module for node --test.
// Fail-closed: one missing or mismatched setting turns the feature off. This release knows the test environment only;
// a live key is refused wherever it is set. The database has its own switch (private.feature_switches) beside this one.
import { isLocal, isService, isTestDeployment } from '../site/environment.ts';
import { switchedOn } from '../site/switches.ts';

type Env = Record<string, string | undefined>;

export type PaymentsConfig = { environment: 'sandbox'; apiKey: string; clientToken: string; webhookSecret: string | null };
export type PaymentsOff = 'not_enabled' | 'environment_missing' | 'live_refused' | 'key_missing' | 'key_mismatch' | 'production_refused' | 'preview_refused';
export type PaymentsState = { on: true; config: PaymentsConfig } | { on: false; reason: PaymentsOff };

const sandboxKey = /^pdl_sdbx_apikey_[a-z\d]{26}_[a-zA-Z\d]{22}_[a-zA-Z\d]{3}$/;
export function paymentsFrom(env: Env): PaymentsState {
  const off = (reason: PaymentsOff): PaymentsState => ({ on: false, reason });
  const value = (name: string) => env[name]?.trim() || '';
  if (!switchedOn('card_checkout', env) || value('PADDLE_CHECKOUT_ENABLED') !== 'true') return off('not_enabled');
  const key = value('PADDLE_API_KEY'), token = value('NEXT_PUBLIC_PADDLE_CLIENT_TOKEN'), secret = value('PADDLE_WEBHOOK_SECRET');
  const environment = value('PADDLE_ENVIRONMENT');
  if (environment === 'live' || environment === 'production' || key.startsWith('pdl_live_') || token.startsWith('live_')) return off('live_refused');
  if (environment !== 'sandbox') return off('environment_missing');
  if (isService(env)) return off('production_refused');
  // A Preview shares the production database unless the owner has said that this one does not.
  if (isTestDeployment(env) && env.COCONENNE_ISOLATED_DATABASE?.trim() !== 'confirmed') return off('preview_refused');
  if (!key || !token) return off('key_missing');
  if (!sandboxKey.test(key) || !/^test_[a-zA-Z\d]{10,60}$/.test(token) || (secret && !secret.startsWith('pdl_ntfset_'))) return off('key_mismatch');
  return { on: true, config: { environment: 'sandbox', apiKey: key, clientToken: token, webhookSecret: secret || null } };
}

export const paymentsOffText: Record<PaymentsOff, string> = {
  not_enabled: '이 사이트에서 카드 결제를 켜지 않았습니다 (PADDLE_CHECKOUT_ENABLED).',
  environment_missing: '결제 환경을 정하지 않았습니다 (PADDLE_ENVIRONMENT=sandbox).',
  live_refused: '실제 결제용 설정이 들어 있습니다. 이번 버전은 시험 환경만 지원하므로 결제를 막았습니다.',
  key_missing: 'API 키나 브라우저용 토큰이 없습니다.',
  key_mismatch: '키의 형식이 시험 환경용이 아니거나 잘못되었습니다.',
  production_refused: '운영 사이트에서는 시험 결제를 켤 수 없습니다.',
  preview_refused: 'Preview가 운영 데이터베이스와 분리되어 있다고 확인되지 않아 막았습니다.',
};
/** Which settings exist, for Studio. Never a value or a part of one. */
export const paymentSettings = (env: Env) => (['PADDLE_ENVIRONMENT', 'PADDLE_API_KEY', 'NEXT_PUBLIC_PADDLE_CLIENT_TOKEN', 'PADDLE_WEBHOOK_SECRET', 'PADDLE_CHECKOUT_ENABLED'] as const)
  .map((name) => ({ name, set: !!env[name]?.trim() }));

/** TEST ONLY: a stand-in for the provider's API on this computer. Never on a deployment, never another host. */
export const testApi = (env: Env) => (isLocal(env) && /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(env.COCONENNE_PADDLE_TEST_API ?? '') ? env.COCONENNE_PADDLE_TEST_API! : null);
