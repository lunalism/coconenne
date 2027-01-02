'use client';

import { Button } from '@mantine/core';
import { useEffect, useState } from 'react';
import s from '@/app/site.module.css';

/** Unsaved work that Studio keeps in this browser so that it can be taken up again: words about goods, never files or keys. */
const kept = (name: string) => name === 'cn-register' || name.startsWith('cn-goods-import:') || name.startsWith('cn:product-form:');
const stores = () => [localStorage, sessionStorage];
const count = () => { try { return stores().reduce((sum, store) => sum + Object.keys(store).filter(kept).length, 0); } catch { return null; } };

/** 이 브라우저에 남은 작성 중인 내용: signing out leaves it, so that nothing is lost; on a borrowed computer it can be taken away here. */
export function StudioLeftovers() {
  const [left, setLeft] = useState<number | null | undefined>(undefined), [sure, setSure] = useState(false), [done, setDone] = useState('');
  useEffect(() => setLeft(count()), []);
  const clear = () => { try { for (const store of stores()) for (const name of Object.keys(store).filter(kept)) store.removeItem(name); setDone('이 브라우저에 남아 있던 작성 중인 내용을 지웠습니다.'); } catch { setDone('이 브라우저가 막아 지우지 못했습니다.'); } setSure(false); setLeft(count()); };
  return <div data-leftovers={left ?? 'unknown'}>
    <p>{left === undefined ? '확인하는 중입니다.' : left === null ? '확인 불가: 이 브라우저가 저장 공간을 막고 있습니다.' : left ? `저장하지 않은 작성 내용이 ${left}건 남아 있습니다.` : '남아 있는 작성 내용이 없습니다.'}</p>
    <p className={s.meta}>상품 이름과 소개처럼 쓰다 만 글만 남습니다. PDF 파일과 인증값은 저장하지 않습니다. 로그아웃해도 이어서 쓸 수 있도록 지우지 않으니, 다른 사람과 함께 쓰는 컴퓨터에서는 여기서 지워 주세요.</p>
    {!!left && (sure ? <p className={s.inline}><Button color="red" mih={44} onClick={clear}>지우면 되돌릴 수 없습니다. 지우기</Button><Button variant="default" mih={44} onClick={() => setSure(false)}>그대로 두기</Button></p> : <p><Button variant="default" mih={44} onClick={() => setSure(true)}>작성 중인 내용 지우기</Button></p>)}
    {done && <p role="status">{done}</p>}
  </div>;
}
