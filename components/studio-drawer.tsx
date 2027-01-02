'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { backToList } from '@/components/studio-return';
import s from '@/app/site.module.css';

/**
 * Right-side edit drawer over a Studio list (DEC-056). The list stays rendered underneath; the drawer is
 * opened and closed through the URL (`edit`, `tab`), so filters and scroll position survive.
 *
 * - Native modal <dialog>: everything behind it is inert; focus is kept inside (Tab wraps), returns to
 *   the opener on close, and the page behind does not scroll.
 * - Close, Escape and a backdrop click follow one rule: refused while a save or upload runs; with
 *   unsaved changes, an in-drawer confirmation first.
 * - Unsaved changes: any input inside an element with `data-scope` marks that scope dirty; submitting
 *   that form or finishing an upload marks it clean. Server actions keep their own validation and
 *   authorization; this only guards the UI.
 */

type Drawer = { setBusy: (key: string, busy: boolean) => void; clean: (scope: string) => void; busy: ReadonlySet<string> };
const DrawerContext = createContext<Drawer | null>(null);
export const useEditDrawer = () => useContext(DrawerContext);

export type DrawerTab = { key: string; label: string; panel: ReactNode; footer?: ReactNode };

const scrollKey = 'cn:drawer-scroll';
const focusable = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ORIGIN = 'cn:drawer-origin';
/** Called by the list when a drawer link is followed: where the operator came from. */
export function rememberDrawerOrigin() {
  try { sessionStorage.setItem(ORIGIN, JSON.stringify({ href: `${location.pathname}${location.search}` })); } catch { /* ignore */ }
}
/**
 * The history length once the drawer's own entry exists. The length before the click says nothing: an entry left ahead by
 * an earlier back is replaced, so the length may stay the same.
 */
function rememberDrawerEntry() {
  try {
    const origin = JSON.parse(sessionStorage.getItem(ORIGIN) ?? 'null') as { href: string; length?: number } | null;
    if (origin && origin.length === undefined) sessionStorage.setItem(ORIGIN, JSON.stringify({ ...origin, length: history.length }));
  } catch { /* ignore */ }
}
/** A save navigates (a new entry, which the length does not show once the browser's limit is reached): no way straight back. */
const forgetDrawerOrigin = () => { try { sessionStorage.removeItem(ORIGIN); } catch { /* ignore */ } };
function cameFromList(closeHref: string) {
  try {
    const origin = JSON.parse(sessionStorage.getItem(ORIGIN) ?? 'null') as { href: string; length?: number } | null;
    sessionStorage.removeItem(ORIGIN);
    return !!origin && origin.href === closeHref && history.length === origin.length;
  } catch { return false; }
}

