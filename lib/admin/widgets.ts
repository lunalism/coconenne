// The parts of the dashboard and the order they stand in. Pure module.
export const widgetNames = { stats: '주요 숫자', visits: '방문과 구매 관심', tasks: '확인할 일', filters: '저장한 필터', recent: '최근 수정', works: '변경 기록' } as const;
export type Widget = keyof typeof widgetNames;
export type Layout = { order: Widget[]; hidden: Widget[] };
export const firstLayout: Layout = { order: ['stats', 'visits', 'tasks', 'filters', 'recent', 'works'], hidden: [] };
const known = (value: unknown): Widget[] => (Array.isArray(value) ? [...new Set(value)].filter((one): one is Widget => typeof one === 'string' && Object.hasOwn(widgetNames, one)) : []);
/** A stored layout: unknown parts are dropped and new ones are added at the end, so that an old layout never hides them. */
export function readLayout(value: unknown): Layout { const raw = (value && typeof value === 'object' ? value : {}) as Partial<Layout>, order = known(raw.order); return { order: [...order, ...firstLayout.order.filter((one) => !order.includes(one))], hidden: known(raw.hidden) }; }
export function moveWidget(layout: Layout, widget: Widget, by: -1 | 1): Layout { const order = [...layout.order], at = order.indexOf(widget), to = at + by; if (at < 0 || to < 0 || to >= order.length) return layout; [order[at], order[to]] = [order[to], order[at]]; return { ...layout, order }; }
export const turnWidget = (layout: Layout, widget: Widget): Layout => ({ ...layout, hidden: layout.hidden.includes(widget) ? layout.hidden.filter((one) => one !== widget) : [...layout.hidden, widget] });
