import { ActionLink, Intro } from '@/components/storefront';

export default function Forbidden() {
  return <><Intro label="접근 제한" title="운영자 전용 화면입니다." /><ActionLink href="/login">데모 로그인으로 이동</ActionLink></>;
}
