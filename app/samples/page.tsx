import { Button } from '@mantine/core';
import { Intro, SampleArt } from '@/components/storefront';
import s from '@/app/site.module.css';

export default function Samples() {
  return <><Intro label="무료 체험" title="일본어 손글씨, 한 장부터">로그인 없이 데모 연습지를 받을 수 있습니다.</Intro>
    <div className={s.split}><div className={s.visual}><SampleArt /></div>
      <section className={s.card}><h2>인쇄용 연습지 1장</h2>
        <p>빈 연습 칸에 원하는 일본어 글자를 한 자씩 써 보세요. 이 PDF는 연습 칸을 보여 주기 위한 합성 샘플입니다.</p>
        <div className={s.inline} style={{ marginTop: 16 }}><Button component="a" href="/api/sample">무료 샘플 PDF 받기</Button></div>
      </section>
    </div>
  </>;
}
