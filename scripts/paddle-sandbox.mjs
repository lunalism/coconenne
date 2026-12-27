// Prepares and checks the Paddle SANDBOX account. Never touches a live account: any key that is not a sandbox key is refused.
//   node --env-file=.env.local scripts/paddle-sandbox.mjs            what would be made (nothing is sent)
//   node --env-file=.env.local scripts/paddle-sandbox.mjs --create   makes one product per category, or finds the ones made before
//   node --env-file=.env.local scripts/paddle-sandbox.mjs --check    makes a 5,000-won transaction, reads it back and cancels it
// It prints product numbers (for Studio → 설정 → 카드·간편결제) and never prints a key.
import { Environment, LogLevel, Paddle } from '@paddle/paddle-node-sdk';

const key = process.env.PADDLE_API_KEY?.trim() ?? '';
if (!/^pdl_sdbx_apikey_/.test(key)) { console.error('PADDLE_API_KEY is missing or is not a sandbox key. Nothing was sent.'); process.exit(1); }
const categories = [{ code: 'handwriting', name: 'Handwriting workbook (test)' }, { code: 'diary', name: 'Digital diary (test)' }];
const paddle = new Paddle(key, { environment: Environment.sandbox, logLevel: LogLevel.none });
const mine = (product) => product.customData?.coconenne_category;

async function products() {
  const found = new Map();
  for await (const product of paddle.products.list({ status: ['active'] })) if (mine(product)) found.set(mine(product), product.id);
  return found;
}
try {
  if (process.argv.includes('--create')) {
    const found = await products();
    for (const { code, name } of categories) {
      const id = found.get(code) ?? (await paddle.products.create({ name, taxCategory: 'standard', customData: { coconenne_category: code } })).id;
      console.log(`${code}: ${id}${found.has(code) ? ' (already there)' : ''}`);
    }
  } else if (process.argv.includes('--check')) {
    const id = [...(await products()).values()][0];
    if (!id) throw new Error('Run with --create first.');
    const made = await paddle.transactions.create({ currencyCode: 'KRW', items: [{ quantity: 1, price: { productId: id, name: 'Check', description: 'Connection check', taxMode: 'internal',
      unitPrice: { amount: '5000', currencyCode: 'KRW' }, quantity: { minimum: 1, maximum: 1 } } }] });
    const read = await paddle.transactions.get(made.id);
    console.log(`Transaction ${read.id}: ${read.status}, ${read.details?.totals?.grandTotal} ${read.currencyCode}`);
    console.log(`Cancelled: ${(await paddle.transactions.update(made.id, { status: 'canceled' })).status}`);
  } else console.log(`Would make ${categories.length} sandbox products: ${categories.map(({ code }) => code).join(', ')}. Add --create to make them.`);
} catch (error) {
  console.error(`Paddle sandbox: ${error?.code ?? 'failed'}: ${error?.detail ?? error?.message ?? ''}`);
  process.exit(1);
}
