# RSSOL Web

RSSOL(알바솔로몬)의 React/Vite 프런트엔드입니다.

## P00 로컬 반영 상태

- 원본: `UNIS-RSSOL/RSSOL-FE`
- 독립 개발 대상: `rssolplan/rssol-web`
- 로컬 위치: `D:\RSSOL\rssol-web`
- 기준 `main`: `33dbb002024e62d39fe96e976adf3068630cb4f3`
- 사용자가 clone한 소스에 P00 문서·설정을 반영하고 기존 커밋 이력과 별도 브랜치를 보존했습니다. 사용자는 자격증명 정리 후 비공개 대상 저장소의 main push를 승인했습니다.
- 과거 이력의 JWT는 만료 상태이며 현재 작업 트리에서는 토큰을 발견하지 못했습니다. 사용자의 자격증명 교체 확인 후 원본 이력은 보존합니다. 실제 서버의 키 폐기 여부와 기능 검증은 이번 파일 검사로 확인하지 않았습니다.

## 구조

- `src/pages/`, `src/components/`: React 화면과 재사용 UI
- `src/services/`: API 통신과 인증
- `src/hooks/`, `src/utils/`: 공통 로직
- `src/mocks/`, `src/styles/`: 기존 목 데이터와 스타일
- `src/assets/`, `public/`: 이미지·아이콘·글꼴
- `backup/`: 기존 백업 파일

## 로컬 개발 안내 — P01에서 실행

`package.json`과 기존 npm lockfile을 사용합니다. `Dockerfile`은 Node.js 22를 사용하며 로컬 지원 버전은 P01에서 검증합니다.

```powershell
Copy-Item .env.example .env.local
# 아래 명령 실행 전에 .env.local 값을 검토합니다.
npm ci
npm run dev
```

| 변수 | 설정 |
| --- | --- |
| `VITE_API_URL` | 로컬 API origin. `src/services/Api.js`가 `/api/`를 붙이므로 `/api`를 중복 입력하지 않습니다. |
| `VITE_API_BASE_URL` | OAuth 백엔드 origin. 콜백 경로 `/api/auth/kakao/callback`이 붙습니다. |
| `VITE_ENABLE_DEV_LOGIN` | 로컬 개발 시험 로그인 표시 여부. 기본 `false`, Vite 개발 모드에서만 적용됩니다. API도 별도 시험 로그인 허용이 필요합니다. |

기존 `.env.development`와 `.env.production`은 현재 main에서 삭제했습니다. 과거 이력과 다른 브랜치에는 남습니다. 실제 로컬 환경파일은 추적하지 않고 `.env.example`만 공유합니다. `VITE_*` 값은 브라우저에 포함되므로 비밀번호·client secret·서명키를 넣지 않습니다.

`VITE_USE_MOCK`은 기존 환경파일에 있었지만 현재 소스에서 참조되지 않아 예제에서 제외했습니다. P04부터 일반 API·개발 인증·갱신 주소를 같은 설정으로 사용하며 과거 운영 주소 fallback은 제거했습니다. Kakao client 설정은 API가 담당합니다. 실행 전 API origin과 프런트 callback 허용 origin을 맞추고 실제 OAuth 등록·외부 인증은 별도로 검증합니다.

- `npm run dev`: Vite 개발 서버, 기본 포트 5173
- `npm run lint`: ESLint
- `npm run build`: 프로덕션 빌드
- `npm run preview`: 빌드 결과 확인

자동 테스트 스크립트는 없습니다. 이번 P00에서는 의존성 설치·서버 실행·lint·빌드·기능 검증을 수행하지 않았습니다.

## P01 검증 결과 — 2026-12-07

