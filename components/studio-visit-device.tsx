'use client';

import { Button } from '@mantine/core';
import { useEffect, useState } from 'react';
import { countedHosts, deviceState, visitMark, type DeviceState } from '@/lib/analytics/policy';
import s from '@/app/site.module.css';

const changed = 'cn-visit-mark';

/** Opening Studio takes this browser out of the visitor figures, unless the operator chose to be counted. Kept in this browser alone. */
export function StudioDevice() {
  useEffect(() => { try { if (localStorage.getItem(visitMark) === null) { localStorage.setItem(visitMark, 'off'); dispatchEvent(new Event(changed)); } } catch { /* then it can be told by hand */ } }, []);
  return null;
}

const look = (): DeviceState => { let mark: string | null = null, other = false, readable = true; try { mark = localStorage.getItem(visitMark); other = localStorage.getItem('umami.disabled') !== null; } catch { readable = false; } return deviceState({ mark, other, readable, automated: navigator.webdriver === true, hostname: location.hostname }); };
const reasons = { chosen: '이 브라우저에 제외 표시가 저장돼 있습니다.', automated: '프로그램이 조작하는 브라우저라 자동으로 제외됩니다.', blocked: '이 브라우저가 저장을 막고 있어 세지 않습니다. 시크릿 창이거나 사이트 데이터가 차단된 상태일 수 있습니다.', host: '실제 사이트 주소가 아니라서 세지 않습니다.' } as const;

/** 이 기기의 방문 통계 제외: what holds now and why, and the choice. In Studio and, for a device that does not sign in, at /visit-settings. */
export function VisitDevice({ collecting }: { collecting: boolean }) {
  const [state, setState] = useState<DeviceState | null>(null), [host, setHost] = useState(''), [trouble, setTrouble] = useState(false);
  useEffect(() => { const see = () => { setState(look()); setHost(location.hostname); }; see(); addEventListener(changed, see); addEventListener('storage', see); return () => { removeEventListener(changed, see); removeEventListener('storage', see); }; }, []);
  const off = state?.mark === 'off' || state?.mark === 'blocked', away = host !== '' && !countedHosts.includes(host);
  const choose = (next: 'on' | 'off') => { try { localStorage.setItem(visitMark, next); if (next === 'on') localStorage.removeItem('umami.disabled'); setTrouble(false); } catch { setTrouble(true); } setState(look()); };
  return <div data-visit-device={state?.mark ?? 'reading'} data-visit-counted={state ? String(state.counted) : undefined}>
    <p role="status"><span className={s.pill} data-tone={state === null ? 'muted' : off ? 'ok' : 'warn'}>{state === null ? '확인하는 중' : off ? '집계 제외' : '제외 안 함'}</span> <strong>{state === null ? '' : off ? '이 기기는 세지 않습니다' : state.counted ? '이 기기도 셉니다' : '제외 표시는 없습니다'}</strong></p>
    {state?.why && <p className={s.meta}>{reasons[state.why]}</p>}
    {!collecting && <p className={s.meta}>지금은 방문 통계 수집이 꺼져 있어 어떤 기기도 세지 않습니다. 여기서 고른 값은 수집을 켠 뒤에도 적용됩니다.</p>}
    {away && <p className={s.note}>지금 주소는 {host}입니다. 이 선택은 주소마다 따로 저장되므로, 실제 사이트에서 제외하려면 {countedHosts[0]}에서도 설정해 주세요.</p>}
    <p><Button variant="default" mih={44} disabled={state === null || state.mark === 'blocked'} onClick={() => choose(off ? 'on' : 'off')}>{off ? '이 기기도 세기' : '이 기기의 방문 통계 제외'}</Button></p>
    {trouble && <p role="alert">이 브라우저가 저장을 막아 바꾸지 못했습니다.</p>}
    <p className={s.meta}>Studio를 열면 그 브라우저는 자동으로 제외됩니다. 로그인하지 않는 기기에서는 {countedHosts[0]}/visit-settings 를 열어 이 버튼을 누르세요. 선택은 이 브라우저에만 저장되며, 사이트 데이터를 지우면 사라집니다. Safari는 7일 동안 누르거나 입력하지 않은 사이트의 저장값을 지울 수 있으니 가끔 다시 확인해 주세요.</p>
  </div>;
}
