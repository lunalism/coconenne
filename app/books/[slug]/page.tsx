import { Button } from '@mantine/core';
import { notFound } from 'next/navigation';
import { placeOrder as placeDemoOrder } from '@/app/demo/actions';
import { placeOrder } from '@/app/orders/actions';
import { ActionLink, Cover, ErrorNote, Intro, SampleArt } from '@/components/storefront';
import { findBook, refundCopy, won } from '@/lib/catalog';
import { activeConsent } from '@/lib/commerce/consent';
import { errorMessage } from '@/lib/commerce/errors';
import type { ConsentDocument, ProductRow } from '@/lib/commerce/types';
import { demoEnabled } from '@/lib/demo/mode';
import { demoArchivedSlugs } from '@/lib/demo/visibility';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import s from '@/app/site.module.css';

/**
 * Sale price comes only from a published Supabase product row, never the
 * synthetic catalog; the purchase notice only from an owner-activated version.
 */
async function sale(slug: string): Promise<{ product: Pick<ProductRow, 'slug' | 'title' | 'price_krw'> | null; consent: ConsentDocument | null }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { product: null, consent: null };
  const { data, error } = await supabase.from('products').select('slug, title, price_krw, status')
    .eq('slug', slug).eq('status', 'published').maybeSingle<Pick<ProductRow, 'slug' | 'title' | 'price_krw' | 'status'>>();
  if (error) throw new Error(`Product query failed: ${error.message}`);
  const product = data?.price_krw == null ? null : data;
  return { product, consent: product ? await activeConsent(supabase, 'purchase') : null };
}

export default async function Book({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const book = findBook(slug);
  if (!book) notFound();
  const { error } = await searchParams;
  const demo = demoEnabled();
  const archived = demo && (await demoArchivedSlugs()).has(slug);
  const { product, consent } = demo ? { product: null, consent: null } : await sale(slug);
  return <><Intro label={`계절 교재 · ${book.season}`} title={book.title}>{book.description}</Intro>
    <div className={s.split}><div className={s.visual}><Cover book={book} /></div>
      <div className={s.stack}>
        {demo ? <ErrorNote error={error} /> : <ErrorNote error={errorMessage(error)} />}
        <div className={s.card}><h2>교재 구성 예시</h2>
          <p>일본어 입문 · PDF · 예시 {book.pages}쪽</p><p>개인 연습용 · 예시 가격 {won(book.price)}</p>
          <p className={s.meta}>{demo ? '데모 주문으로 제공되는 파일은 합성 연습지 한 장입니다.' : '표지, 쪽수와 예시 가격은 디자인 시안용입니다.'}</p></div>
        {demo ? <>
          <div className={s.note}><h3>데모 주문 및 환불 안내</h3><p>{refundCopy}</p><p>시뮬레이션에는 실제 송금이 필요하지 않습니다.</p></div>
          {archived ? <p>현재 주문을 받지 않는 교재입니다.</p> : <form action={placeDemoOrder.bind(null, slug)}>
            <Button type="submit">데모 주문하기</Button>
          </form>}
        </> : product && consent ? <>
          <p>판매 가격 {won(product.price_krw!)} · Google 계정 로그인 후 주문할 수 있습니다.</p>
          <form action={placeOrder.bind(null, slug)} className={s.stack}>
            <section className={s.note} aria-labelledby="purchase-consent"><h3 id="purchase-consent">{consent.title}</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{consent.body}</p><p className={s.meta}>안내 버전 {consent.id}</p></section>
            <input type="hidden" name="consentDocument" value={consent.id} />
            <label><input type="checkbox" name="agree" required /> 위 안내(버전 {consent.id})를 확인하고 주문합니다.</label>
            <div><Button type="submit">주문하기</Button></div>
          </form>
        </> : product ? <p>구매 안내가 확정되지 않아 아직 주문을 받지 않습니다.</p> : <p>판매 준비 중인 교재입니다.</p>}
      </div>
    </div>
    <section className={s.section}><div className={s.sectionHead}><h2>연습 칸 미리보기</h2><ActionLink href="/samples" light>무료 체험</ActionLink></div>
      <div className={s.visual}><SampleArt /></div>
    </section>
  </>;
}
