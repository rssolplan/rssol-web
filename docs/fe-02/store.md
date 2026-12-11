# 매장 운영시간과 위치

| 화면 동작 | 요청과 권한 | 저장·재조회 |
| --- | --- | --- |
| 점주가 현재 매장 정보를 열고 수정 | `GET/PUT /api/mypage/owner/store`. PUT은 name, address, phoneNumber, expectedStoreId를 보낸다. 사업자 정보는 별도의 점주 프로필 PUT에서 저장한다. | 반환한 storeId와 주소를 확인한다. 매장 수정 후 프로필 저장이 실패하면 먼저 저장된 항목을 안내한다. 주소 변경 뒤 위치 좌표는 점주가 별도로 확인·저장한다. |
| 운영 시간 조회·저장 | `GET/PATCH /api/store-settings?expectedStoreId=…`. GET은 소속 사용자, PATCH는 점주. openTime, closeTime, useSegments, segments의 startTime·endTime, hasBreakTime, breakStartTime·breakEndTime을 사용한다. | 활성 매장 불일치와 직원의 수정은 403이다. 설정이 없는 매장은 빈 양식에서 시작한다. 운영 시간과 사용하는 구간의 시각을 모두 입력한 뒤 저장한다. 동일 매장 GET으로 09:17·21:12 값의 재현을 확인했다. |
| 출퇴근 기준 위치 확인·저장 | `GET/PUT /api/stores/{storeId}/location`. 저장된 주소를 확인하고 latitude, longitude, confirmed, expectedVersion을 전달한다. 위치 저장은 점주만 가능하다. | 저장한 기준 위치는 다음 위치 확인과 GPS 출퇴근 판단에 사용된다. 기기 위치 허용·거부와 실제 측정은 FE-03에서 확인한다. |
