# Figma 화면과 API 연결

58개 화면의 라우트와 실제 계약을 연결했다. 계약 문서에는 조회·변경 동작, 입력과 응답, 역할, 오류 처리, 저장 후 다시 읽는 대상을 정리했다. [FE-01 구현 위치와 캡처](../fe-01/README.md)

| Figma 화면 | 경로 | 연결·검증 기준 |
| --- | --- | --- |
| [로그인 · 3:2](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-2) | `/login` | [계정·매장 계약](account.md) |
| [온보딩 · 역할 선택 · 3:104](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-104) | `/onboarding` | [계정·매장 계약](account.md) |
| [온보딩 · 매장 등록 · 3:125](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-125) | `/onboarding` | [계정·매장 계약](account.md) |
| [온보딩 · 직원 등록 · 3:204](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-204) | `/onboarding` | [계정·매장 계약](account.md) |
| [온보딩 · 매장 운영 정보 · 8:214](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-214) | `/onboarding` | [계정·매장 계약](account.md) |
| [시작 화면 · 8:298](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-298) | `앱 진입` | 앱 시작 애니메이션. 로그인 상태 조회는 다음 화면에서 수행한다. |
| [온보딩 · 사장님 선택 · 11:66](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=11-66) | `/onboarding` | [계정·매장 계약](account.md) |
| [홈 · 3:236](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-236) | `/owner` | [계정·매장 계약](account.md) |
| [캘린더 · 3:401](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-401) | `/owner/calendar` | [캘린더·근무표 계약](calendar.md) |
| [할 일 · 3:561](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-561) | `/owner/todo` | [매장 운영·직원 업무 계약](operations.md) |
| [근무표 요청 목록 · 3:629](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-629) | `/owner/schedule/list` | [캘린더·근무표 계약](calendar.md) |
| [새 가능시간 요청 · 3:666](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-666) | `/owner/schedule/list` | [캘린더·근무표 계약](calendar.md) |
| [근무표 배정안 검토 · 3:743](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-743) | `/owner/schedule/candidate?plan={id}` | [캘린더·근무표 계약](calendar.md) |
| [대타·추가 인력 · 3:855](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-855) | `/owner/shift-changes` | [매장 운영·직원 업무 계약](operations.md) |
| [직원 관리 · 3:892](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-892) | `/owner/manage/employee` | [직원 상세·소속 관리 계약](employees.md) |
| [직원 상세 · 3:1003](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-1003) | `/owner/manage/employee/{userStoreId}` | [직원 상세·소속 관리 계약](employees.md) |
| [근무기록·예상 급여 · 5:2](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-2) | `/owner/manage/wage` | [매장 운영·직원 업무 계약](operations.md) |
| [근태 정정 · 5:255](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-255) | `/owner/attendance-corrections` | [매장 운영·직원 업무 계약](operations.md) |
| [알림 · 5:308](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-308) | `/owner/notification/home` | [매장 운영·직원 업무 계약](operations.md) |
| [매장 관리 · 5:349](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-349) | `/owner/mypage/managestore` | [계정·매장 계약](account.md) |
| [매장 설정 · 5:374](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-374) | `/owner/store-settings` | [매장 운영시간·위치 계약](store.md) |
| [마이페이지 · 5:441](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-441) | `/owner/mypage` | [계정·매장 계약](account.md) |
| [대타 요청 · 최종 승인 · 8:1054](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-1054) | `/owner/shift-changes?change={id}` | [매장 운영·직원 업무 계약](operations.md) |
| [주간 캘린더 · 12:382](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-382) | `/owner/calendar` | [캘린더·근무표 계약](calendar.md) |
| [매장 전환 메뉴 · 12:648](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-648) | `/owner → 매장 메뉴` | [계정·매장 계약](account.md) |
| [매니저 · 홈 · 87:122](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=87-122) | `/owner` | 이번 출시의 매니저 권한 위임 보류. 점주·직원 역할로 운영한다. |
| [매니저 · 마이페이지 · 87:216](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=87-216) | `/owner/mypage` | 이번 출시의 매니저 권한 위임 보류. 점주·직원 역할로 운영한다. |
| [월간 캘린더 · 108:4](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-4) | `/owner/calendar` | [캘린더·근무표 계약](calendar.md) |
| [월 선택 · 팝업 · 108:323](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-323) | `/owner/calendar` | 월 선택 팝업은 화면 상태로 동작한다. 선택한 월의 근무는 월간 화면에서 조회한다. |
| [날짜 선택 · 팝업 · 108:324](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-324) | `/owner/calendar` | 날짜 선택과 취소는 로컬 동작이다. 확정한 날짜의 근무는 캘린더에서 조회한다. |
| [시간표 생성 · 126:7](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=126-7) | `/owner/schedule/add` | [캘린더·근무표 계약](calendar.md) |
| [홈 · 5:555](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-555) | `/employee` | [계정·매장 계약](account.md) |
| [캘린더 · 5:720](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-720) | `/employee/calendar` | [캘린더·근무표 계약](calendar.md) |
| [할 일 · 5:841](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-841) | `/employee/todo` | [매장 운영·직원 업무 계약](operations.md) |
| [가능시간 제출 · 5:905](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-905) | `/employee/schedule/modifying?plan={id}` | [캘린더·근무표 계약](calendar.md) |
| [확정된 내 근무 · 5:975](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-975) | `/employee/schedule/modifying?plan={id}` | [캘린더·근무표 계약](calendar.md) |
| [대타·추가 근무 · 5:1067](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1067) | `/employee/shift-changes` | [매장 운영·직원 업무 계약](operations.md) |
| [근무기록·예상 급여 · 5:1101](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1101) | `/employee/manage` | [매장 운영·직원 업무 계약](operations.md) |
| [근태 정정 · 5:1243](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1243) | `/employee/attendance-corrections` | [매장 운영·직원 업무 계약](operations.md) |
| [알림 · 5:1293](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1293) | `/employee/notification` | [매장 운영·직원 업무 계약](operations.md) |
| [매장 관리 · 5:1334](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1334) | `/employee/mypage/managestore` | [계정·매장 계약](account.md) |
| [대타 요청 · 응답 · 8:2584](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-2584) | `/employee/shift-changes?change={id}` | [매장 운영·직원 업무 계약](operations.md) |
| [마이페이지 · 8:2989](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-2989) | `/employee/mypage` | [계정·매장 계약](account.md) |
| [매장 전환 메뉴 · 12:2369](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-2369) | `/employee → 매장 메뉴` | [계정·매장 계약](account.md) |
| [주간 캘린더 · 12:2718](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-2718) | `/employee/calendar` | [캘린더·근무표 계약](calendar.md) |
| [로그인 · 3:25](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-25) | `/login` | [기기·WebView 계약](native.md) |
| [GPS 출퇴근 · 3:42](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-42) | `/goToGPS` | [기기·WebView 계약](native.md) |
| [내 기기 참고 설정 · 8:3101](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3101) | `/` | [기기·WebView 계약](native.md) |
| [근태 정정 요청 · 8:3204](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3204) | `/attendanceCorrections` | [기기·WebView 계약](native.md) |
| [GPS · 출근 저장 후 · 8:3253](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3253) | `/goToGPS` | [기기·WebView 계약](native.md) |
| [근무 기록 캘린더 · 8:3314](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3314) | `/calendar` | [기기·WebView 계약](native.md) |
| [날짜별 근무 기록 · 8:3380](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3380) | `/memo?date=YYYY_MM_DD` | [기기·WebView 계약](native.md) |
| [서버 근무기록·예상 급여 · 8:3436](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3436) | `/payroll?month=YYYY-MM` | [기기·WebView 계약](native.md) |
| [근무 변경 알림 설정 · 8:3551](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3551) | `/pushNotifications` | [기기·WebView 계약](native.md) |
| [알솔 WebView · 직원 홈 · 8:3577](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3577) | `/rssol → /employee` | [기기·WebView 계약](native.md) |
| [GPS · 위치 권한 거절 · 51:436](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-436) | `/goToGPS` | [기기·WebView 계약](native.md) |
| [GPS · 매장 범위 밖 · 51:487](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-487) | `/goToGPS` | [기기·WebView 계약](native.md) |
| [GPS · 연결 끊김 · 51:538](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-538) | `/goToGPS` | [기기·WebView 계약](native.md) |
