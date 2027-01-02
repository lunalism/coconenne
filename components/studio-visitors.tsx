import type { ReactNode } from 'react';
import { VisitDevice } from '@/components/studio-visit-device';
import { DayColumns, RankBars } from '@/components/studio-charts';
import { Empty, Help, LoadError, Pill, Stat, StatGroup, Toolbar } from '@/components/studio-views';
import type { StudioRange } from '@/lib/admin/range';
import { analyticsEvents, countedHosts, pageLanguage, type AnalyticsStatus } from '@/lib/analytics/policy';
import type { Locale } from '@/lib/i18n/config';
import { countryRows } from '@/lib/analytics/countries';
import type { VisitorResult } from '@/lib/analytics/umami';
import s from '@/app/site.module.css';

// Studio → 방문 분석 (DEC-050). Umami estimates, kept visibly apart from the database records
// (orders, confirmed payments, verified downloads) shown on the other Studio pages.

const number = (value: number) => value.toLocaleString('ko-KR');
// Umami's "unique visitors" are hashes, not people, so counts carry no 명; views, visits and clicks are occurrences.
const count = number;
const times = (value: number) => `${number(value)}회`;

const deviceNames: Record<string, string> = { desktop: '데스크톱', laptop: '노트북', mobile: '휴대폰', tablet: '태블릿' };
const deviceName = (key: string) => deviceNames[key] ?? (key || '알 수 없음');
const languageNames: Record<Locale, string> = { ko: '한국어', en: '영어', ja: '일본어' };
const pageNames: Record<string, string> = { '/': '홈', '/books': '손글씨 교재', '/diaries': '다이어리', '/free-workbook': '무료 워크북', '/free-workbook/korean-handwriting': '무료 한글 교재 (영어 해설)', '/free-workbook/korean-handwriting-ja': '무료 한글 교재 (일본어 해설)', '/fonts/fumiune': '폰트 (FUMIUNE)', '/apps/mellow': 'Mellow', '/projects': '프로젝트', '/about': '소개' };
/** What a counted address is, with the language of the page: the same page in two languages is two rows. */
export function pageName(path: string) {
  const locale = pageLanguage(path), page = (locale === 'ko' ? path : path.slice(locale.length + 1)) || '/';
  const month = /^\/books\/bimoji-monthly-(\d{2})$/.exec(page)?.[1], korean = /^\/books\/korean-handwriting-(ja-)?(\d{2})$/.exec(page);
  const name = month ? `${Number(month)}월호` : korean ? `한글 교재 ${Number(korean[2])}월호 (${korean[1] ? '일본어' : '영어'} 해설)` : pageNames[page] ?? page;
  return locale === 'ko' ? name : `${name} · ${languageNames[locale]} 화면`;
}

export const visitorHelp = {
  visitors: 'Umami API가 “고유 방문자(unique visitors)”로 돌려주는 값입니다. Umami 문서에 따르면 쿠키나 로그인 정보 없이 사이트 ID·IP 주소·브라우저 정보(User-Agent)와 매월(UTC) 바뀌는 값으로 만든 해시로 같은 방문자를 구분합니다. 사람 수가 아닙니다. 같은 사람도 기기·브라우저·IP가 바뀌면 따로 세고, 월이 바뀌는 기간에는 두 번 셀 수 있습니다.',
  visits: '한 방문자의 연속된 활동 묶음 수입니다(Umami 기준).',
  pageviews: '집계 대상 공개 페이지(홈, 교재·다이어리 목록과 상품 상세, 무료 교재, 폰트 등)를 연 횟수입니다. 운영 화면·로그인·내 서재·주문 페이지는 집계하지 않습니다.',
  clicks: '무료 워크북 PDF 버튼을 누른 횟수입니다. 파일을 끝까지 받았는지는 알 수 없으므로 다운로드 완료가 아닙니다.',
  countries: 'IP 주소로 추정한 접속 국가별 고유 방문자 값입니다(IP 주소 자체는 분석 기록의 항목으로 저장하지 않는다고 Umami가 밝힘). VPN·프록시·회사 네트워크·통신사 경유 접속은 실제와 다른 나라로 보일 수 있습니다. 비율과 막대는 같은 기간 추정 방문자 전체를 100%로 한 고정 척도입니다. 국가별 값을 더하면 전체가 되는지는 Umami가 밝히지 않으므로, 나머지나 “알 수 없음”을 뺄셈으로 만들어 표시하지 않습니다. 그래서 목록의 비율 합은 100%보다 작을 수 있습니다.',
  provisional: 'Umami API 문서는 이 표의 값이 조회 수인지 고유 방문자 수인지 차원별로 밝히지 않습니다(“조회·이벤트 수 또는 고유 방문자 수”). 공개된 Umami v3.5.1 소스에서는 고유 방문자 수로 계산하지만, Umami Cloud에서 같은지는 확인하지 않았으므로 잠정 값으로 표시합니다. 비율이나 다른 표와의 합계로 쓰지 마세요.',
};

