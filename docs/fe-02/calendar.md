# 근무 캘린더·시간표

점주·직원 모바일 웹과 WebView가 같은 라우트와 인증 클라이언트를 사용한다. 날짜·시각은 매장 로컬 날짜와 시각으로 전송한다. 표의 경로 앞에는 `/api`가 붙는다. 공통 401은 기존 세션 갱신 경로로 처리하고 403에서 권한을 올리지 않는다.

| 화면 / 동작 | 메서드·경로 | 요청 → 서버 응답 | 역할·실패 처리·다음 조회 |
| --- | --- | --- | --- |
| 점주 캘린더. 일간·주간·월간에서 기간 이동·근무 표시 (3:401, 12:382, 108:4) | GET `/mypage/active-store`, GET `/schedules/store/week` | `start,end,expectedStoreId` → 배열의 `id,userStoreId,userId,username,startDatetime,endDatetime,shiftStatus` | 활성 소속 검증. 409 CALENDAR_STORE_CHANGED는 현재 세션·매장을 재조회한다. 보기·기간·매장별로 응답을 구분한다. 이전 응답은 버리며 해당일과 겹치는 야간 근무를 양쪽 날짜에 표시하고 취소 건은 예정 근무에서 제외한다. |
| 직원 일간·주간 (5:720, 12:2718) | GET `/schedules/me/week` | 같은 쿼리 → 본인 근무의 `id,storeId,storeName,startDatetime,endDatetime,shiftStatus` | 캘린더는 현재 매장의 본인 소속 ID로 조회한다. 기존 전체 매장 개인 조회 호출은 expectedStoreId를 생략할 수 있다. 직원 대타 동작은 해당 shift ID를 전달한다. |
| 월·날짜 팝업 (108:323, 108:324) | 로컬 선택. 확정 후 위 기간 조회 재사용 | 월 단위 변경 시 1일~말일, 주간은 주 시작~끝, 일간은 선택일 | 팝업 열기·닫기 자체는 저장 요청 없음. 12월→1월, 윤년 2월 및 월말 보정. |
| 점주 개별 근무 추가·삭제 | GET `/store/staff`, POST `/schedules/workshifts`, DELETE `/schedules/workshifts/{id}` | 근무자 목록의 `userStoreId,username`; 추가는 `userStoreId,startDatetime,endDatetime` → 저장된 shift DTO, 삭제는 204 | 쓰기는 점주·활성 매장·대상 직원 소속 확인. 중복 누르기 방지. 시각이 앞서면 다음 날 종료. 시간 중복·근태 이력·확정 주간 409. 성공 후 기간 목록 재조회. 불분명한 쓰기는 자동 재전송 없이 기간 목록에서 결과 확인. |
| 시간표 생성/요청 등록·복구 (126:7, 3:666) | GET `/auth/me`, GET `/store-settings`, GET/POST `/schedule-plans`, GET `/schedule-plans/requests/{requestId}` | `requestId,expectedStoreId,startDate,endDate,segments[{startTime,endTime,requiredStaff}]` → `id,storeId,status,revision,roster,seats` | 점주만 생성. activeStoreId와 요청 storeId 일치 확인, 1–31일 검증. 새로운 생성 화면 1–8행. 입력 오류 400, 잘못된 역할 403, 달라진 매장 또는 요청 ID 재사용 충돌 409. 응답 유실 시 사용자의 매장별 보관 ID로 GET하고 기존 요청 상세로 이동. GET 404 후 직접 같은 입력으로 제출할 때 같은 ID를 재사용한다. |
| 요청 목록·상세 (3:629) | GET `/schedule-plans`, GET `/schedule-plans/{id}` | 배열 요약의 id/storeId/status/submitted, 상세의 roster/seats/submissions/myAvailability/revision | 서버 활성 소속 안에서 역할별 데이터. 상세 ID·매장과 목록의 매장 검증. 이전 세션 결과 폐기. |
| 가능시간 제출 (5:905) | PUT `/schedule-plans/{id}/availability` | `expectedRevision,blocks[{startDatetime,endDatetime}]` → 역할별 상세·myAvailability/submitted/revision | 해당 직원 본인의 가능 구간만 등록. 겹침·범위 외 400/422, 오래된 변경 409. 제출 완료 후 목록·선택 상세, 재진입 시 서버 상태 조회. |
| 배정안 생성·수정 (3:743) | POST `/schedule-plans/{id}/generate`, PUT `/schedule-plans/{id}/candidate` | `expectedRevision,policy,fixedAssignments` 또는 `expectedRevision,assignments` → candidate.hardValid/issues/metrics/shortageCount/assignments, 갱신 revision | 점주가 가능시간·주간 상한 설정. 필수 조건/부족 인원 경고, 검증 내역 422와 오래된 상태 409. 목록·선택한 상세의 revision 갱신. |
| 배정 최종 확정·직원 재진입 (3:743, 5:975) | POST `/schedule-plans/{id}/confirm`, GET `/schedule-plans/confirmations/{requestId}`, GET `/schedule-plans/{id}` | `requestId,expectedRevision,acceptShortages` → 영수증 `requestId,planId,scheduleId,workShiftIds`; 직원 상세의 myConfirmedShifts | 점주 전용. 생성 요청과 별개인 명시적 확정. 서버 재조회한 확정 근무와 양쪽 캘린더 대조. 응답 유실 시 영수증 복구, 오프라인 자동 POST 없음. |