- 기준 HEAD: `54bccb828d115f079da947ff779bc3602255c187`. 기존 lockfile로 `npm ci` 성공, `npm run build` 성공(큰 chunk 경고).
- `npm run lint`는 ESLint 9 flat config의 `Plugin "" not found` 오류로 중단됐습니다. P01에서는 구성이나 앱 코드를 변경하지 않았습니다.
- Vite 기동과 브라우저 로그인 초기 화면을 확인했습니다. 실제 OAuth와 로그인 이후 화면은 미검증입니다. `DevTokenService.js`는 운영 API 주소가 고정되어 있어 시험 계정을 해당 UI로 전송하지 않았습니다.
- 로컬 API 연결은 `VITE_API_URL=http://localhost:18080`, `VITE_API_BASE_URL=http://localhost:18080`을 사용합니다. CORS 검증 시 웹 주소도 `http://localhost:5173`을 사용합니다. 별도 개발 토큰 경로의 고정 주소는 후속 수정이 필요합니다.
- 급여 서비스의 summary 경로와 BE total 경로 불일치를 발견했습니다. 자세한 기능 대조·재현 절차·로그는 로컬 `D:/RSSOL/p01-evidence/P01-REPORT.md`에 있습니다. 전체 UI 통합 통과로 표시하지 않습니다.

## 배포 제한

2026-12-02 push 준비 시 대상 저장소가 비공개이고 GitHub Actions가 비활성화되었으며 저장소 웹훅이 없음을 API로 확인했습니다. 조직 GitHub App은 chatgpt-codex-connector만 확인되었습니다. GitHub 밖의 서비스 설정은 직접 조회하지 않았습니다. 자동 배포 설정을 새로 활성화하거나 운영 배포를 수행하지 않습니다.

## P04 인증·매장·역할 보완 — 2026-12-09

- 일반 API·개발 인증·갱신은 `VITE_API_URL` origin을 사용합니다. OAuth 시작/교환만 `VITE_API_BASE_URL`(미설정 시 같은 API origin)을 사용합니다. 운영 API의 고정 fallback은 제거했습니다. `/api`는 origin 값에 포함하지 않습니다.
- 로컬 개발 로그인은 Vite 개발 모드와 `VITE_ENABLE_DEV_LOGIN=true`가 모두 필요합니다. 서버도 별도 `AUTH_DEV_TOKEN_ENABLED=true`로 시험 환경에서만 허용해야 합니다. 배포 build에서는 이 웹 로그인 폼이 활성화되지 않습니다.
- Kakao 로그인은 API `/api/auth/kakao/login`에서 시작합니다. 프런트 origin의 `/auth/kakao/callback`을 BE `AUTH_ALLOWED_ORIGINS`·`AUTH_FRONTEND_CALLBACK_URL`과 Kakao API callback 등록에 맞춥니다. 프런트 Kakao client ID는 더 이상 필요하지 않습니다.
- 콜백은 PKCE verifier·state를 sessionStorage에서 1회 확인하고 URL을 정리한 뒤 짧은 ticket을 POST `/api/auth/exchange`로 교환합니다. access/refresh token은 응답 body로만 받으며 URL·콘솔에 기록하지 않습니다. 실제 Kakao 계정의 외부 인증 성공은 별도 확인이 필요합니다.
- 모든 보호 화면은 서버 `/api/auth/me`의 현재 매장·역할·소속으로 가드합니다. 미소속은 온보딩으로, 타 역할 경로는 현재 역할 홈으로 이동합니다. 오류 상태에는 재확인·로그아웃을 제공합니다.
- 로그아웃·계정 전환은 인증값과 계정별 화면 캐시를 비우며, 이전 계정의 지연 응답과 로그아웃 중 갱신 결과는 적용하지 않습니다. 매장 전환·소속 삭제 후에도 기존 매장 화면을 재사용하지 않습니다. 서버 로그아웃 요청이 실패해도 로컬 세션은 종료합니다.
- 앱 WebView에는 `RSSOL_AUTH/session` 및 `RSSOL_AUTH/logout` 정형 메시지로 변경을 알립니다. 앱의 허용 origin·토큰 검증은 모바일 P04 변경과 함께 검증해야 합니다.
- 검증: `node --test tests/auth.test.mjs` 15건 통과, 수정 대상 ESLint 통과, `npm run build` 성공(기존 큰 chunk 경고). 전체 lint는 기존 22개 파일의 63개 규칙 오류가 남습니다. 과거 Plugin 구성 오류는 기존 설치 의존성으로 고쳤으며 의존성·lockfile은 변경하지 않았습니다.
- 명령 로그는 `D:/RSSOL/p04-evidence/web-*`에 남겼습니다. 루프백 개발 서버의 실제 UI/API 통합 검증은 P04 보고서에 별도로 기록합니다. 이번 작업에서 원격 push·운영 배포는 하지 않습니다.

## P05 공통 근태·서버 동기화 — 2026-12-09

