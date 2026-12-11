# FE-01 모바일 화면과 코드 대응표

2026-12-11 · 공통 7개, 점주·매니저 24개, 직원 14개, 앱 13개. 같은 화면의 보기와 권한 상태를 별도 행으로 기록했다. 웹 경로는 모바일 브라우저와 앱 WebView가 공유한다. 데스크톱 전용 홈·프로필 6개는 사용자 결정에 따라 범위에서 제외했다. [출시 실행계획](https://app.notion.com/p/41dc6d23b917811c84fdd50e47ba6ae8)

검증 기준은 웹 `ebd244c`, 앱 `7c71445`, API `cf34c90`에서 이어진 FE-01 코드다. Figma 열은 원본, 캡처 열은 해당 시안과 실행 화면을 나란히 볼 수 있는 화면 묶음이다. 비교 이미지는 합성 매장·직원과 고정 날짜로 만들었다.

- [웹 변경 전·Figma·변경 후](before-web.webp) · [앱 변경 전·Figma·변경 후](before-app.webp)
- [점주 캘린더와 시간표 생성](calendar.webp) · [앱 GPS 상태](gps.webp) · [앱 기기 설정·기록·WebView](native-records.webp)


## 공통 로그인과 온보딩 7개

| Figma 화면 | 경로 | 구현 파일 | 동작 · 상태 | 캡처 |
| --- | --- | --- | --- | --- |
| [로그인 · 3:2](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-2) | `/login` | [Login.jsx](../../src/pages/auth/Login.jsx) | 카카오 로그인, 세션 복원, 준비 중인 공급자 표시 | [비교](join.webp) |
| [온보딩 · 역할 선택 · 3:104](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-104) | `/onboarding` | [Onboarding.jsx](../../src/pages/auth/Onboarding.jsx) | 역할 미선택. 역할을 선택해야 다음으로 이동 | [비교](join.webp) |
| [온보딩 · 매장 등록 · 3:125](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-125) | `/onboarding` | [Onboarding.jsx](../../src/pages/auth/Onboarding.jsx) | 사장님 2단계. 소진공 후보 또는 직접 입력 → 수정·확인 | [비교](join.webp) |
| [온보딩 · 직원 등록 · 3:204](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-204) | `/onboarding` | [Onboarding.jsx](../../src/pages/auth/Onboarding.jsx) | 알바생 2단계. 매장 코드·입사일·급여 계좌 입력 | [비교](join.webp) |
| [온보딩 · 매장 운영 정보 · 8:214](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-214) | `/onboarding` | [Onboarding.jsx](../../src/pages/auth/Onboarding.jsx) | 사장님 3단계. 영업 시간·근무 구간·휴게 입력과 등록 결과 조회 | [비교](join.webp) |
| [시작 화면 · 8:298](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-298) | `앱 진입` | [Splash.jsx](../../src/pages/common/Splash.jsx) | 웹·WebView 진입 시 main.jsx에서 로고와 원본 마스코트 표시 | [비교](join.webp) |
| [온보딩 · 사장님 선택 · 11:66](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=11-66) | `/onboarding` | [Onboarding.jsx](../../src/pages/auth/Onboarding.jsx) | 3:104의 사장님 선택 상태. 같은 버튼으로 다음 단계 진입 | [비교](join.webp) |

## 점주와 매니저 24개

| Figma 화면 | 경로 | 구현 파일 | 동작 · 상태 | 캡처 |
| --- | --- | --- | --- | --- |
| [홈 · 3:236](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-236) | `/owner` | [RoleHome.jsx](../../src/components/home/RoleHome.jsx) | 점주 오늘 근무·출퇴근·할 일·업무 바로가기 | [비교](owner-home.webp) |
| [캘린더 · 3:401](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-401) | `/owner/calendar` | [WorkCalendarView.jsx](../../src/components/calendar/WorkCalendarView.jsx) | 일간 근무와 상세. 날짜 선택·시간표 생성 진입 | [비교](calendar.webp) |
| [할 일 · 3:561](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-561) | `/owner/todo` | [OwnerTodo.jsx](../../src/pages/owner/OwnerTodo.jsx) | 매장 전체·인수인계·개인 할 일 추가·수정·완료·삭제 | [비교](owner-home.webp) |
| [근무표 요청 목록 · 3:629](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-629) | `/owner/schedule/list` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 기간별 요청 목록·상태·요청 열기·새 가능시간 요청 | [비교](plans.webp) |
| [새 가능시간 요청 · 3:666](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-666) | `/owner/schedule/list` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 목록의 새 가능시간 요청 펼침. 요청 기간·시간대·필요 인원 입력 | [비교](plans.webp) |
| [근무표 배정안 검토 · 3:743](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-743) | `/owner/schedule/candidate?plan={id}` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 선택 요청의 제출 현황·상한·고정·배정안 편집·별도 확정 | [비교](plans.webp) |
| [대타·추가 인력 · 3:855](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-855) | `/owner/shift-changes` | [ShiftChangesWorkspace.jsx](../../src/pages/shiftChanges/ShiftChangesWorkspace.jsx) | 추가 인력 요청 생성·요청 목록·취소·재조회 | [비교](plans.webp) |
| [직원 관리 · 3:892](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-892) | `/owner/manage/employee` | [AllStaff.jsx](../../src/pages/owner/manage/AllStaff.jsx) | 직원 목록·상세와 해당 직원 예상 급여 진입 | [비교](store.webp) |
| [직원 상세 · 3:1003](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-1003) | `/owner/manage/employee/{userStoreId}` | [EmployeeProfile.jsx](../../src/pages/owner/manage/EmployeeProfile.jsx) | 정보·근태 탭, 월 탐색. 직원 삭제는 계약 대기 상태로 표시 | [비교](store.webp) |
| [근무기록·예상 급여 · 5:2](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-2) | `/owner/manage/wage` | [PayrollWorkspace.jsx](../../src/pages/payroll/PayrollWorkspace.jsx) | 서버 기록·비교 조건·직원 선택·시급 이력·CSV | [비교](store.webp) |
| [근태 정정 · 5:255](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-255) | `/owner/attendance-corrections` | [AttendanceCorrections.jsx](../../src/pages/attendance/AttendanceCorrections.jsx) | 원본 확인·자기 정정 요청·점주 검토. 본인 건 자기 승인 제한 | [비교](store.webp) |
| [알림 · 5:308](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-308) | `/owner/notification/home` | [NotificationInbox.jsx](../../src/pages/notification/NotificationInbox.jsx) | 미읽음 수·개별/전체 읽음·재조회·연결된 업무 | [비교](store.webp) |
| [매장 관리 · 5:349](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-349) | `/owner/mypage/managestore` | [ManageStore.jsx](../../src/pages/owner/mypage/ManageStore.jsx) | 현재 매장 표시·등록·기존 삭제 확인창 | [비교](store.webp) |
| [매장 설정 · 5:374](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-374) | `/owner/store-settings` | [StoreSettings.jsx](../../src/pages/owner/StoreSettings.jsx) | 정보·스케줄 탭. 매장 위치 확인과 영업·휴게 구간 저장 | [비교](store.webp) |
| [마이페이지 · 5:441](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-441) | `/owner/mypage` | [OwnerPage.jsx](../../src/pages/owner/mypage/OwnerPage.jsx) | 점주 기본·매장 정보와 사진. 수정·저장·실패 안내 | [비교](owner-home.webp) |
| [대타 요청 · 최종 승인 · 8:1054](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-1054) | `/owner/shift-changes?change={id}` | [ShiftChangesWorkspace.jsx](../../src/pages/shiftChanges/ShiftChangesWorkspace.jsx) | 요청 상세와 직원 응답. 권한이 있는 응답을 선택해 거절·최종 승인 | [비교](plans.webp) |
| [주간 캘린더 · 12:382](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-382) | `/owner/calendar` | [WorkCalendarView.jsx](../../src/components/calendar/WorkCalendarView.jsx) | 주간 7일·선택일 근무. 날짜 선택과 시간표 생성 진입 | [비교](calendar.webp) |
| [매장 전환 메뉴 · 12:648](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-648) | `/owner → 매장 메뉴` | [HomeSidebar.jsx](../../src/components/home/HomeSidebar.jsx) | 매장 목록·현재 매장·매장 바꾸기·관리 메뉴·로그아웃 | [비교](owner-home.webp) |
| [매니저 · 홈 · 87:122](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=87-122) | `/owner` | [RoleHome.jsx](../../src/components/home/RoleHome.jsx) | 점주 홈 구조. 서버 프로필의 매니저 표시값과 원본 매니저 이미지 적용 | [비교](owner-home.webp) |
| [매니저 · 마이페이지 · 87:216](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=87-216) | `/owner/mypage` | [OwnerPage.jsx](../../src/pages/owner/mypage/OwnerPage.jsx) | 점주 프로필 구조. 매니저 이름·역할 이미지·실제 사진 우선 | [비교](owner-home.webp) |
| [월간 캘린더 · 108:4](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-4) | `/owner/calendar` | [WorkCalendarView.jsx](../../src/components/calendar/WorkCalendarView.jsx) | 월간 일자·근무 점 표시·선택일 근무. 활성 매장 변경 시 이전 결과 폐기 | [비교](calendar.webp) |
| [월 선택 · 팝업 · 108:323](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-323) | `/owner/calendar` | [CalendarControls.jsx](../../src/components/calendar/CalendarControls.jsx) | 월간 제목 → 연도·월 선택. 짧은 달 월말 보정 | [비교](calendar.webp) |
| [날짜 선택 · 팝업 · 108:324](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=108-324) | `/owner/calendar` | [CalendarControls.jsx](../../src/components/calendar/CalendarControls.jsx) | 일간·주간 제목 → 날짜 선택. 월 선택 왕복·닫기·뒤로가기·포커스 복귀 | [비교](calendar.webp) |
| [시간표 생성 · 126:7](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=126-7) | `/owner/schedule/add` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 세 보기 달력＋ → 새 1행. 최대 8행·마지막 행 삭제·고정 CTA·재진입 초기화 | [비교](calendar.webp) |

## 직원 14개

| Figma 화면 | 경로 | 구현 파일 | 동작 · 상태 | 캡처 |
| --- | --- | --- | --- | --- |
| [홈 · 5:555](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-555) | `/employee` | [RoleHome.jsx](../../src/components/home/RoleHome.jsx) | 직원 오늘 근무·출퇴근·할 일과 직원용 바로가기 | [비교](staff-home.webp) |
| [캘린더 · 5:720](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-720) | `/employee/calendar` | [WorkCalendarView.jsx](../../src/components/calendar/WorkCalendarView.jsx) | 본인 일간 근무·상세·대타 요청 이동 | [비교](staff-home.webp) |
| [할 일 · 5:841](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-841) | `/employee/todo` | [EmployeeTodo.jsx](../../src/pages/employee/EmployeeTodo.jsx) | 직원 권한의 매장 전체·인수인계·내 할 일 | [비교](staff-home.webp) |
| [가능시간 제출 · 5:905](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-905) | `/employee/schedule/modifying?plan={id}` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 열린 요청의 가능시간 구간 추가·삭제·제출 또는 가능한 시간 없음 제출 | [비교](staff-work.webp) |
| [확정된 내 근무 · 5:975](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-975) | `/employee/schedule/modifying?plan={id}` | [ScheduleWorkspace.jsx](../../src/pages/schedule/ScheduleWorkspace.jsx) | 확정된 요청의 본인 근무·재조회·근무 변경 연결 | [비교](staff-work.webp) |
| [대타·추가 근무 · 5:1067](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1067) | `/employee/shift-changes` | [ShiftChangesWorkspace.jsx](../../src/pages/shiftChanges/ShiftChangesWorkspace.jsx) | 본인 확정 근무 선택·대타 요청·진행 상태 확인 | [비교](staff-work.webp) |
| [근무기록·예상 급여 · 5:1101](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1101) | `/employee/manage` | [PayrollWorkspace.jsx](../../src/pages/payroll/PayrollWorkspace.jsx) | 자신의 월 기록·근무표와 관측 시간·예상 급여 비교 | [비교](staff-work.webp) |
| [근태 정정 · 5:1243](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1243) | `/employee/attendance-corrections` | [AttendanceCorrections.jsx](../../src/pages/attendance/AttendanceCorrections.jsx) | 원본 기록·정정 요청·본인 처리 이력 | [비교](staff-work.webp) |
| [알림 · 5:1293](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1293) | `/employee/notification` | [NotificationInbox.jsx](../../src/pages/notification/NotificationInbox.jsx) | 직원의 알림·읽음 처리·업무 상세 | [비교](staff-work.webp) |
| [매장 관리 · 5:1334](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=5-1334) | `/employee/mypage/managestore` | [ManageStore.jsx](../../src/pages/employee/mypage/ManageStore.jsx) | 참여 중인 매장·현재 매장·코드로 추가 참여 | [비교](staff-home.webp) |
| [대타 요청 · 응답 · 8:2584](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-2584) | `/employee/shift-changes?change={id}` | [ShiftChangesWorkspace.jsx](../../src/pages/shiftChanges/ShiftChangesWorkspace.jsx) | 참여 거절과 수락. 수락 뒤 점주 승인 대기 안내 | [비교](staff-work.webp) |
| [마이페이지 · 8:2989](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-2989) | `/employee/mypage` | [EmployeePage.jsx](../../src/pages/employee/mypage/EmployeePage.jsx) | 기본 정보·계좌·연락처·등록 매장 관리·로그아웃 | [비교](staff-home.webp) |
| [매장 전환 메뉴 · 12:2369](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-2369) | `/employee → 매장 메뉴` | [HomeSidebar.jsx](../../src/components/home/HomeSidebar.jsx) | 직원 역할 정보와 본인 매장 목록·전환·내 정보 | [비교](staff-home.webp) |
| [주간 캘린더 · 12:2718](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=12-2718) | `/employee/calendar` | [WorkCalendarView.jsx](../../src/components/calendar/WorkCalendarView.jsx) | 직원 주간 보기와 선택일. 날짜 선택 후 해당 일·주 유지 | [비교](staff-home.webp) |

## 앱 13개

| Figma 화면 | 경로 | 구현 파일 | 동작 · 상태 | 캡처 |
| --- | --- | --- | --- | --- |
| [로그인 · 3:25](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-25) | `/login` | [login.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/login.tsx) | 앱 세션 재확인·웹 로그인 진입 | [비교](gps.webp) |
| [GPS 출퇴근 · 3:42](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=3-42) | `/goToGPS` | [goToGPS.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/goToGPS.tsx) | 당일 서버 원장·위치 조건·명시적 출근 또는 퇴근 | [비교](gps.webp) |
| [내 기기 참고 설정 · 8:3101](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3101) | `/` | [index.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/index.tsx) | 계정별 기기 별칭·참고 시급·기록 캘린더·푸시 설정 진입 | [비교](native-records.webp) |
| [근태 정정 요청 · 8:3204](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3204) | `/attendanceCorrections` | [attendanceCorrections.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/attendanceCorrections.tsx) | 근무일·서버 원본 조회·실제 시각·사유 입력·요청 | [비교](native-records.webp) |
| [GPS · 출근 저장 후 · 8:3253](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3253) | `/goToGPS` | [goToGPS.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/goToGPS.tsx) | 3:42의 서버 출근 확인 상태. 확인된 시각과 퇴근 동작 | [비교](gps.webp) |
| [근무 기록 캘린더 · 8:3314](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3314) | `/calendar` | [calendar.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/calendar.tsx) | 날짜 선택 → 기록·메모. 선택 월 예상 급여 연결 | [비교](native-records.webp) |
| [날짜별 근무 기록 · 8:3380](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3380) | `/memo?date=YYYY_MM_DD` | [memo.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/memo.tsx) | 날짜별 서버 기록 조회·정정/급여 연결·별도 기기 메모 | [비교](native-records.webp) |
| [서버 근무기록·예상 급여 · 8:3436](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3436) | `/payroll?month=YYYY-MM` | [payroll.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/payroll.tsx) | 서버 월별 예상액·미산정·급여 비교 옵션·기간 이동 | [비교](native-records.webp) |
| [근무 변경 알림 설정 · 8:3551](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3551) | `/pushNotifications` | [pushNotifications.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/pushNotifications.tsx) | 계정·매장별 기기 등록·해제·권한·설정 재조회 | [비교](native-records.webp) |
| [알솔 WebView · 직원 홈 · 8:3577](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=8-3577) | `/rssol → /employee` | [rssol.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/rssol.tsx) | 같은 5:555 웹 화면. 앱 셸 메뉴·safe area·권한 브리지 | [비교](native-records.webp) |
| [GPS · 위치 권한 거절 · 51:436](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-436) | `/goToGPS` | [goToGPS.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/goToGPS.tsx) | 기기 위치 권한 거절·설정 진입·복귀 후 재확인 | [비교](gps.webp) |
| [GPS · 매장 범위 밖 · 51:487](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-487) | `/goToGPS` | [goToGPS.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/goToGPS.tsx) | 매장 반경 밖 안내·다시 측정. 기록 미확정 | [비교](gps.webp) |
| [GPS · 연결 끊김 · 51:538](https://www.figma.com/design/60UOKRGvTrHlO3fs6UtG0w?node-id=51-538) | `/goToGPS` | [goToGPS.tsx](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/app/goToGPS.tsx) | 연결 끊김·서버 저장 여부 불명. 재조회 뒤 명시적 재요청 | [비교](gps.webp) |

## 구현 기준과 확인한 차이

- 웹은 공통 헤더·하단 메뉴, RolePortrait, CalendarControls, WorkCalendarView와 시안의 달력＋ 자산을 사용한다. 직원·점주·매니저의 원본 PNG 비율을 유지하고 정상 프로필 사진을 우선한다. 앱은 같은 역할 이미지와 Pretendard를 로컬 번들에 포함한다. [웹 공통 스타일](../../src/styles/brand.css) · [역할 이미지](../../src/components/common/RolePortrait.jsx) · [앱 공통 스타일](https://github.com/rssolplan/rssol-app/blob/fe-01/design-implementation/lib/Brand.tsx)
- 날짜·시간 입력은 운영체제의 날짜 선택기를 사용한다. 브라우저 언어·OS에 따라 시간 표기와 아이콘이 달라진다. 실제 상단 상태바·하단 시스템 제스처 영역은 기기가 그린다. 합성 알림·근무·권한 상태에 따라 목록 개수, 안내 문구, 버튼 활성 여부가 시안의 예시와 달라진다.
- 점주·직원의 근무표 목록, 가능시간 제출, 배정안 검토, 확정 결과는 기존 요청의 상태 화면을 재사용한다. 실데이터 재조회, 필수 제약·경고, 원장 복구와 접근 가능한 버튼 라벨을 보존하면서 원본보다 섹션이 길어질 수 있다. 승인과 거절은 좁은 화면에서도 한 행에 둔다.
- 앱 WebView의 우측 ‘앱 메뉴’에서 새로고침·내 기기 기록·로그아웃을 연다. 로드된 웹 화면은 자체 하단 메뉴 하나를 사용하고, 로드 실패 시 네이티브 복구 버튼이 노출된다.

## 실행과 검증

웹에서 `npm ci`, `npm run lint`, `node --test tests/*.test.mjs`, `npm run build`를 사용한다. 이번 코드에서 lint·빌드 및 기존 웹 테스트 160개가 통과했다. 빌드 시 기존 Vite 청크 크기 안내가 출력된다.

프로덕션 웹 빌드 후 Python 3과 Playwright Chromium을 사용할 수 있는 환경에서 아래 검사를 실행한다. 테스트는 임시 로컬 HTTP 서버를 열어 합성 API 응답만 제공한다. 결과 경로는 마지막 줄에 출력한다. 필요할 때 `RSSOL_VISUAL_OUTPUT`에 캡처 경로, `RSSOL_VISUAL_CHROME`에 Chromium 실행 파일, `RSSOL_VISUAL_BASELINE`에 C00 빌드 경로를 지정한다. [브라우저 시나리오와 fixture](../../tests/visual/mobile_smoke.py)

```sh
python tests/visual/mobile_smoke.py
```

430 × 932에서 웹 45개 프레임을 렌더링하고, 360·390·430px에서 8행 입력, 하단 버튼과 긴 매장 이름을 확인했다. 날짜 유지, 연도 전환, 팝업 뒤로가기·Escape·포커스 복귀, 세 보기에서 생성, 최대·최소 행, 재진입 초기화, 조회 실패와 재시도, 승인·거절 버튼 배치를 확인했다. 테스트 중 서버 쓰기와 처리되지 않은 브라우저 예외는 각각 0건이었다.

앱은 별도 디렉터리에서 `npm ci`, TypeScript, 기존 앱 테스트 153개, Expo Doctor 18개, Android Hermes export를 확인했다. Metro의 Android 매니페스트와 개발 번들 HTTP 응답도 확인했다. 앱 화면 12개는 실제 React Native 화면 소스를 Chromium에서 렌더링하고 OS·서버 응답을 대체했다. 나머지 1개는 실제 앱 셸과 웹 빌드를 iframe 어댑터로 연결해 3개 폭에서 기본 하단 메뉴가 하나임을 확인했다. 설치된 Android와 실제 GPS·OAuth·푸시·시스템 키보드 동작은 FE-03에서 대조한다.

## FE-02에 전달할 계약

| 대상 | 기존 동작과 인계 사항 |
| --- | --- |
| 월간 캘린더 | 활성 매장의 `GET /api/schedules/store/week`에 선택 월의 시작·종료를 전달한다. 월·날짜 팝업은 로컬 상태다. 매장 전환·늦은 응답·월 경계는 실제 API로 대조한다. |
| 시간표 생성 | `POST /api/schedule-plans`는 가능시간 요청을 등록한다. 직원 제출 → 배정안 생성·검토 → 별도 점주 확정으로 이어진다. 중복 클릭·응답 유실 때 기존 요청 식별자로 조회하고 같은 내용의 자동 제출을 방지한다. |
| 권한과 역할 이미지 | 현재 서버 계약은 OWNER/STAFF다. 매니저의 표시값과 위임 범위, 점주 전용 승인을 서버에서 확정한다. 브라우저 비교용 매니저는 표시만 재현하며 소속·권한 부여는 서버 세션에 따른다. |
| 로그인·직원 관리 | 카카오 흐름을 유지한다. 네이버·구글은 공급자 계약 대기 상태다. 직원 삭제 버튼은 서버 직원 삭제 계약·권한·근무 이력 처리 정의 후 연결한다. 소속 매장 등록 해제와 직원 삭제를 구분한다. |
| 근태·기록·급여·알림 | 출퇴근 위치, 중복 방지, 서버 원장 재조회, 정정 승인, 대타 수락과 점주 확정, 예상 급여 및 CSV, 푸시 등록·읽음을 실제 계정/매장과 대조한다. 기기 별칭·참고 시급·메모는 계정별 로컬 저장을 사용한다. |
