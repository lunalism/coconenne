import { createHmac } from 'node:crypto';
import { currentSession } from '@/lib/demo/session';
import { demoEnabled } from '@/lib/demo/mode';
import { DemoError, store } from '@/lib/demo/store';

const headers = { 'Cache-Control': 'private, no-store' };
const json = (body: object, status = 200) => Response.json(body, { status, headers });

function capability(id: string, token: string) {
  return createHmac('sha256', token).update(id).digest('hex');
}

export async function POST(request: Request) {
  if (!demoEnabled()) return json({ error: 'Not found' }, 404);
  const session = await currentSession();
  if (!session) return json({ error: '로그인이 필요합니다.' }, 401);
  const host = request.headers.get('Host');
  const origin = request.headers.get('Origin');
  if (origin !== `http://${host}` && origin !== `https://${host}`) {
    return json({ error: '동일한 사이트에서 다시 시도해 주세요.' }, 403);
  }
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object') return json({ error: '잘못된 요청입니다.' }, 400);
    const { profile, token } = session;
    if (data.action === 'issue' && typeof data.id === 'string' && data.consent === true) {
      const id = store().issue(profile, data.id);
      return json({ id, proof: capability(id, token) });
    }
    if (typeof data.id !== 'string' || data.proof !== capability(data.id, token)) {
      return json({ error: '현재 세션의 다운로드 요청이 필요합니다.' }, 403);
    }
    if (data.action === 'transfer') {
      const bytes = store().transfer(profile, data.id);
      return new Response(bytes, { headers: { ...headers, 'Content-Type': 'application/pdf' } });
    }
    if (data.action === 'finish') {
      return json({ verified: store().finish(profile, data.id, data.bytes, data.digest, data.failed === true) });
    }
    return json({ error: '잘못된 요청입니다.' }, 400);
  } catch (error) {
    if (error instanceof DemoError) return json({ error: error.message }, 409);
    if (error instanceof SyntaxError) return json({ error: '잘못된 요청입니다.' }, 400);
    throw error;
  }
}