- 홈의 출퇴근은 `POST /api/attendance/commands`에 `requestId`(UUID), `storeId`, `action`, `source=WEB`, `clientObservedAt`(offset 포함)을 보냅니다. 활성 매장과 사용자 ID는 `/api/auth/me`에서 확인하며 서버가 계정·소속·요청 내용과 상태 전이를 검증합니다. `source`는 입력 경로 정보이며 위치나 현장 인증을 의미하지 않습니다.
- 전송 전에 `rssol.attendance.pending.v1:<userId>:<storeId>`와 요청별 journal에 envelope를 저장합니다. 토큰·프로필·좌표는 복사하지 않습니다. 응답이 유실되면 `GET /api/attendance/requests/<requestId>?storeId=`로 처리 여부를 확인합니다. 새로고침·재연결·화면 복귀는 조회만 수행하며 과거 요청을 자동 POST하지 않습니다.
- D10 사용자 선택에 따라 receipt가 없음을 확인한 경우에만 **지금 시각으로 다시 요청**을 제공합니다. 사용자가 온라인에서 다시 누르면 새 UUID·새 관측 시각을 만들고 서버 수신 시각으로 처리합니다. 이전 미확인 envelope는 별도 보존하며 미확인 건수로 표시합니다. 과거 기기 관측 시각을 근무 인정 시각으로 소급 적용하지 않습니다.
- 적용/거절 receipt를 확인해도 화면은 과거 receipt의 snapshot으로 복원하지 않습니다. `GET /api/attendance/today?storeId=`와 `GET /api/attendance/records?storeId=&startDate=&endDate=`의 최신 서버 원장을 다시 조회합니다. 홈에 실제 출퇴근 시각·근무일·최근 7일 서버 기록을 근무표와 구분해 표시하며 전송 중/처리 확인 대기/서버 기록을 구분합니다.
- 연속 탭은 진행 중 작업을 공유합니다. P04의 세션 버전과 계정·매장별 저장 경계를 유지해 다른 계정의 늦은 응답이 기록을 지우거나 화면에 적용되지 않게 합니다. 다른 탭의 새 pending을 이전 요청의 응답으로 지우지 않습니다. 저장소 접근 실패 시 추적할 수 없는 새 요청을 전송하지 않습니다.
- 기존 기기 기록·전역 AsyncStorage·기존 localStorage 설정은 삭제하거나 서버로 자동 이관하지 않습니다. 요청별 journal/미확인 기록의 정리 정책은 D13 후속 검토 대상이며 이번 구현은 자동 삭제하지 않습니다. D09 위치 기준과 D12 정정 정책, 네이티브 위치·NFC 검증은 별도 단계입니다.
- 검증: `node --test tests/auth.test.mjs tests/attendance.test.mjs` 29건 통과(신규 근태 회귀 14 + 기존 인증 15), 변경 대상 ESLint 통과. Vite production build는 환경파일을 읽지 않는 별도 runner(`envDir:false`)와 명시적 로컬 API 설정으로 성공했습니다(기존 큰 chunk 경고). 로그는 `D:/RSSOL/p05-evidence/web-*`입니다. 실제 API·브라우저·앱과의 통합 확인은 P05 보고서에 별도로 기록하며 이 Node 회귀만으로 통합/실기기 성공으로 표시하지 않습니다.

## P06 위치 확인·근태 정정 — 2026-12-09

