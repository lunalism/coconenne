// What can be changed in Studio, per kind. Pure module. Layout, colours, spacing, the interactive demonstrations and the texts
// inside them are not here: those stay in the code.
import type { ContentKind, Field, FieldKind } from './content.ts';

const f = (group: string, shared = false) => (key: string, label: string, kind: FieldKind = 'text', more: Partial<Field> = {}): Field => ({ key, label, kind, group, ...(shared ? { shared: true } : {}), ...more });
const required = { required: true } as const;

export const homeSections = [{ value: 'projects', label: '지금 만들고 있는 것들 (프로젝트)' }, { value: 'shelf', label: '교재와 다이어리' }, { value: 'about', label: 'Chris 소개' }] as const;
export const shelfItems = [{ value: 'bimojiFree', label: '무료 일본어 손글씨 교재' }, { value: 'koreanFree', label: '무료 한국어 손글씨 교재' }, { value: 'monthly', label: '월간 교재 시리즈' }] as const;

const hero = f('첫 화면'), projects = f('프로젝트 영역'), shelf = f('교재와 다이어리 영역'), about = f('Chris 소개 영역'), search = f('검색과 공유');
const home: Field[] = [
  hero('statement', '메인 제목', 'text', { ...required, max: 90, hint: '첫 화면에서 가장 먼저 읽히는 한 문장입니다. 40자 안팎이 좋습니다.' }),
  hero('hero_label', '대표 앱 위의 작은 글', 'text', { ...required, max: 30 }),
  hero('hero_line', '대표 앱 한 줄 소개', 'text', { ...required, max: 60 }),
  hero('hero_text', '대표 앱 설명', 'long', { ...required, max: 260 }),
  hero('hero_more', '자세히 보기 버튼', 'text', { ...required, max: 40 }),
  hero('hero_store_url', 'App Store 주소', 'url', { ...required, hint: '언어마다 그 나라의 App Store 주소를 씁니다.' }),
  f('첫 화면', true)('hero_more_url', '자세히 보기 버튼이 여는 주소', 'url', required),
  f('영역 순서', true)('sections', '첫 화면 아래 영역', 'order', { options: homeSections, hint: '보일 영역과 순서입니다. 첫 화면(Mellow)은 항상 맨 위에 있습니다.' }),
  projects('projects_title', '제목', 'text', { ...required, max: 50 }), projects('projects_text', '설명', 'long', { ...required, max: 260 }), projects('projects_all', '모두 보기 링크', 'text', { ...required, max: 40 }),
  shelf('shelf_title', '제목', 'text', { ...required, max: 50 }), shelf('shelf_text', '설명', 'long', { ...required, max: 260 }), shelf('shelf_all', '모두 보기 링크', 'text', { ...required, max: 40 }),
  shelf('shelf_order', '보여 줄 교재와 순서', 'order', { options: shelfItems }),
  shelf('monthly_name', '월간 교재 이름', 'text', { ...required, max: 80 }), shelf('monthly_meta', '월간 교재 설명', 'text', { ...required, max: 100 }),
  shelf('bimoji_free_name', '무료 일본어 교재 이름', 'text', { ...required, max: 80 }), shelf('bimoji_free_meta', '무료 일본어 교재 설명', 'text', { ...required, max: 100 }),
  shelf('korean_free_name', '무료 한국어 교재 이름', 'text', { ...required, max: 80 }), shelf('korean_free_meta', '무료 한국어 교재 설명', 'text', { ...required, max: 100 }),
  shelf('diary_name', '다이어리 이름', 'text', { ...required, max: 60 }), shelf('diary_text', '다이어리 설명', 'long', { ...required, max: 260 }), shelf('diary_link', '다이어리 링크', 'text', { ...required, max: 40 }),
  about('about_title', '제목 (줄마다 한 칸)', 'lines', { ...required, max: 40 }), about('about_text', '소개 (문단마다 한 칸)', 'lines', { ...required, max: 300 }), about('about_more', '더 보기 링크', 'text', { ...required, max: 40 }),
  f('프로젝트 목록 페이지')('list_title', '목록 페이지 제목', 'text', { ...required, max: 40 }),
  search('meta_title', '홈페이지 검색 제목', 'text', { ...required, max: 90 }), search('meta_description', '홈페이지 검색 설명', 'long', { ...required, max: 200 }),
  search('list_meta_title', '프로젝트 목록 검색 제목', 'text', { ...required, max: 70 }), search('list_meta_description', '프로젝트 목록 검색 설명', 'long', { ...required, max: 200 }),
];

const notice = f('공지'), noticeAll = f('공지', true), links = f('외부 링크와 문의', true);
const site: Field[] = [
  noticeAll('notice_on', '공지 보이기', 'switch', { hint: '켜면 모든 페이지의 위쪽에 한 줄로 보입니다.' }),
  notice('notice_text', '공지 문구', 'text', { max: 140 }), noticeAll('notice_url', '공지를 누르면 여는 주소', 'url'),
  f('푸터')('footer_line', '푸터 소개 문구', 'text', { ...required, max: 120 }),
  links('social_names', '외부 링크 이름', 'lines', { max: 30, hint: '이름과 주소를 같은 순서로 넣습니다.' }), links('social_url', '외부 링크 주소', 'urls'),
  links('contact_url', '문의 링크가 여는 주소', 'url', { hint: '비워 두면 푸터의 사업자 정보로 이동합니다. 이메일은 mailto:주소 형식입니다.' }),
];

