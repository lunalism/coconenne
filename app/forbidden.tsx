import { ActionLink, Intro } from '@/components/storefront';

export default function Forbidden() {
  return <><Intro label="접근 제한" title="이 화면을 볼 권한이 없습니다.">운영자 권한은 서버에 등록된 계정에만 부여됩니다.</Intro><ActionLink href="/">홈으로</ActionLink></>;
}