- 출근·퇴근 모두 서버 확인된 매장 위치를 먼저 읽고 단발 `navigator.geolocation.getCurrentPosition`으로 새 위치를 받습니다. 캐시 재사용 없이 고정밀 위치를 요청하며 권한 거절·위치 수신 불가/기능 꺼짐·시간 초과·미지원/비보안 환경·잘못된 좌표·정확도 부족·오래된 관측을 구분해 안내합니다. 브라우저는 위치 기능 꺼짐과 수신 불가를 개별 식별할 수 없어 같은 안내로 표시합니다.
- D09 선택은 반경100m, 보고 정확도50m 이하, 관측 후30초 이내이며 출근·퇴근에 모두 적용합니다. 웹은 서버의 policy를 읽어 사전 검사하고 최종 거리·시각·권한 판단은 서버 `/attendance/location-checks`가 수행합니다. `passed=true`의 유효한 `locationCheckId`만 `/attendance/commands`에 연결합니다. 위치 확인 실패는 출퇴근 완료로 처리하지 않고 근태 명령도 보내지 않습니다.
- D13에 따라 직원 위도·경도·정확도는 한 번의 위치 확인 요청 동안 메모리에서만 다룹니다. 원시 관측을 pending/journal/콘솔/새 화면 이력에 복사하지 않습니다. 저장하는 출퇴근 envelope에는 기존 메타데이터와 `locationCheckId`만 추가합니다. 기존 P05 envelope와 receipt는 그대로 읽을 수 있으며 재연결·새로고침은 결과/현재 원장 GET만 수행합니다. D10의 직접 새 시각 요청은 새 GPS 관측·새 확인 ID를 얻은 뒤 새 UUID를 생성합니다. 화면 이탈 후 도착한 위치는 새 요청에 사용하지 않으며, 재진입해도 과거 클릭을 복원하지 않습니다.
- 점주는 `/owner/store-settings`에서 저장된 주소와 위도·경도를 확인하고 `실제 매장 위치임을 확인`한 뒤 별도 위치 저장을 수행합니다. 기기 위치 입력은 확인 전 후보이며 자동 확정하지 않습니다. 일반 주소를 바꿨다면 주소를 먼저 저장하고 위치를 다시 확인해야 합니다. 매장 위치 수정은 서버의 OWNER 권한·활성 매장·expectedVersion 검증을 따릅니다. 주소 검색/외부 지도 API는 이번에 연결하지 않았고 키·검색 provider를 임의 채택하지 않았습니다. 직접 확인·확보한 좌표를 사용하는 경로이며 공급자별 비교는 P06 상위 보고서를 따릅니다.
- 홈의 `근태 정정 요청·이력`은 `/owner/attendance-corrections` 또는 `/employee/attendance-corrections`로 연결됩니다. 본인 근무표의 누락·실제 시각을 제안하고 사유를 제출하며, 승인 전에는 원장이 바뀌지 않습니다. 날짜의 원본·예정 근무·제안과 요청/처리 사유·처리자·시각을 표시합니다. 시각은 서버 LocalDateTime 문자열을 그대로 보내고 브라우저 timezone 변환으로 바꾸지 않습니다.
- 해당 매장 OWNER만 검토할 수 있고 본인 요청의 승인/거절은 제공하지 않습니다. 서버는 권한·원본 revision·현재 상태를 최종 확인합니다. 오래된 원본의409에는 재조회 안내를 제공하며 원본을 덮어쓰지 않습니다. 요청/검토 UUID는 응답 불명 시 같은 내용으로 재확인하고, 서버가 접수한 뒤 상세 조회만 실패했으면 새 요청을 만들지 않고 GET으로 확인합니다.
- 정정 전송을 누를 때 `rssol.correction.pending.v1:<userId>:<storeId>`에 원래 제안·사유·baseRevision·UUID를 먼저 보관합니다. 토큰·원시 좌표는 포함하지 않고 기존 기기 기록 키는 건드리지 않습니다. 새로고침/재진입 시 서버 MINE 목록의 requestId와 상세 GET으로 복구하며, 미수신 상태에서 자동 POST하지 않습니다. 동일 UUID의 내용을 바꾸거나 다른 대기 요청으로 덮지 않고 서버 결과를 확인한 뒤 해당 임시 대기 항목만 제거합니다. 전송 전 편집 초안은 메모리에만 있습니다. 같은 근무일의 서버 PENDING 요청이 이미 있으면 목록에서 결과를 확인하도록 안내합니다.
- 검증 명령: `node --test tests/auth.test.mjs tests/attendance.test.mjs tests/location-corrections.test.mjs tests/correction-screen.test.mjs`. 신규31+기존29=60건 회귀와 변경 대상 ESLint가 통과했습니다. 회귀는 정확도·age 경계, 위치 실패 차단, 유효 확인ID, 좌표 비영속화, 계정/화면 이탈 중 지연 위치, 기존 pending 복구, 새 시각 재요청 실패 시 원본 보존, 매장 위치 초안/저장 검증, 정정 시각/revision 보존·권한 오류·검토 중복/지연·영속 대기 복구를 검사합니다. 정정 화면은 실제 JSX를 기존 esbuild로 변환해 요청/검토 접수 후 상세 조회 실패 때 POST를 중복하지 않고 GET으로 복구하며, 새로고침 후 원 UUID 복구·자동 POST 없음과 계정 변경 후 후속 조회 중단도 검사했습니다. 로컬 mock 위치·API·hook 상태와 소스 factory 기반이며 실제 GPS·기기 권한·운영 지도 공급자 호출 성공을 의미하지 않습니다. 최종 production build와 실제 API·브라우저 검증은 `D:/RSSOL/p06-evidence/` 보고서를 따릅니다. 의존성·lockfile·원본 환경파일·기존 기기 기록은 변경하지 않았습니다.
- P06-A 확장 경계: 현장 측정·수동 좌표는 실사용 순수 helper `locationDraftFromCoordinates`와 `buildStoreLocationUpdate`를 함께 사용합니다. 후보가 바뀌면 확인 상태는 항상 해제하고, 주소 snapshot·입력 범위·확인·expectedVersion을 같은 builder로 검증합니다. 향후 네이버 공유 링크/매장명 검색 후보도 확인 전 편집 초안으로만 전달하고 현재 위치 조회/저장 서비스와 서버 권한·주소/version 검증을 재사용할 수 있습니다. P06에서는 네이버 URL 파싱·외부 검색·매장명/업종 자동 저장·온보딩 UI 변경·키 호출을 구현하지 않았습니다.

