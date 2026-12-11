# FE-03 모바일 통합 검증

2026년 12월 11일에 점주와 직원의 모바일 웹, 앱 클라이언트, Spring API를 격리한 MySQL·Redis에 연결해 검증했다. 웹과 서버의 주요 흐름은 통과했다. Android 단말의 UI·권한·실측 GPS, 카카오 실계정 동의 후 복귀, 실제 푸시 수신과 외부 매장 검색 성공 경로는 미검증이다.

| 검증 대상 | 소스와 환경 |
| --- | --- |
| 웹 | 이 문서가 포함된 커밋. [FE-02 웹 PR](https://github.com/rssolplan/rssol-web/pull/3)의 `186d092`에서 키보드 조작, 메뉴 포커스와 입력 레이블을 수정했다. Node 22.24, Vite 7.1.7, Chromium을 사용했다. |
| API | [dfcbd35](https://github.com/rssolplan/rssol-api/commit/dfcbd355f6ca08bf693d87bcc9639f7ffc245f3d). JDK 17, MySQL 8.4.13, Redis 7.0.15에서 합성 매장과 계정을 사용했다. |
| 앱 | [9f76237](https://github.com/rssolplan/rssol-app/commit/9f7623753fbd820fdfbea5b833b638ed34013d10). Expo 54.0.38, React Native 0.81.5, WebView 13.15.0, 앱 1.0.0. Android용 Hermes 번들을 생성하고 Metro 응답을 확인했다. |

## 시나리오별 결과

| ID | 실행 결과 | 남은 확인 |
| --- | --- | --- |
| V01 화면 대조 | 최신 Figma 원본 58개가 FE-01에 저장한 시안과 바이트 단위로 일치했다. 웹 45개와 앱 13개를 360·390·430px에서 대조했다. 월·날짜 선택과 8번째 시간대 삭제, 하단 생성 버튼 접근을 확인했다. | 앱 화면 대조는 브라우저에서 수행했다. 로그인 버튼과 GPS 예외 안내의 위치 등 시각 차이를 화면별로 기록했다. |
| V02 인증 | 만료된 세션에서 401 뒤 로그인으로 이동하고, 계정을 바꿔 로그인하면 해당 역할의 홈·기본 이미지가 보인다. 통신 재시도와 카카오 인증 시작 302도 확인했다. | 카카오 동의·앱 복귀 |
| V03 역할·매장 | 점주·직원 홈과 프로필, 매장 전환, 다른 탭의 응답이 늦게 도착해도 새 매장이 유지되는지 확인했다. | 매니저 2개 화면은 표시 전용. 이번 출시에서 위임 보류 |
| V04 등록·소속 | 점주 등록·직원 가입과 매장 전환, 권한 밖 쓰기 거부, 퇴사 제한을 확인했다. 미퇴근·향후 확정 근무를 정리한 뒤에만 퇴사가 반영되고 기존 이력은 남았다. 외부 검색 503 뒤 수동 등록도 완료했다. | 외부 매장 검색이 정상 응답하는 환경 |
| V05 근무표 | 직원 가능시간 제출 → 점주 배정안 편집·확정 → 직원 조회를 브라우저와 서버 원장으로 대조했다. 월말·연말·윤일·자정 초과, 중복·응답 유실을 확인했다. 서로 다른 두 매장이 동시에 제출한 8건 모두 저장 후 버전이 1이었다. | 통과 |
| V06–V08 출퇴근 | 앱 서비스가 실제 서버로 출퇴근 명령 2개를 보냈다. 저장 응답 유실은 영수증 조회로 복구했고 재실행 때 신규 출퇴근 명령은 0개였다. 위치 미설정·미래·오래된 관측·낮은 정확도·반경 밖을 거부했고 정상 좌표만 통과했다. 통신 실패·계정 전환 뒤 출퇴근 원장을 확인했다. | 단말 위치 권한 거절·재허용, 실제 측위, 네트워크 단절·복귀 |
| V09 대타·정정 | 대타 수락까지 원래 배정을 유지하고 점주 승인 뒤에만 바뀌었다. 본인·동료의 정정 승인은 거부됐다. 한 건을 동시에 승인·거절한 결과는 200 한 건, 409 한 건이었고 원장과 이력이 일치했다. | 통과 |
| V10 기록·급여 | 근무 정정 후 급여 화면과 CSV에서 2시간 50분, 시급 12,600원, 예상 35,700원이 일치했다. 시급 미설정은 ‘미산정’, 서버 오류는 재조회 상태로 표시했다. | 통과 |
| V11 알림 | 읽음 처리·미확인 건수·상세 이동, 동일 설치의 계정 전환 후 푸시 등록 소유권과 오프라인 해제 복구를 확인했다. | 실제 알림 도착·탭·앱 복귀 |
| V12 Android | 앱 소스와 웹을 연결한 브라우저 검증에서 직원 홈 내비게이션 1개와 메뉴 열기를 확인했다. | 실제 폰에서 설치·WebView 왕복·뒤로가기·키보드·안전 영역 |
| V13 접근성 | 매장 설정·온보딩의 입력과 시간대 조작, 오류 설명을 수정했다. 점주·직원 메뉴에서는 Tab·Shift+Tab이 메뉴 안에서 순환하고 닫을 때 열었던 버튼으로 초점이 돌아오도록 고쳤다. | Android 키보드·스크린리더 |

## 근거

- [웹 45개 화면별 측정](evidence/web-visual.json) · [가입·캘린더](evidence/web-enrollment-calendar.webp) · [점주 화면](evidence/web-owner-workflows.webp) · [직원 화면](evidence/web-employee-workflows.webp) · [변경 전후](evidence/web-changes.webp)
- [앱 13개 화면별 측정](evidence/native-visual.json) · [대표 화면 비교](evidence/native-comparison.webp) · [GPS·근태](evidence/native-attendance.webp) · [기록](evidence/native-records.webp) · [급여·설정](evidence/native-payroll-settings.webp)
- [실제 통합 결과](evidence/integration.json) · [업무 시나리오·캡처 해시](evidence/workflows.json) · [배정·정정·급여 캡처](evidence/workflows.webp)

## 재현

모바일 브라우저 회귀 20개 묶음은 월·날짜 선택, 시간대 1→8→1, 마지막 행 삭제·고정 버튼, 점주·직원 메뉴의 양방향 키보드 초점, 입력 오류 연결을 포함한다. 웹 저장소에서 `npm run lint`, `node --test tests/*.test.mjs`, `npm run build`를 실행한다. Playwright Python과 Chromium을 설치한 뒤 `python tests/visual/mobile_smoke.py`로 브라우저 회귀를 실행할 수 있다. 시각 검사는 합성 응답을 사용한다. 실제 읽기·쓰기 검증에는 점주, 직원 두 명, 타 매장·복수 소속·소속 없는 계정을 분리해 사용했다.

API 234개, 웹 168개, 앱 156개의 자동 테스트가 통과했다. 모바일 브라우저에서는 점주 13개·직원 10개 인증 경로의 최종 재실행 API 응답 100건이 모두 200이었고 미처리 자바스크립트 예외는 없었다. 별도 실서버 시나리오 65개 HTTP 요청에서는 정상 및 예상된 401·403·409를 확인했다. 앱은 TypeScript와 Expo Doctor 18개 검사를 통과했다. 격리 서버 실행과 합성 계정 입력 형식은 [API 검증 안내](https://github.com/rssolplan/rssol-api/blob/dfcbd355f6ca08bf693d87bcc9639f7ffc245f3d/scripts/cloud/README.md)와 [앱 통합 검사](../fe-02/native.md)에 있다.

실제 폰을 연결한 PC에서 같은 앱 소스를 빌드해 남은 시나리오를 검증할 수 있다. [Android 실기기 확인 절차](android-device.md) · [Notion 실행계획](https://app.notion.com/p/41dc6d23b917811c84fdd50e47ba6ae8)
