# AI 상담 정보 조회 (MCP)

전화 AI 상담원이 통화 중에 공개된 상품·가격·판매 상태·구매 주소·정책·연락처를 물어보는 읽기 전용 서버. 결정: DEC-143, DEC-144.

## 구성
- 주소: `POST /api/mcp/coco` (Streamable HTTP, 세션 없음, JSON 응답). 코드: `app/api/mcp/coco/route.ts` → `lib/mcp/server.ts`.
- 도구 7개: `lib/mcp/tools.ts`. 상품 계산: `lib/mcp/products.ts`가 홈페이지와 같은 함수 `lib/commerce/outside.ts`를 쓴다. 따로 적어 둔 가격표는 없다.
- Studio에서 등록한 상품: `lib/mcp/goods.ts`. 키를 확인한 뒤 `public.content_public`을 읽고, 홈페이지와 같은 함수 `goodsFrom`으로 공개 여부를 정한다. 공개하면 다음 질문부터 나온다. 조회 전용 시험 서버는 판매처 상품 페이지 11개만 답한다.
- 말에서 상품 조건 읽기: `lib/mcp/query.ts` (모르는 말은 추측하지 않는다).
- DB: 마이그레이션 33 `public.mcp_open()` 한 번으로 키 확인, 횟수 세기, 공개 정보 읽기를 함께 한다. 저장해 두는 사본이 없다.
- Studio: 설정 → AI 고객상담 (`/studio/settings/assistant`).

## 조회 전용 시험 서버 (DEC-145)
- 코드: `services/coco-lookup`. 별도 Netlify 프로젝트. 주소는 `POST /api/mcp/coco` 하나이고 나머지는 404. 시험 DB만 쓴다.
- 만들기: `node services/coco-lookup/bundle.mjs <새 폴더> <esbuild가 있는 폴더>`. 새 폴더에서 `netlify deploy --alias <이름>`은 초안(크레딧 없음), `--prod`는 15크레딧.
- 변수 3개: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `COCONENNE_ISOLATED_DATABASE=confirmed`. 운영 DB 주소와 비밀 키는 코드가 거절한다.
- 멈추기: Studio에서 조회 전체 끄기 → 키 폐기 → Netlify에서 이 프로젝트만 비활성화.

## 지키는 것
- 상품 종류는 학습 언어로 짐작하지 않는다. 판매 페이지의 종류나 Studio에 공개한 문구만 쓴다.
- 꺼 둔 항목의 정보는 다른 도구의 답에도 넣지 않는다. 고객지원 연락처를 끄면 정책 본문 속 연락처도 가린다.
- 비공개 상품은 이름, 수, 이유를 답하지 않는다.
- 가격이 없거나 판매처 비교에서 다르면 `price_unconfirmed`. 0이나 이전 가격으로 답하지 않는다.
- 사이트에서 판매를 멈춘 상품은 주소를 주지 않는다. 판매처가 멈췄다고도 말하지 않는다 (`storeState: not_known_here`).
- DB를 읽지 못하면 `temporarily_unavailable`과 안내 문장만 준다. 도구 목록은 그대로 나온다.
- 정책은 지금 시행 중인 판만. 초안, 예약, 미래 시행일은 나오지 않는다.
- 키는 SHA-256만 저장한다. 키 원문은 운영자 브라우저에서 만들어 한 번만 보인다. 기록하지 않는 것: 키, 발신 번호를 포함한 `X-KAT-*` 헤더, 질문, 답.
- 키에는 만료일을 둘 수 있다(마이그레이션 34). 만료·폐기·없는 키는 모두 같은 401이다.
- 1분 120번, 요청 16KB, 답 24KB, DB 대기 2.5초.
- 켜고 끄기: 전체와 5개 항목. 저장한 것이 없으면 모두 꺼짐이고, 더 엄격한 설정이 이긴다.

## 답의 상태
`ok`, `needs_clarification`, `not_found`, `unavailable`, `price_unconfirmed`, `temporarily_unavailable`. 사본을 두지 않아 `stale`은 쓰지 않는다. HTTP: 401 키 없음·틀림, 403 브라우저 요청, 405 POST가 아님, 413 너무 큼, 429 한도 초과.

## 시험
`tests/mcp.test.ts`, `tests/mcp-answers.test.ts` (종류, 스위치 32가지 조합, 비공개 정보, 신규 상품), `tests/mcp-scenarios.test.ts` (상담 상황 50개, 음성 시험이 아님), `tests/mcp-db.test.ts`, `tests/coco-lookup.test.ts` (조회 전용 서버), `tests/mcp.spec.ts`, 통합 시험 STUDIO-12.