## P06-A 매장 검색·점주 등록 — 2026-12-09

- 점주 온보딩과 내 매장 추가 등록은 공통 `StoreCandidateEditor`를 사용합니다. 소상공인시장진흥공단의 주변 상가 정보를 서버 `GET /api/store-candidates`로 조회하고 이름·주소·업종·좌표 후보를 선택한 뒤 직접 수정할 수 있습니다. 같은 이름의 매장도 주소별로 구분하며 결과의 기준월·부분 조회·다음 페이지를 표시합니다. 다음 페이지는 사용자가 직접 누를 때 조회합니다.
- 검색은 이름 2~80자, 중심 위도·경도, 반경 1~2000m를 사용합니다. `내 위치 주변 검색`을 누를 때만 기기 위치를 한 번 받아 검색 중심으로 전달하며 등록할 매장 좌표로 자동 복사하지 않습니다. 검색 중심·검색 결과·공급자 ID·네이버 링크는 컴포넌트 메모리에만 유지합니다. 공급자 키는 웹에 두지 않습니다.
- 네이버 공유 링크는 허용된 HTTPS 지도 호스트의 외부 참고 링크로만 제공합니다. 브라우저·서버에서 링크를 가져오거나 파싱해 자동 입력하지 않습니다. 네이버 지도 정보를 자동 복제하는 흐름을 구현한 것으로 표시하지 않으며, 자동 입력의 실제 공급자는 소진공입니다. 검색 실패·키 미설정503에서도 본인 매장 정보를 직접 입력해 등록할 수 있습니다.
- 선택한 후보는 위치 확인 전 초안입니다. 주소·위도·경도 수정은 확인 체크를 해제합니다. P06과 공통인 `buildConfirmedStoreCoordinates`로 좌표 범위와 명시 확인을 검증합니다. `위치는 나중에 설정하기`로 좌표를 비우고 등록할 수도 있으며, 출퇴근 위치 확인은 이후 매장 설정에서 실제 위치를 확인해야 사용할 수 있습니다.
- 두 등록 화면은 `POST /api/owner-registrations`에 동일한 등록 계약을 사용합니다. 서버는 매장·점주 소속·활성 매장·운영 설정·선택적 확인 좌표를 한 트랜잭션으로 처리하므로 추가 등록 뒤 별도 활성 매장 PATCH를 보내지 않습니다. 성공 시 P04의 세션 경계를 갱신해 이전 매장 화면 캐시를 재사용하지 않습니다.
- 전송 전에 계정별 `rssol.owner-registration.pending.v1:<userId>`에 버전·UUID·SHA-256 본문 해시만 저장합니다. 전화번호·사업자번호·주소·좌표·후보 원본·토큰은 대기 기록에 복사하지 않습니다. 결과가 불명확하면 같은 UUID의 GET으로 확인하며, 새로고침·재연결에서 자동 POST하지 않습니다. 사용자가 직접 다시 누를 때 GET 미완료와 동일 본문 해시를 확인한 뒤 같은 UUID로만 재시도합니다. 새로고침 후 원래 입력은 보관하지 않으므로 동일하게 다시 입력해야 합니다. 확정된400/422 입력 거절은 수정 가능한 상태로 돌아갑니다.
- 새 native 등록·검색 버튼은 `src/styles/storeRegistration.css`의 전용 클래스로 기본44px/주요48px 높이와 padding·색상·border·키보드 focus·disabled 상태를 지정합니다. 기존 전역 버튼 reset과 다른 화면은 변경하지 않습니다. 매장 추가 성공 안내는 매장명·주소 없이 완료/위치설정 여부 두 boolean router state로 세션 경계 재진입까지 전달하며, 표시 후 router state를 비웁니다.
- 실제 JSX handler 회귀를 포함한 기존60+신규18=78건과 변경 대상 ESLint를 통과했습니다. 위치 단발 요청·후보 선택/수정·지연 검색 무시·검색 실패의 수동 흐름·당시 중복 클릭·응답 유실/GET 복구·새로고침의 자동 POST 금지·동일 UUID 재시도·세션 전환·StrictMode 지연 인증·초기 인증 재조회·오프라인 차단·세션 경계 이후 일회성 완료 안내를 검증합니다. `envDir:false`와 명시적 루프백 API 설정의 production build가 성공했으며 기존 큰 chunk 경고는 남습니다. 로그는 `D:/RSSOL/p06a-evidence/web-*`입니다. 실제 공급자/API/브라우저 검증과 공급자 정책 검토는 상위 P06-A 기록을 따르며 이 Node 회귀만으로 실기기 GPS 성공을 의미하지 않습니다. 의존성·lockfile·원본 환경파일은 변경하지 않았습니다.

