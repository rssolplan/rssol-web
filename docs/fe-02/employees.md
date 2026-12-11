# 직원 관리와 역할

| 화면·동작 | 요청 · 응답 | 권한·오류와 재조회 |
| --- | --- | --- |
| 직원 목록 | `GET /api/store/staff/summary?year&month` → `storeId,year,month,staffList[{userStoreId,username,profileImageUrl,role,employmentStatus,tel,bankName,accountNumber,lateCount,absenceCount}]` | 활성 매장 비퇴사 점주. 직원 403. 매장 전환 뒤 목록 재조회. |
| 직원 정보 | `GET /api/administration-staff/employees/{userStoreId}/profile` → `username,profileImageUrl,status,position,storeName,bankName,accountNumber,email,hireDate,daysWorked` | 대상 소속이 로그인 사용자의 활성 매장이고 해당 매장 점주여야 한다. 403 권한·매장 불일치, 404 소속 없음. 오류를 화면에 표시하고 다시 조회한다. |
| 직원 근태 | `GET /api/administration-staff/employees/{userStoreId}/attendance?startDate&endDate` → `userStoreId,staffName,role,totalAttendance,totalLateCount,totalAbsentCount,attendances[{workDate,attendanceStatus}]` | 직원 정보와 같은 점주 권한, 뒤집힌 날짜 400. 탭·월 이동 시 재조회. |
| 점주가 직원 퇴사 처리 | `DELETE /api/administration-staff/employees/{userStoreId}/employment` (본문 없음) → 204. 재직·휴직 직원 소속을 RESIGNED로 기록한다. | 활성 매장 점주만 처리. 본인·다른 점주·다른 매장 403, 소속 없음 404, 미퇴근 원장 또는 향후 확정 근무가 있으면 409와 `EMPLOYEE_OPEN_ATTENDANCE`·`EMPLOYEE_FUTURE_SHIFT`. 사용자 확인 후 전송하고 프로필을 다시 조회한다. 같은 퇴사 요청을 다시 보내면 204. 결과 불명 시 UI에서 상태를 먼저 다시 읽는다. 기존 근무·근태·급여·소속 보존. 퇴사한 곳이 직원의 활성 매장이면 다음 비퇴사 소속, 없으면 null로 전환한다. |
| 본인 매장 탈퇴 | `DELETE /api/mypage/staff/stores/{storeId}` → 204 | 본인 STAFF 소속을 RESIGNED로 기록하고 활성 매장 및 본인 소속 목록을 재조회한다. 기존 근무·정정·급여 이력은 보존한다. |
| 매니저 표시·위임 | `GET /api/auth/me`의 `position`과 `GET /api/mypage/active-store`의 `position`은 OWNER 또는 STAFF. 서버는 `displayRole`·위임 범위를 제공하지 않는다. | 2026-12-11 사용자 결정으로 이번 출시 권한은 OWNER/STAFF 두 가지다. 매니저 위임은 보류하며 역할 승격이나 임의 위임 UI가 없다. D12 정정의 최종 승인은 해당 점주 전용이다. |
| 네이버·구글 | 현행 인증 공급자는 카카오. `GET /api/auth/kakao/login` → `GET /api/auth/kakao/callback` → `POST /api/auth/exchange`. `GET /api/auth/me`, `POST /api/auth/refresh-token`, `POST /api/auth/logout`로 세션 확인·갱신·종료. | P02 출시 범위에서 추가 소셜 로그인 신규 구현 제외. 시안의 네이버·구글 버튼은 준비 중으로 비활성. 실제 공급자 인증에는 등록된 redirect URI와 사용자 동의 필요. |

점주에 의한 퇴사 처리는 2026-12-11 사용자가 확정한 이력 보존·미퇴근/미래 확정 근무 차단 조건에 따른다. 같은 직원의 동시 출퇴근·근무 배정·퇴사 처리는 사용자 → 매장 → 소속 순서로 잠그고 상태를 다시 읽는다. 신규 스키마·권한 상승·근무 이력 삭제가 없다.

검증한 코드 경로는 API `global/security/AuthorizationService.java`, `domain/user/administration_staff/{view_profile,view_attendance}`, `domain/store/UserStore.java`, `domain/mypage/impl/MypageServiceImpl.java`, `domain/auth/AuthController.java` 및 웹 `src/pages/owner/manage/EmployeeProfile.jsx`, `src/services/ViewProfileService.js`, `src/services/ViewAttendanceService.js`이다. 서비스 회귀 테스트 2개는 같은 점주가 운영하는 두 매장에서도 현재 선택한 매장의 소속만 조회할 수 있고, 소속이 없으면 양쪽 탭이 모두 404로 처리하는 계약을 확인한다.

격리된 Spring·MySQL·Redis와 실제 Vite 화면에서 55건의 HTTP 호출을 확인했다. 직원 목록→프로필→월 근태, 화면 취소 뒤 HIRED, 미래 근무 409의 원인 표시, 배정 정리 뒤 화면에서 퇴사 확인→RESIGNED 재조회가 통과했다. 미퇴근 409, 403/404, 기존 근무 보존, 대체 소속으로 전환 및 마지막 소속의 활성 매장 해제, 두 동시 최초 요청 204/204, 두 동시 재전송 204/204를 확인했다.
