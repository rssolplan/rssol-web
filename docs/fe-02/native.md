# 앱·WebView 13개 프레임

아래 경로의 공통 접두사는 `/api`다. 서버에 연결하는 앱 화면은 Bearer 세션과 `GET /auth/me`의 사용자·활성 매장으로 조회한다. 계정·화면이 바뀐 뒤 도착한 이전 응답은 표시하지 않는다. `401/403`은 다시 로그인하거나 소속 확인, 매장 불일치·`409`는 최신 매장·원장을 다시 조회하는 경로다.

| Figma | 화면·동작 | 계약·주요 필드 | 성공·실패 후 확인 |
| --- | --- | --- | --- |
| 3:25 | 로그인·세션 복원 | 카카오 웹 로그인→일회용 코드 교환→웹 origin에서 `RSSOL_AUTH/session`. 앱은 `GET /auth/me`의 `userId`와 토큰 주체를 확인한다. 만료 시 `POST /auth/refresh-token`을 사용한다. | 개발용 이메일 로그인·서버 세션 확인. 공급자 실제 로그인과 휴대폰 복귀는 별도 기기 점검. |
| 3:42 | GPS 출근·퇴근 | `GET /attendance/today?storeId`, `GET /stores/{storeId}/location`, `POST /attendance/location-checks`에 매장·좌표·정확도·관측시각. `passed/checkId` 확인 뒤 `POST /attendance/commands`에 UUID·매장·종류·GPS·관측시각·checkId. | 완료 응답 및 서버의 당일 원장을 다시 읽는다. 사용자 위치 좌표는 대기 요청에 보관하지 않는다. |
| 8:3253 | 출근 저장 뒤 | 저장 결과의 `attendanceId/isCheckedIn/checkInTime`과 서버 당일 원장을 대조한다. 퇴근은 별도의 명시적 동작이다. | 응답이 유실된 출근을 같은 UUID의 GET 영수증으로 복구. 1건의 서버 출근을 확인. |
| 51:436 | 위치 권한 거절 | 위치 권한과 측정은 단말에서 처리한다. 권한 거절 시 위치 확인·출퇴근 POST가 실행되지 않는다. | 단위 테스트에서 권한 상태를 대체했다. 실제 OS 안내·설정 복귀는 FE-03. |
| 51:487 | 매장 범위 밖 | 서버 위치 확인 응답의 `passed=false/code/message`를 표시한다. | 격리 API에 범위 밖 위치를 보내 출퇴근 명령 발생 0건 확인. |
| 51:538 | 연결 끊김·복구 | 서버 명령 전송 결과 불명은 계정·매장별 UUID로 `GET /attendance/requests/{requestId}?storeId`. | 영수증·당일 원장 GET, 404면 새 시각의 명시적 재요청을 안내한다. 연결 복구 때 자동 재전송하지 않는다. |
| 8:3101 | 내 기기 참고 설정 | 별칭·참고 시급은 계정 범위 AsyncStorage. 서버 지급/매장 값과 별개다. | 해당 계정의 재진입에서 복원. API 해당 없음. |
| 8:3204 | 근태 정정 | `GET /attendance/corrections/context?storeId&workDate`, 목록 `?storeId&scope=MINE`; `POST /attendance/corrections`에 요청 UUID·매장·근무일·baseRevision·제안 시각·사유. | 이력 재조회로 처리 확인. 점주 review 승인 후 직원 이력 및 급여 행의 approvedCorrectionId를 확인. 오래된 원장은 409 후 재조회. |
| 8:3314 | 기록 달력 | 날짜 선택은 로컬. 선택 날짜로 근태 상세·메모, 선택 월로 급여 기록에 진입한다. | 날짜·월 키만 전달한다. 달력 화면 자체는 API 해당 없음. |
| 8:3380 | 날짜별 기록·메모 | 서버 근태는 `GET /attendance/records?storeId&startDate&endDate`. 기기 메모 저장은 계정·날짜 범위 AsyncStorage. | 날짜를 다시 읽어 서버 출근·퇴근 원장을 확인한다. 로컬 참고 시각 편집은 서버 원장을 변경하지 않는다. |
| 8:3436 | 서버 근무기록·예상 급여 | `GET /payroll/work-records/me?year&month&expectedStoreId`와 선택한 6개 계산 스위치. `storeId/year/month/people/rows/calculation`을 검증한다. | 응답 뒤 활성 매장을 재검증한다. 본인 월별 보고서에 승인된 정정 ID가 반영됨을 확인. |
| 8:3551 | 기기 푸시 등록·해제·알림 진입 | `PUT /push/devices`에 `expectedStoreId/installationId/token`, `DELETE /push/devices/{id}`, `GET /push/status?expectedStoreId`의 devices·deliveries. 알림 목표는 storeId·targetType·targetId로 고정 경로에 연결한다. | 성공 직후와 화면 복귀 때 활성 매장과 상태 재조회. 현재 매장에서 서버가 확인한 이 설치의 등록 ID만 해제한다. 등록·해제 양쪽 서버 목록 변화를 확인. 실제 OS 권한·제공자 전달·수신은 FE-03. |
| 8:3577 | 앱 WebView 직원 홈 | 웹 홈 출퇴근 버튼→허용한 웹 origin의 `RSSOL_NAVIGATE/goToGPS`→세션이 있는 앱에서 GPS 화면 1회 진입. 복귀 시 정확한 웹 origin의 최상위 문서에 `rssol-native-attendance-return`을 전달한다. | 웹은 기존 근태 원장을 GET으로 갱신한다. 웹 자체의 출퇴근 POST를 동시에 실행하지 않는다. 단위 테스트로 메시지·반복 탭·복귀 조회를 확인했고 설치된 기기 동작은 FE-03에서 확인한다. |

재현 검사는 앱 저장소의 `tests/integration/native-api.cjs`에 있다. `FE02_API`를 격리된 로컬 서버 origin으로 설정하고 `node tests/integration/native-api.cjs <fixture-manifest.json>`을 실행한다. manifest의 native 묶음에 합성 owner·staff의 id, memberId, email과 storeId가 필요하다. 서버 푸시 발송은 꺼 두고 기기 위치·푸시 토큰만 시험값을 사용한다. 2026-12-11 실행에서 실제 앱 클라이언트의 HTTP 59건, 출퇴근 명령 2회, 응답 유실 후 영수증 조회 1회를 확인했다.