### 실제 연결 확인

- 격리된 Spring API·MySQL·Redis·Vite와 Chromium 모바일 뷰포트에서 확인했다. 픽스처는 등록된 합성 점주와 직원 2명이다. 서버가 저장을 마친 뒤 브라우저에 전달되는 생성 POST 응답만 끊었다. 서버 조회로 요청이 한 개만 생긴 것을 확인하고, 같은 요청 ID의 결과 GET을 통해 올바른 상세 화면으로 이동했다.
- 월간에서 윤년 2월과 3월을 이동했다. 날짜 팝업에서 3월 1일을 확정하고, 시간표 생성 화면에서 1→8→1행을 거쳐 2월 29일 22시~3월 1일 02시를 등록했다. 직원의 생성은 403, 다른 활성 매장으로 생성은 409, 역전 기간·인원 누락은 400이었다.
- 직원 A가 가능시간을 제출하고 브라우저를 새로고침해 서버 제출 상태를 확인했다. 직원 B가 미제출인 동안에는 배정안 생성이 거절됐다. B가 ‘가능시간 없음’을 명시적으로 제출한 뒤 점주가 배정안 생성·고정 수정·저장·최종 확정을 완료했다. 직원 상세 재진입과 점주 월간·직원 일간에서 같은 확정 근무가 나타났다. 3월 1일의 두 기간 조회는 확정 영수증의 workShiftId와 일치했다.
- 일치하지 않는 expectedStoreId로 점주·직원 캘린더를 조회하면 모두 409였다. 같은 직원이 두 매장에 근무하는 DB 사례에서 선택한 활성 매장 근무만 반환하고, 기존 개인 전체 매장 방식은 두 건을 반환했다. 개별 근무 추가 200, 겹치는 시간 추가 409, 직원의 삭제 403, 점주의 삭제 204 후 같은 기간을 다시 조회해 삭제를 확인했다.
- 관련 웹 테스트 23개와 변경 파일 ESLint 통과. 응답이 서버 저장 전 유실되어 결과 GET이 404인 경우, 명시적 재시도만 동일 UUID로 전송되는 것을 화면 테스트로 확인했다. 생성 전 재시도·오프라인·해시 불일치·구버전 outbox·확정 영수증 복구는 기존 회귀 검사에 포함된다.

### 독립 매장에서 동시 제출

서로 다른 두 매장의 직원이 각자 새 요청에 첫 가능시간을 제출할 때 실제 MySQL에서 한 PUT이 1213으로 롤백되는 사례가 있었다. 첫 저장 전에 존재하지 않는 제출 행을 잠그는 범위 조회와 이어지는 삽입이 InnoDB의 기본 REPEATABLE READ에서 같은 인덱스 간격을 두고 경합할 수 있다. 해당 제출 트랜잭션만 READ COMMITTED로 바꾸었다. 같은 요청의 쓰기는 기존 사용자·매장·요청 레코드 잠금과 제출 revision으로 직렬화한다. 추가 POST·PUT 또는 자동 재전송은 수행하지 않는다.

재현은 매장 2개에 서로 다른 점주·직원을 준비하고 각각 새 시간표 요청을 등록한 뒤, 두 직원이 각자 `expectedRevision=0`으로 서로 다른 가능시간을 동시에 PUT하는 순서다. 각 응답과 GET의 `myAvailability.revision`은 1이고, 매장별 구간은 제출한 값과 일치해야 한다. 저장소의 `SchedulePlanWorkflowTests.independentStoresCanInsertFirstAvailabilityAtTheSameTime`가 새 요청 쌍 4개로 이를 반복한다.

실제 HTTP를 같은 방식으로 4쌍 비교했다. 수정 전 8건 중 1건이 HTTP 500·revision 0으로 남았고, 수정 후 8건 모두 HTTP 200·제출 완료·revision 1이었다. 재시도 없이 첫 호출의 결과를 비교했다.
