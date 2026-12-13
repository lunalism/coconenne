import { Intro } from '@/components/storefront';
import s from '@/app/site.module.css';

export default function Fumiune() {
  return <div className={s.koProse}><Intro label="서체 개발" title="FUMIUNE">한국어, 영어, 일본어를 함께 지원할 다국어 서체를 준비하고 있습니다.</Intro>
    <section className={s.card}><h2>개발 현황</h2><p>지원 언어와 문자 범위를 검토하는 단계입니다. 견본과 공개 일정은 준비되는 대로 안내합니다.</p></section>
  </div>;
}
