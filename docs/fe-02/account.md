# 인증·가입·홈·프로필·매장

| 대상 화면 | 실제 요청·응답 | 범위·실패·재확인 |
| --- | --- | --- |
| 시작·로그인 (8:298, 3:2) | 카카오 로그인 시작·콜백 → 일회성 티켓과 PKCE 검증값을 POST /api/auth/exchange로 교환 → GET /api/auth/me의 activeStoreId·position·employmentStatus로 진입 | 로그아웃은 POST /api/auth/logout, 인증 갱신은 POST /api/auth/refresh-token. 카카오 앱 설정과 사전 등록한 복귀 주소가 필요하다. 네이버·구글은 서버 공급자 계약이 없어 준비 중으로 표시한다. |
| 역할 선택·점주 가입·운영 설정 (3:104, 11:66, 3:125, 8:214) | 점주가 매장명·주소·전화·사업자번호·입사일과 시간대·휴게를 확인하고 POST /api/owner-registrations. 동일 requestId 결과 조회로 매장과 설정 저장을 확인한다. | 주소 후보는 선택 사항이며 수동 입력을 지원한다. 위치 좌표를 제출하는 경우에는 사용자가 확인한 값만 보낸다. 요청 결과가 불명확할 때 기존 요청을 조회한다. |
| 매장 후보 검색·수동 수정 (3:125) | `GET /api/store-candidates`에 name, latitude, longitude, radiusMeters, page를 보낸다. SBIZ 응답의 items, page, hasNext, partial을 사용한다. | 잘못된 입력은 400, 공급자 미설정·일시 장애는 503이다. 확인한 후보 또는 직접 수정한 매장 정보를 점주 등록 요청에 사용한다. |
| 직원 가입 (3:204) | GET /api/banks로 실제 은행 id·name 조회. POST /api/auth/onboarding에 role=STAFF, storeCode, hireDate, 선택 입력인 bankId·accountNumber를 함께 전달한다. | 등록 후 /api/auth/me에서 활성 매장과 직원 역할을 재확인한다. 응답 유실 시 /api/mypage/active-store의 storeCode·position을 대조한다. 은행 조회 실패는 재시도할 수 있다. |
| 홈·매장 메뉴 (3:236, 5:555, 12:648, 12:2369) | GET /api/mypage/active-store, 역할별 /api/mypage/{owner,staff}/profile·stores와 근무·할 일·근태 API. PATCH /api/mypage/active-store/{storeId}로 매장 전환 | PATCH 성공 후 세션 범위를 갱신하고 홈을 다시 불러온다. 쓰기 결과가 불확실하면 현재 활성 매장을 확인한다. 이번 출시의 매니저 위임은 보류한다. |
| 점주·직원 프로필 (5:441, 8:2989) | GET/PUT /api/mypage/{owner,staff}/profile, GET/PUT /api/mypage/owner/store. 저장 응답의 프로필/매장 값으로 표시한다. 직원 전화번호 phoneNumber는 이메일과 별도 필드이고 급여 계좌가 없을 수 있다. | 웹은 PUT 시 화면에서 조회한 expectedStoreId를 전송하고 서버가 활성 매장과 대조한다. 소속 불일치·오류 시 편집 내용을 유지한다. 은행 선택은 실제 은행 id를 쓰며 미등록 계좌도 표시한다. |
| 등록 매장 관리 (5:349, 5:1334) | GET /api/mypage/{owner,staff}/stores + /api/mypage/active-store. 점주 추가 등록은 점주 등록 흐름을 공유하고 직원은 POST /api/mypage/staff/stores에 등록 코드·입사일을 전달한다. 소속 해제는 확인 후 DELETE /api/mypage/{owner,staff}/stores/{storeId}. | 응답 유실 시 등록 목록 조회로 가입/해제 결과를 확인한다. 서버는 퇴사 소속을 보존하고 목록에서 제외한다. 현재 매장 소속 해제 후 다음 소속으로 전환하거나 가입 화면으로 이동한다. |

실제 Vite·Spring·MySQL·Redis에 연결한 Chromium으로 점주 3단계 등록 이후 auth/me·owner/store·store-settings를 확인했다. 직원 은행 목록의 실제 ID로 가입했고, 계좌 없는 직원의 프로필 열기·전화 수정·재진입과 원래 이메일 보존을 확인했다. 두 번째 매장 가입·선택·해제 후 활성 매장 복구, 점주 프로필 수정·로그아웃도 확인했다. 세 가지 프로필/매장 PUT에 다른 expectedStoreId를 보내자 모두 403과 원본 보존을 확인했다. 활성 매장 PATCH를 서버에서 처리한 직후 브라우저 응답을 끊은 경우 GET으로 실제 선택을 확인했고 PATCH는 정확히 한 번 전송됐다. 실제 회원의 외부 카카오 동의 화면 통과는 별도 사용자 증거가 필요하다.

격리 서버의 카카오 로그인 시작은 공급자 동의 URL로 HTTP 302를 반환했다. SBIZ 키를 설정하지 않은 환경에서는 선택적 후보 검색이 503을 반환했고, 수동 등록 경로로 매장과 운영시간을 저장했다.