## P07 가능시간·근무표 생성·확정 — 2026-12-09

- 기존 근무표 메뉴와 `/owner/schedule/add`, `/owner/schedule/list`, `/owner/schedule/candidate`, `/owner/schedule/my`, `/owner/schedule/gen`, `/employee/schedule/modifying`는 공통 `ScheduleWorkspace`를 사용합니다. 목록·선택한 요청·제출·정책·후보·확정 상태는 새 `/api/schedule-plans`에서 읽습니다. 선택한 요청 ID만 `?plan=<id>`에 남겨 새로고침 후 다시 조회하며, 기존 전역 `scheduleConfig`나 Redis 후보 key를 새 흐름의 근거로 사용하지 않습니다. 이전 캐시와 DB 자료를 서버로 자동 이관하는 동작을 추가하지 않았습니다.
- 점주는 시작·종료 날짜와 시간대별 필요 인원을 명시하여 1~31일 요청을 등록합니다. `expectedStoreId`에 화면에서 확인한 매장 ID를 필수로 보내고 본문 해시에도 포함합니다. 서버가 사용자 잠금 후 최신 활성 매장을 다시 비교하므로 다른 기기에서 매장을 바꾼 경우 다른 매장에 요청을 쓰지 않습니다. 목록 조회 도중 매장이 바뀌어도 이전 화면·초안을 쓰지 않고 매장 상태 재확인을 안내합니다. 저장된 매장 설정의 운영 시각은 편집 초깃값으로만 사용하며 09~18시나 1명을 임의로 채우지 않습니다. 0명 시간대는 허용하지만 요청 전체에 한 자리 이상은 필요합니다. 이 요청은 직원 근무표 메뉴의 목록에 표시하며 별도 외부 알림 발송을 보장하는 기능은 P08입니다.
- 직원은 요청별 절대 날짜·시각 블록을 여러 개 제출합니다. 떨어진 시간대를 합치거나 시간 단위로 반올림하지 않고, 자정을 넘는 구간은 종료 날짜도 직접 입력합니다. 빈 목록은 `가능시간 없음으로 제출`을 눌렀을 때 명시적 제출이 되며 미제출과 구분합니다. 사용자/매장 ID는 인증에서 확인하고 `memberId`는 서버의 매장 소속 ID만 사용합니다. 이름으로 직원을 매칭하지 않습니다.
- D08 사용자 선택에 따라 가능시간과 주간 상한은 필수, 최소 인원 부족만 경고 후 점주의 명시 확인으로 확정할 수 있습니다. 상한은 공통 또는 직원별로 직접 입력하며 기본 숫자는 없습니다. 0시간은 신규 배정하지 않는 값입니다. 주간은 이 매장의 월~일 예정 구간 합계·휴게 차감 전이며 기존 확정 근무도 검사합니다. 야간22~06, 전체 배정시간 편중→야간시간 편중 순서를 화면에 설명합니다. 법적 근로시간이나 급여 산정의 검증으로 표시하지 않습니다.
- 서버 날짜를 그대로 보여 주며 UTC나 현재 주의 요일로 날짜를 다시 조립하지 않습니다. 점주는 자리별 직원·미배정·고정을 편집하고 수동 배정안을 저장하여 재검사합니다. 미저장 편집·필수 조건 위반·변경된 기존 근무·직원 명단 변경은 확정을 막거나 재생성을 안내합니다. 부족 인원 수·구간별 사유·직원별 이번 배정/야간 시간을 표시합니다. 고정도 필수 조건을 우회하지 않으며 탐색 한도와 미배정 경고를 숨기지 않습니다.
- 직원은 확정된 요청에서 `확정된 내 근무` 목록을 확인합니다. `View.myConfirmedShifts`의 실제 본인 WorkShift 구간을 전부 보여 주므로 같은 날 떨어진 복수 근무와 다음 날 종료하는 근무도 보존합니다. 서버에서 성공적으로 조회한 빈 배열은 `확정된 내 근무가 없습니다`로, 필드 미수신·조회 실패는 실패 안내로 구분합니다. `확정 근무 다시 조회`는 GET만 수행하고 재조회 중에는 이전 목록을 비워 오래된 근무를 새 결과처럼 남기지 않습니다. 일반 캘린더 대신 이 서버 확정 목록을 요청의 주 조회 화면으로 사용합니다.
- 요청 등록과 확정 전에 계정·매장·작업별 `rssol.schedule-plan.pending.v1:*` 키에 버전·UUID·본문 SHA-256만 저장합니다. 키 namespace는 유지하고 내부 record는 version2이며, 생성 해시는 필수 `expectedStoreId`를 포함합니다. 이전 version1 생성 기록은 UUID GET으로만 복구하고 결과가 없으면 새 형식으로 바꾸어 전송하지 않고 보존합니다. 직원 이름·가능시간·배정안·주간 상한·토큰은 기기에 복사하지 않습니다. 응답 유실은 UUID GET으로 복구하고, 새로고침·재연결에서 자동 POST하지 않습니다. 사용자가 다시 누른 동일 입력만 원 UUID로 재시도합니다. 확정 영수증을 확인한 뒤 상세 조회만 실패해도 확정 상태를 유지하여 새 확정을 보내지 않습니다.
- P04의 세션 버전·매장 경계를 유지하고 지연 조회·이전 선택 요청의 결과를 적용하지 않습니다. 즉시 ref 잠금과 native 버튼으로 중복 클릭을 막습니다. 버튼은 P07 전용 CSS의44/48px 규칙으로 기존 `button { all: unset }` 영향을 차단하고, 고정 헤더 아래에 내용을 배치합니다. 새 HTTP422의 구조화된 배정 사유만 타입 제한하여 전달하며 Axios 헤더·config·원문 오류는 전달하지 않습니다.
- 기존78+신규21=99개 Node 회귀와 대상 ESLint가 통과했습니다. 날짜·떨어진/야간 구간, 명시 인원·상한, UUID 동일 재시도·GET 복구, 기록 저장 실패·세션 변경·오프라인·StrictMode·동시 클릭·수동 편집·부족 확인·확정 후 상세 실패·지연 선택 변경·원격 활성 매장 변경·이전 생성 대기의 GET 전용 복구·직원 복수/야간 확정 목록과 빈 재조회 시 오래된 목록 제거·안전한 오류 전달을 검증합니다. 실제 JSX의 handler를 기존 esbuild로 변환한 모의 실행도 포함하며 실제 브라우저·DB·실기기 검증을 대신하지 않습니다. `envDir:false`와 명시적 루프백 설정의 build 및 전체 통합 검증 결과는 `D:/RSSOL/p07-evidence/`를 따릅니다. 의존성·lockfile·실제 환경파일은 변경하지 않았습니다.
