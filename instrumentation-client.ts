// Client instrumentation (Next.js 16 file convention). Runs before hydration; keep it tiny.
// App Router calls onRouterTransitionStart for every client navigation it performs: <Link> clicks,
// next/form submissions, router.push/replace and browser back/forward ('traverse'). It is NOT called
// for modifier-clicks, external links, downloads or full page loads, which the browser handles itself.
// The navigation progress bar (components/navigation-progress.tsx) listens for this event.
export function onRouterTransitionStart(url: string, navigationType: 'push' | 'replace' | 'traverse') {
  window.dispatchEvent(new CustomEvent('coconenne:navigation-start', { detail: { url, navigationType } }));
}