const estimateNote = <p className={s.notice} role="note"><strong>추정치</strong> · 방문 분석은 Umami가 집계한 추정 값입니다. 주문·입금·다운로드 수신 확인 같은 거래 기록(데이터베이스)과는 다른 출처이므로 서로 더하거나 비교해 매출을 계산하지 마세요.</p>;

function Unavailable({ code }: { code: string }) {
  if (code === 'not_configured') return <Empty>방문 분석 API가 설정되지 않았습니다. 사이트와 다른 운영 화면은 그대로 동작합니다.</Empty>;
  return <LoadError what="방문 분석 (Umami)" code={code} hint="Umami에서 값을 받지 못했습니다. 사이트와 다른 운영 화면은 그대로 동작합니다. 잠시 후 새로 고쳐 주세요." />;
}

function MetricTable({ id, title, note, head, rows, empty, provisional }: { id: string; title: string; note?: ReactNode; head: [string, string]; rows: [ReactNode, string][]; empty: string; provisional?: boolean }) {
  return <section className={s.chartCard} aria-labelledby={id}>
    <div className={s.chartHead}><h2 id={id}>{title}{provisional && <> <Pill tone="warn">잠정</Pill><Help label={`${title} 집계 방식`}>{visitorHelp.provisional}</Help></>}</h2>{note && <span className={s.meta}>{note}</span>}</div>
    {rows.length === 0 ? <p className={s.empty}>{empty}</p> : <div className={s.scroll}><table className={s.table}>
      <thead><tr><th scope="col">{head[0]}</th><th scope="col" className={s.num}>{head[1]}</th></tr></thead>
      <tbody>{rows.map(([name, value], index) => <tr key={index}><th scope="row">{name}</th><td className={s.num}>{value}</td></tr>)}</tbody>
    </table></div>}
  </section>;
}

/** Summary card: top five visitor countries, with counts and share of estimated visitors. */
export function VisitorCountries({ result, href }: { result: VisitorResult; href: string }) {
  return <section aria-labelledby="visitor-countries" className={s.studioSection}>
    <div className={s.chartHead}><h2 id="visitor-countries">방문 국가 상위 5 <span className={s.scope}>Umami 추정 · 선택 기간</span><Help label="방문 국가">{visitorHelp.countries}</Help></h2>
      <a href={href}>방문 분석 보기</a></div>
    {!result.ok ? <Unavailable code={result.code} /> : <RankBars id="visitor-countries-chart" title="방문 국가" note={`추정 방문자 ${count(result.data.visitors)} = 100% · 나머지·미상 미표시`}
      format={count} scale={result.data.visitors} empty="선택 기간에 집계된 방문이 없습니다." rows={result.data.visitors > 0 ? countryRows(result.data.countries, result.data.visitors, 5) : []} />}
  </section>;
}