export function EditDrawer({ title, status, closeHref, trigger, tabs, tab, notice }: {
  title: string; status?: ReactNode; closeHref: string;
  /** `data-drawer-trigger` value of the list control that opened it (focus returns there). */
  trigger: string; tabs: DrawerTab[]; tab: string; notice?: ReactNode;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const keepRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [active, setActive] = useState(tabs.some((item) => item.key === tab) ? tab : tabs[0].key);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [busy, setBusyState] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const closing = useRef(false);
  const unlock = useRef(() => {});
  /** A link inside the drawer that would leave this page while edits are unsaved waits here for confirmation. */
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [longTitle, setLongTitle] = useState(false);
  const [fullTitle, setFullTitle] = useState(false);
  // The header shows at most two lines of the title; a longer one gets an explicit control to show it whole.
  useEffect(() => {
    const node = titleRef.current;
    if (!node) return;
    const measure = () => { if (!fullTitle) setLongTitle(node.scrollHeight > node.clientHeight + 1); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [title, fullTitle]);
  // Slide in only when opened from the list, not when a save re-renders it with its outcome.
  const [enter] = useState(() => !notice);

  // Open as a modal, lock the page behind it, restore both (and focus) when the drawer goes away.
  useEffect(() => {
    const node = dialog.current!;
    if (!node.open) node.showModal();
    rememberDrawerEntry();
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = 'hidden';
    unlock.current = () => { html.style.overflow = previous; };
    tabRefs.current.get(active)?.focus();
    return () => {
      unlock.current();
      requestAnimationFrame(() => (document.querySelector<HTMLElement>(`[data-drawer-trigger="${CSS.escape(trigger)}"]`))?.focus());
    };
    // Only on mount/unmount: tab changes must not re-run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);

  // The active tab stays visible when the tab strip scrolls sideways.
  useEffect(() => { tabRefs.current.get(active)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [active]);

  // Keep the tab in the URL (so a save or a reload returns to it) without a navigation or a history entry; the
  // default tab is omitted, as in the canonical URL (lib/admin/product-filters).
  useEffect(() => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get('tab') ?? 'basic') === active) return;
    if (active === 'basic') url.searchParams.delete('tab'); else url.searchParams.set('tab', active);
    window.history.replaceState(window.history.state, '', url);
  }, [active]);

  // A tab named by the URL (e.g. after a save) wins.
  const tabKeys = tabs.map((item) => item.key).join(',');
  useEffect(() => { if (tabKeys.split(',').includes(tab)) setActive(tab); }, [tab, tabKeys]);

  // A server action that finished (saved or refused) re-renders with a new notice: nothing is pending
  // now, and the list behind keeps the scroll position it had when the form was submitted.
  useEffect(() => {
    setBusyState(new Set()); setBlocked(false);
    const stored = sessionStorage.getItem(scrollKey);
    sessionStorage.removeItem(scrollKey);
    if (!notice || stored === null) return;
    const kept = Number(stored);
    if (Number.isFinite(kept) && window.scrollY !== kept) window.scrollTo(0, kept);
  }, [notice]);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (dirty.size === 0) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setBusy = useCallback((key: string, on: boolean) => setBusyState((all) => {
    if (on === all.has(key)) return all;
    const next = new Set(all); if (on) next.add(key); else next.delete(key); return next;
  }), []);
  const clean = useCallback((scope: string) => setDirty((all) => {
    if (!all.has(scope)) return all;
    const next = new Set(all); next.delete(scope); return next;
  }), []);
  const api = useMemo(() => ({ setBusy, clean, busy }), [setBusy, clean, busy]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    dialog.current?.close();
    unlock.current(); // the list can be used at once, also while the next page is still loading
    // Opened from the list in this tab and nothing navigated since (rememberDrawerOrigin): go back to that list
    // entry, so closing adds no history entry and the list keeps its scroll. Otherwise (a deep link, a reload, after a
    // save) navigate to the list.
    // Opened from 전체 상품: back to that list, not to the one underneath.
    const catalog = leaveTo ? null : backToList();
    if (catalog) router.push(catalog, { scroll: false });
    else if (!leaveTo && cameFromList(closeHref)) router.back();
    else router.push(leaveTo ?? closeHref, { scroll: false });
  };
  // Busy is read from the DOM at the moment of the request: a pending form (DrawerPending) or a running
  // upload renders a [data-drawer-busy] marker, so there is no window where state has not caught up.
  const isBusy = () => !!dialog.current?.querySelector('[data-drawer-busy]');
  const requestClose = () => {
    if (isBusy()) { setBlocked(true); return; }
    if (dirty.size > 0) { setAsking(true); requestAnimationFrame(() => keepRef.current?.focus()); return; }
    close();
  };
  const keepEditing = () => { setAsking(false); setLeaveTo(null); tabRefs.current.get(active)?.focus(); };

  // Escape, the browser's own close request (`cancel`) and an unrequested close all follow one rule.
  // Native listeners on the dialog itself (capture), not React's delegated ones: Chrome can close a modal
  // dialog on a repeated Escape without a cancelable `cancel` (close-watcher abuse limit), so a close this
  // component did not ask for reopens at once and is then treated as a close request.
  const onEscape = useRef(() => {});
  onEscape.current = () => { if (asking) keepEditing(); else requestClose(); };
  useEffect(() => {
    const node = dialog.current!;
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onEscape.current(); } };
    const cancel = (event: Event) => { event.preventDefault(); onEscape.current(); };
    const closed = () => { if (closing.current) return; node.showModal(); onEscape.current(); };
    node.addEventListener('keydown', key, true);
    node.addEventListener('cancel', cancel);
    node.addEventListener('close', closed);
    return () => { node.removeEventListener('keydown', key, true); node.removeEventListener('cancel', cancel); node.removeEventListener('close', closed); };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const items = [...dialog.current!.querySelectorAll<HTMLElement>(focusable)].filter((item) => item.offsetParent !== null || item === document.activeElement);
    if (items.length === 0) return;
    const first = items[0]; const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const scopeOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-scope]')?.dataset.scope : undefined);
  const markDirty = (target: EventTarget | null) => {
    const scope = scopeOf(target);
    if (scope) setDirty((all) => (all.has(scope) ? all : new Set(all).add(scope)));
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (target < 0) return;
    event.preventDefault();
    setActive(tabs[target].key);
    tabRefs.current.get(tabs[target].key)?.focus();
  };

  const footer = tabs.find((item) => item.key === active)?.footer;
  return <DrawerContext.Provider value={api}>
    <dialog ref={dialog} className={enter ? `${s.drawer} ${s.drawerEnter}` : s.drawer} data-dirty={dirty.size > 0 ? 'true' : undefined} aria-labelledby={titleId} aria-modal="true" onKeyDown={onKeyDown}
      onClick={(event) => {
        if (event.target === dialog.current) { requestClose(); return; }
        // In-drawer links to another tab (readiness “고치기”) switch tabs without a navigation.
        const jump = (event.target as Element).closest<HTMLElement>('[data-drawer-tab]');
        const key = jump?.dataset.drawerTab;
        if (key && tabs.some((item) => item.key === key)) { event.preventDefault(); setActive(key); tabRefs.current.get(key)?.focus(); return; }
        // Any other in-app link leaves the drawer: with unsaved edits, ask first (new-tab links leave nothing behind).
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
        if (link && dirty.size > 0 && link.target !== '_blank' && !link.getAttribute('href')!.startsWith('#') && !event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          setLeaveTo(link.getAttribute('href'));
          setAsking(true);
          requestAnimationFrame(() => keepRef.current?.focus());
        }
      }}
      onInput={(event) => markDirty(event.target)} onChange={(event) => markDirty(event.target)}
      onSubmitCapture={(event) => {
        const form = event.target as HTMLFormElement;
        // Return to this exact list state (filters, drawer, tab); the server keeps only known keys.
        const ret = form.querySelector<HTMLInputElement>('input[name="return"]');
        if (ret) {
          // The open product is in the path (/studio/products/<slug>, DEC-072); the server rebuilds the route from `edit`.
          const slug = /\/products\/([a-z0-9-]{1,63})$/.exec(window.location.pathname)?.[1];
          const query = new URLSearchParams(window.location.search);
          if (slug) query.set('edit', slug);
          ret.value = `?${query}`;
        }
        sessionStorage.setItem(scrollKey, String(window.scrollY));
      }}
      onSubmit={(event) => {
        // Only a submit that really goes ahead makes its scope clean (a form that refused to send keeps its edits unsaved).
        if (!event.defaultPrevented) forgetDrawerOrigin();
        const scope = (event.target as HTMLFormElement).dataset.scope;
        if (scope && !event.defaultPrevented) clean(scope);
      }}>
      <div className={s.drawerPanel}>
        <header className={s.drawerHeader}>
          <div className={s.drawerHeading}>
            <h2 id={titleId} ref={titleRef} className={fullTitle ? undefined : s.drawerTitleClamp} title={longTitle && !fullTitle ? title : undefined}>{title}</h2>
            {(longTitle || fullTitle) && <button type="button" className={s.linkButton} aria-expanded={fullTitle} aria-controls={titleId}
              onClick={() => setFullTitle((value) => !value)}>{fullTitle ? '제목 접기' : '전체 제목 보기'}</button>}
            {status}
          </div>
          <button type="button" className={s.drawerClose} onClick={requestClose} aria-label="닫기">✕</button>
        </header>
        {asking && <div className={s.drawerConfirm} role="alertdialog" aria-labelledby={`${titleId}-confirm`} aria-describedby={`${titleId}-confirm-text`}>
          <p id={`${titleId}-confirm`}><strong>저장하지 않은 변경이 있습니다.</strong></p>
          <p id={`${titleId}-confirm-text`}>{leaveTo ? '이동하면' : '닫으면'} 이 화면에서 바꾼 내용이 사라집니다. 저장된 내용은 그대로입니다.</p>
          <div className={s.inline}>
            <button ref={keepRef} type="button" className={s.drawerButton} onClick={keepEditing}>계속 편집</button>
            <button type="button" className={s.drawerButtonDanger} onClick={close}>{leaveTo ? '변경 버리고 이동' : '변경 버리고 닫기'}</button>
          </div>
        </div>}
        {blocked && <p className={s.drawerBlocked} role="status">저장 또는 올리기가 끝날 때까지 닫을 수 없습니다.</p>}
        <div className={s.drawerTabs} role="tablist" aria-label="편집 항목">
          {tabs.map((item, index) => <button key={item.key} type="button" role="tab" id={`${titleId}-tab-${item.key}`}
            ref={(node) => { if (node) tabRefs.current.set(item.key, node); else tabRefs.current.delete(item.key); }}
            aria-selected={active === item.key} aria-controls={`${titleId}-panel-${item.key}`} tabIndex={active === item.key ? 0 : -1}
            onClick={() => setActive(item.key)} onKeyDown={(event) => onTabKey(event, index)}>{item.label}</button>)}
        </div>
        <div className={s.drawerBody}>
          {notice}
          {/* Every panel stays mounted (hidden when inactive) so typed values survive tab changes. */}
          {tabs.map((item) => <div key={item.key} role="tabpanel" id={`${titleId}-panel-${item.key}`} aria-labelledby={`${titleId}-tab-${item.key}`}
            hidden={active !== item.key} className={s.drawerPanelBody}>{item.panel}</div>)}
        </div>
        {footer && <div className={s.drawerFooter}>{footer}</div>}
      </div>
    </dialog>
  </DrawerContext.Provider>;
}

/** Inside a drawer form: reports the form's pending server action so the drawer cannot be closed meanwhile. */
export function DrawerPending({ scope }: { scope: string }) {
  const drawer = useEditDrawer();
  const { pending } = useFormStatus();
  useEffect(() => { drawer?.setBusy(scope, pending); }, [drawer, scope, pending]);
  // The marker is what closing checks (synchronously, in the DOM); the context only drives the footer label.
  return pending ? <span hidden data-drawer-busy={scope} /> : null;
}

/** A save button outside its form (drawer footer), tied to it with `form`; shows the drawer's pending state. */
export function DrawerSubmit({ form, children, disabled = false }: { form: string; children: ReactNode; disabled?: boolean }) {
  const pending = useEditDrawer()?.busy.has(form) ?? false;
  return <button type="submit" form={form} className={s.drawerPrimary} disabled={disabled} aria-disabled={pending || undefined} aria-busy={pending || undefined}
    onClick={(event) => { if (pending || document.getElementById(form)?.querySelector('[data-drawer-busy]')) event.preventDefault(); }}>{pending ? '저장 중…' : children}</button>;
}