export const projectStates = [{ value: 'planning', label: '기획 중' }, { value: 'dev', label: '개발 중' }, { value: 'testing', label: '테스트 중' }, { value: 'soon', label: '출시 예정' },
  { value: 'released', label: '출시됨' }, { value: 'updating', label: '업데이트 중' }, { value: 'paused', label: '일시 중단' }, { value: 'archived', label: '보관' }] as const;
const intro = f('소개'), facts = f('정보', true), pictures = f('그림과 영상', true), out = f('링크', true);
const project: Field[] = [
  intro('name', '프로젝트 이름', 'text', { ...required, max: 60 }), intro('local', '이름 옆의 작은 글', 'text', { max: 30 }), intro('platform', '종류와 플랫폼', 'text', { ...required, max: 60, hint: '예: 영상 편집기 · macOS' }),
  intro('text', '한 줄 소개', 'long', { ...required, max: 180 }), intro('detail', '상세 소개 (문단마다 한 칸)', 'lines', { max: 800, hint: '상세 페이지에만 보입니다.' }),
  facts('status', '진행 상태', 'select', { ...required, options: projectStates }), facts('page_on', '상세 페이지 사용', 'switch', { hint: '끄면 목록에만 보이고 이름에 링크가 없습니다.' }),
  facts('category', '카테고리', 'select', { options: [{ value: 'app', label: '앱' }, { value: 'type', label: '서체' }, { value: 'tool', label: '개발 도구' }, { value: 'book', label: '교재와 기록' }, { value: 'other', label: '기타' }] }),
  facts('stack', '기술 스택', 'lines', { max: 40 }), facts('started_on', '시작일', 'date'), facts('released_on', '출시일', 'date'), facts('current_version', '현재 버전', 'text', { max: 30 }),
  f('정보')('update_note', '업데이트 정보', 'long', { max: 600 }),
  pictures('cover_media', '대표 그림', 'image', { hint: '가로 4 : 세로 3, 가로 1200픽셀 이상을 권합니다. 비율이 달라도 잘리지 않고 가운데에 들어갑니다.' }),
  f('그림과 영상')('cover_alt', '대표 그림 설명 (대체 텍스트)', 'text', { max: 160 }),
  pictures('icon_media', '아이콘', 'image', { hint: '정사각형 512픽셀 이상' }), pictures('gallery_media', '스크린샷', 'images'), pictures('video_media', '대표 영상 (올린 파일)', 'video'),
  pictures('video_url', '대표 영상 (외부 링크)', 'url', { hint: '큰 영상은 YouTube나 Vimeo에 올리고 주소를 넣는 편이 무료 한도에 맞습니다.' }),
  out('github_url', 'GitHub', 'url'), out('app_store_url', 'App Store', 'url'), out('play_url', 'Google Play', 'url'), out('website_url', '공식 홈페이지', 'url'),
  out('more_names', '기타 링크 이름', 'lines', { max: 40 }), out('more_url', '기타 링크 주소', 'urls'),
  search('meta_title', '검색 제목', 'text', { max: 70 }), search('meta_description', '검색 설명', 'long', { max: 200 }), f('검색과 공유', true)('share_media', '공유 그림', 'image', { hint: '1200 × 630픽셀' }),
];

const words = f('이름과 소개'), detail = f('상세 안내'), sheet = f('사양과 순서', true);
const product: Field[] = [
  words('title', '상품 제목', 'text', { ...required, max: 120 }), words('subtitle', '부제목', 'text', { max: 120 }), words('summary', '상품 소개', 'long', { max: 1200 }), words('detail', '상세 설명 (문단마다 한 칸)', 'lines', { max: 800 }),
  detail('features', '특징', 'pairs'), detail('audience', '추천 대상', 'lines', { max: 200 }), detail('usage', '사용 안내', 'lines', { max: 300 }), detail('contents', '상품 구성', 'pairs'),
  f('사양과 순서')('spec', 'PDF 규격', 'text', { max: 120 }), sheet('pages', '페이지 수', 'number'), sheet('sort', '표시 순서', 'number', { hint: '작은 숫자가 앞에 옵니다.' }),
  sheet('preview_media', '미리보기 그림', 'images', { hint: '올리면 기존 미리보기 대신 보입니다. 세로 1600픽셀 정도를 권합니다.' }),
  search('meta_title', '검색 제목', 'text', { max: 90 }), search('meta_description', '검색 설명', 'long', { max: 200 }),
];
const series: Field[] = [words('title', '시리즈 이름', 'text', { ...required, max: 80 }), words('lede', '목록 페이지 소개', 'long', { ...required, max: 500 }), words('note', '시리즈 공통 안내', 'long', { max: 600 }),
  search('meta_title', '검색 제목', 'text', { max: 90 }), search('meta_description', '검색 설명', 'long', { max: 200 })];
const edition: Field[] = [words('headline', '첫머리 (줄마다 한 칸)', 'lines', { ...required, max: 60 }), words('body', '소개 (문단마다 한 칸)', 'lines', { ...required, max: 400 }), words('closing', '맺음말', 'text', { ...required, max: 160 }),
  detail('features', '특징', 'pairs', required), detail('summary', '한 줄 요약', 'lines', { ...required, max: 60 }), detail('contents', '안에 담긴 구성', 'pairs', required)];
const colour: Field[] = [words('name', '색상 이름', 'text', { ...required, max: 30 }), words('text', '색상 설명', 'long', { max: 300 })];

const byKind: Record<ContentKind, readonly Field[]> = { home, site, project, product, series, edition, colour };
export const fieldsOf = (kind: ContentKind) => byKind[kind];