export function VisitorsView({ path, range, result, keep }: { path: string; range: StudioRange; result: VisitorResult; keep?: Record<string, string> }) {
  return <div className={s.studioBody}>
    <Toolbar path={path} range={range} keep={keep} />
    {estimateNote}
    {!result.ok ? <Unavailable code={result.code} /> : <>
      <StatGroup label="선택 기간 방문 지표 (추정)">{[
        <Stat key="visitors" primary label="추정 방문자" value={count(result.data.visitors)} help={visitorHelp.visitors} detail="Umami 고유 방문자 추정 · 사람 수 아님" />,
        <Stat key="visits" label="방문" value={times(result.data.visits)} help={visitorHelp.visits} detail={`한 페이지만 보고 떠난 방문 ${times(result.data.bounces)}`} />,
        <Stat key="views" label="페이지뷰" value={times(result.data.pageviews)} help={visitorHelp.pageviews} detail="공개 페이지만" />,
        <Stat key="clicks" label={analyticsEvents.free_pdf_click.label} value={times(result.data.freePdfClicks)} help={visitorHelp.clicks} detail="다운로드 완료 아님" />,
      ]}</StatGroup>
      <DayColumns id="chart-pageviews" title="일별 페이지뷰" unit="Umami 추정 · 한국 시간" format={times}
        points={result.data.daily.map((day) => ({ day: day.day, value: day.pageviews }))} empty="선택 기간에 집계된 페이지뷰가 없습니다." />
      <div className={s.chartGrid}>
        <RankBars id="chart-countries" title="방문 국가" note={`IP 기반 추정 · 추정 방문자 ${count(result.data.visitors)} = 100% · 나머지·미상 미표시`} format={count} scale={result.data.visitors}
          empty="선택 기간에 집계된 국가가 없습니다." rows={result.data.visitors > 0 ? countryRows(result.data.countries, result.data.visitors, 10) : []} />
        <MetricTable id="table-devices" title="기기 종류" provisional note="Umami 집계 값" head={['기기', '값']} empty="선택 기간에 집계된 기기가 없습니다."
          rows={result.data.devices.map((row) => [deviceName(row.key), count(row.count)])} />
      </div>
      <div className={s.chartGrid}>
        <MetricTable id="table-pages" title="페이지별" provisional note="상위 10개만 · Umami 집계 값" head={['페이지', '값']} empty="선택 기간에 집계된 페이지가 없습니다."
          rows={result.data.pages.map((row) => [<><strong>{pageName(row.key)}</strong> <span className={s.meta}>{row.key}</span></>, count(row.count)])} />
        <MetricTable id="table-referrers" title="유입 경로" provisional note="외부 사이트 도메인만 · 상위 10개만 · Umami 집계 값" head={['출처', '값']} empty="선택 기간에 외부 유입이 집계되지 않았습니다."
          rows={result.data.referrers.map((row) => [row.key || '직접 방문·알 수 없음', count(row.count)])} />
      </div>
    </>}
    <p className={s.footnote}>추정 방문자: Umami의 고유 방문자 추정(쿠키 없이 IP·브라우저 정보·매월 바뀌는 값으로 만든 해시, 사람 수 아님) · 국가: IP 기반 추정(VPN 등은 부정확) · 기기·페이지·유입 표는 집계 방식이 확인되지 않은 잠정 값 · 무료 PDF는 버튼 클릭만 셉니다 · 운영 화면, 로그인, 내 서재, 주문 페이지, 주소의 검색어(?…)와 해시(#…)는 보내지 않습니다 · 기간은 한국 시간 자정 기준입니다 · 페이지별 표는 상위 10개뿐이라 언어별 합계로 쓸 수 없습니다.</p>
  </div>;
}

const settingPill = (value: 'set' | 'missing' | 'invalid', optional = false) =>
  value === 'set' ? <Pill tone="ok">설정됨</Pill> : value === 'invalid' ? <Pill tone="danger">형식 오류</Pill> : <Pill tone="muted">{optional ? '없음 (선택)' : '없음'}</Pill>;

type Collection = { status: AnalyticsStatus; /** Public pages by language; null = could not be read, left out = not asked. */ pages?: [Locale, number][] | null; checkedAt?: Date };
const placeName = ({ service, stage }: AnalyticsStatus['place']) => (service ? '운영 사이트' : stage === 'local' ? '로컬 시험' : '시험 사이트');

/** What is being counted, where, and by whom it is not: in words, for both modes. No figure here comes from Umami. */
export function AnalyticsCollection({ status, pages, checkedAt }: Collection) {
  const { service } = status.place, api = status.mode === 'api';
  const unread = !status.collecting ? '미수집' : api ? '위 표에서 확인' : '미확인 · Umami 대시보드에서 확인';
  return <div className={s.studioBody}>
    <section className={s.chartCard} aria-labelledby="analytics-now">
      <div className={s.chartHead}><h2 id="analytics-now">지금 상태</h2></div>
      <div className={s.scroll}><table className={s.table} data-analytics-now><tbody>
        <tr><th scope="row">방문 통계</th><td>{status.collecting ? <><Pill tone="ok">켜짐</Pill>{!service && ' 이 컴퓨터 안의 시험용 서버로만 보냅니다.'}</> : <><Pill tone="muted">미수집</Pill> 방문 기록을 보내지 않습니다.</>}</td></tr>
        <tr><th scope="row">이 사이트</th><td>{placeName(status.place)}{service ? '' : ' · 설정이 모두 있어도 실제 통계로 보내지 않습니다.'}</td></tr>
        <tr><th scope="row">세는 주소</th><td>{countedHosts.join(', ')} 에서 연 화면만</td></tr>
        <tr><th scope="row">방문자·페이지뷰</th><td>{unread}</td></tr>
        <tr><th scope="row">마지막 설정 확인</th><td>{checkedAt ? `${checkedAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })} (이 화면을 연 때)` : '미확인'}</td></tr>
      </tbody></table></div>
    </section>
    <section className={s.chartCard} aria-labelledby="analytics-device">
      <div className={s.chartHead}><h2 id="analytics-device">내부 방문 제외</h2></div>
      <VisitDevice collecting={status.collecting} />
    </section>
    <section className={s.chartCard} aria-labelledby="analytics-languages">
      <div className={s.chartHead}><h2 id="analytics-languages">언어별 수집 가능 페이지</h2><span className={s.meta}>방문 수가 아니라 페이지 수</span></div>
      {pages === undefined || pages === null ? <p className={s.meta}>미확인 · 공개 상품 목록을 읽지 못했습니다.</p>
        : <div className={s.scroll}><table className={s.table} data-analytics-languages><thead><tr><th scope="col">화면 언어</th><th scope="col">주소</th><th scope="col" className={s.num}>페이지</th></tr></thead>
          <tbody>{pages.map(([locale, total]) => <tr key={locale}><th scope="row">{languageNames[locale]}</th><td><code>{locale === 'ko' ? '/books' : `/${locale}/books`}</code></td><td className={s.num}>{number(total)}개</td></tr>)}</tbody></table></div>}
      <ul className={s.plainList}>
        <li>화면 언어는 방문자가 읽은 홈페이지의 언어입니다. 브라우저 언어나 접속 국가와 다를 수 있습니다.</li>
        <li>페이지뷰는 언어별로 더할 수 있습니다. 방문자 수는 더하지 마세요. 두 언어를 본 한 방문자가 두 번 들어갑니다.</li>
      </ul>
    </section>
  </div>;
}

/**
 * Hobby mode (DEC-051): Umami Cloud Hobby has no API, so Studio shows configuration only and links to the
 * owner's own Umami dashboard (Umami sign-in required). No figures, no embedded or public dashboard.
 */
export function AnalyticsStatusView({ status, pages, checkedAt }: Collection) {
  const off = !status.trackingSwitch ? '꺼짐 · 개인정보 처리방침과 설정이 준비될 때까지 끈 상태입니다.'
    : status.websiteId !== 'set' || status.scriptUrl !== 'set' || status.hostUrl === 'invalid' ? '켜기로 설정됐지만 사이트 ID나 스크립트 주소가 없거나 형식이 맞지 않아 수집하지 않습니다.'
    : `켜기로 설정됐지만 ${placeName(status.place)}라서 수집하지 않습니다.`;
  return <div className={s.studioBody}>
    <p className={s.notice} role="note"><strong>Umami Cloud Hobby</strong> · 이 요금제에는 API가 없어 Studio에 방문 수치를 표시하지 않습니다. 방문 수치는 Umami 대시보드에서 확인하세요(Umami 계정 로그인 필요). 방문 수치는 추정치이며 주문·입금·다운로드 같은 거래 기록과 다른 출처입니다.</p>
    <section className={s.chartCard} aria-labelledby="analytics-dashboard">
      <div className={s.chartHead}><h2 id="analytics-dashboard">Umami 대시보드</h2></div>
      {status.dashboardUrl
        ? <p><a className={s.studioAction} href={status.dashboardUrl} target="_blank" rel="noopener noreferrer">Umami 대시보드 열기 <span aria-hidden="true">↗</span><span className={s.srOnly}> (새 창)</span></a></p>
        : <Empty>{status.dashboard === 'invalid'
          ? '대시보드 주소(UMAMI_DASHBOARD_URL) 형식이 맞지 않습니다. https 주소만 쓰며, 공개 공유 링크(/share/…)는 쓰지 않습니다.'
          : '대시보드 주소(UMAMI_DASHBOARD_URL)가 설정되지 않았습니다. Umami에서 사이트를 연 화면의 주소를 넣으면 여기에 링크가 생깁니다.'}</Empty>}
    </section>
    <AnalyticsCollection status={status} pages={pages} checkedAt={checkedAt} />
    <section className={s.chartCard} aria-labelledby="analytics-config">
      <div className={s.chartHead}><h2 id="analytics-config">수집 설정</h2>
        {status.collecting ? <Pill tone="ok">수집 중</Pill> : <Pill tone="muted">수집 꺼짐</Pill>}</div>
      {!status.collecting && <p className={s.meta}>{off}</p>}
      <div className={s.scroll}><table className={s.table}>
        <thead><tr><th scope="col">항목</th><th scope="col">환경 변수</th><th scope="col">상태</th></tr></thead>
        <tbody>
          <tr><th scope="row">수집 스위치</th><td><code>COCONENNE_ANALYTICS_TRACKING</code></td><td>{status.trackingSwitch ? <Pill tone="ok">1 (켜기)</Pill> : <Pill tone="muted">꺼짐</Pill>}</td></tr>
          <tr><th scope="row">사이트 ID</th><td><code>UMAMI_WEBSITE_ID</code></td><td>{settingPill(status.websiteId)}</td></tr>
          <tr><th scope="row">추적 스크립트 주소</th><td><code>UMAMI_SCRIPT_URL</code></td><td>{settingPill(status.scriptUrl)}</td></tr>
          <tr><th scope="row">수집 서버 주소</th><td><code>UMAMI_HOST_URL</code></td><td>{settingPill(status.hostUrl, true)}</td></tr>
          <tr><th scope="row">대시보드 링크</th><td><code>UMAMI_DASHBOARD_URL</code></td><td>{settingPill(status.dashboard)}</td></tr>
        </tbody>
      </table></div>
    </section>
    <section className={s.chartCard} aria-labelledby="analytics-limits">
      <div className={s.chartHead}><h2 id="analytics-limits">Hobby 요금제 한도</h2></div>
      <ul className={s.plainList}>
        <li>월 100,000 이벤트: 페이지뷰 1회와 무료 PDF 버튼 클릭 1회가 각각 1건입니다. 한도에 이르면 Umami가 그 달 수집을 멈춥니다.</li>
        <li>보관 기간 6개월. 그보다 오래된 기록은 Umami 대시보드에서도 볼 수 없습니다.</li>
        <li>데이터 지역은 가입할 때 미국 또는 EU 중 하나를 고르며 나중에 바꿀 수 없습니다.</li>
        <li>API가 없으므로 Studio 요약에도 방문 국가 카드를 표시하지 않습니다.</li>
      </ul>
    </section>
    <section className={s.chartCard} aria-labelledby="analytics-scope">
      <div className={s.chartHead}><h2 id="analytics-scope">집계 범위</h2></div>
      <ul className={s.plainList}>
        <li>집계 페이지: 홈, 손글씨 교재 목록, 공개된 교재·다이어리·새 상품의 상세, 다이어리 목록, 무료 교재 3종, 폰트(FUMIUNE), Mellow, 프로젝트 목록, 소개. 세 언어 모두입니다.</li>
        <li>이벤트: {analyticsEvents.free_pdf_click.label}(위·아래 버튼 구분). 다운로드 완료가 아닙니다. 일본어 해설 무료 교재는 판매처로 가는 링크라 세지 않습니다.</li>
        <li>세지 않는 방문: 비공개 상품과 없는 페이지, 초안 미리보기, 시험 사이트, 자동화 시험, Studio를 연 브라우저.</li>
        <li>보내지 않음: 운영 화면, 데모, 로그인·인증, 내 서재, 주문 페이지, 주소의 검색어(?…)와 해시(#…), 이름·이메일·회원·주문 번호. 쿠키와 사용자 식별을 쓰지 않습니다.</li>
      </ul>
    </section>
  </div>;
}
