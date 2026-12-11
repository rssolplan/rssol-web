# FE-03 Android 실기기 확인

2026-12-11 기준. 휴대폰을 USB로 연결한 Windows PC에서 실행한다. USB 디버깅을 켜면 그 PC가 휴대폰에 연결할 수 있다. FE-03을 실행한 터미널에서는 해당 PC의 USB 장치와 ADB 서버를 찾을 수 없었다.

## 1. 연결 확인

Android Studio의 SDK Manager에서 **Android SDK Platform-Tools**를 설치한다. 휴대폰을 데이터 전송이 가능한 케이블로 연결하고 잠금을 해제한다. Windows PowerShell에서 다음을 실행한다. SDK를 다른 곳에 설치했다면 첫 줄에 그 SDK의 `platform-tools` 폴더를 사용한다. [Android Platform-Tools](https://developer.android.com/tools/releases/platform-tools) · [Android USB 디버깅](https://developer.android.com/tools/adb)

```powershell
$env:Path = (Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools') + ';' + $env:Path
adb devices -l
```

- `device` 행이 나오면 연결됐다. 모델과 상태만 공유해도 된다. 일련번호는 가린다.
- `unauthorized`이면 휴대폰의 **이 컴퓨터에서 USB 디버깅 허용**을 누른 뒤 다시 실행한다.
- 기기 행이 없으면 케이블·포트 및 Windows용 제조사 USB 드라이버를 확인한다. Platform-Tools ZIP만 풀었다면 그 폴더에서 `.\adb.exe devices -l`로 먼저 확인할 수 있다.

## 2. 대상 앱을 별도 폴더에서 실행

대상은 앱 PR #3의 `9f7623753fbd820fdfbea5b833b638ed34013d10`이다. Expo SDK 54, React Native 0.81.5, 앱 1.0.0, Android 최소 API 24(7.0), compile/target API 36 설정이다. EAS의 이전 내부 개발 빌드 2개는 `733cb2b`를 사용했다. 기존 APK와 같은 버전 번호가 표시되므로 이번 빌드의 Git SHA도 기록한다. [앱 PR](https://github.com/rssolplan/rssol-app/pull/3) · [시험 대상 소스](https://github.com/rssolplan/rssol-app/commit/9f7623753fbd820fdfbea5b833b638ed34013d10)

Git, Node 22, JDK 17, Android Studio의 SDK Platform 36과 빌드 도구가 있는 PC에서 다음을 실행한다. 팀 비공개 저장소를 읽을 수 있는 Git 계정을 사용한다. 새 작업 폴더에서만 `npm ci`와 로컬 Android 빌드를 실행한다. 폰에 같은 패키지의 기존 앱이 있고 서명이 달라 설치가 거절되면 기존 데이터가 필요한지 먼저 확인한다. 기존 앱 삭제·데이터 초기화는 이 절차에 포함하지 않는다.

```powershell
$appSha = '9f7623753fbd820fdfbea5b833b638ed34013d10'
$qaFolder = 'rssol-fe03-device-9f76237'
if (Test-Path $qaFolder) { throw '새 디렉터리에서 시작해 주세요.' }
git clone --no-checkout https://github.com/rssolplan/rssol-app.git $qaFolder
if ($LASTEXITCODE -ne 0) { throw 'Git 로그인과 저장소 읽기 권한을 확인해 주세요.' }
Set-Location $qaFolder
git fetch origin refs/pull/3/head
if ($LASTEXITCODE -ne 0) { throw '앱 PR 브랜치를 가져올 수 없습니다.' }
git switch --detach $appSha
if ($LASTEXITCODE -ne 0 -or (git rev-parse HEAD) -ne $appSha) { throw '시험 대상 SHA를 확인해 주세요.' }
npm ci
if ($LASTEXITCODE -ne 0) { throw '의존성 설치에 실패했습니다.' }
```

QA용 모바일 웹과 API가 휴대폰 브라우저에서 열려야 한다. 웹은 이 FE-03 문서가 포함된 커밋(기준 `186d092`에 접근성 수정 포함), API는 `dfcbd35`를 사용한다. 점주·직원 시험 계정, 시험 매장과 근무표를 준비한다. 웹은 경로 없는 origin, API는 `/api`가 없는 origin을 입력한다. 팀에서 지정한 Android 앱 식별자는 `com.rssolplan.app`이다. 별도 QA 패키지를 사용한다면 같은 식별자로 등록된 Firebase·OAuth 설정을 사용한다. 실제 카카오 로그인을 점검할 때는 QA 웹의 콜백과 서버 OAuth 설정이 일치해야 한다. [웹 PR](https://github.com/rssolplan/rssol-web/pull/3) · [API PR](https://github.com/rssolplan/rssol-api/pull/2)

```powershell
$env:RSSOL_ANDROID_PACKAGE = 'com.rssolplan.app'
$env:EXPO_PUBLIC_WEB_URL = Read-Host '휴대폰에서 열리는 QA 웹 origin'
$env:EXPO_PUBLIC_API_URL = Read-Host '휴대폰에서 열리는 QA API origin'
$env:EXPO_PUBLIC_ENABLE_DEV_LOGIN = 'false'
adb -d reverse tcp:8081 tcp:8081
```

실제 푸시 수신도 확인할 경우 빌드 전에 같은 QA 패키지의 Firebase **Android 앱 설정 파일** 경로를 `$env:GOOGLE_SERVICES_JSON`에 지정한다. 서버의 QA 전송 설정, 해당 Expo 프로젝트의 Android 푸시 자격 증명, 테스트 수신자 기기도 필요하다. 개인 계정정보·서버 서비스 계정 키·푸시 토큰 값은 입력 예시나 결과에 붙이지 않는다. [Expo 푸시 설정](https://docs.expo.dev/push-notifications/push-notifications-setup/)

```powershell
npx expo run:android --device
```

목록에서 실제 폰을 선택하고 앱이 열릴 때까지 개발 서버를 실행해 둔다. 위 명령은 PC에서 빌드하고 설치한다. 앱을 다시 열 때 Metro를 재시작해야 하면 같은 폴더와 설정에서 `npx expo start --dev-client --localhost --port 8081`을 실행한다. USB 포트 역방향 연결은 Metro용이다. 웹/API가 별도의 PC 로컬 서버라면 각 origin의 포트도 같은 PC로 연결되도록 구성하거나 기기에서 열리는 QA HTTPS 주소를 사용한다. [Expo CLI의 기기 선택](https://docs.expo.dev/more/expo-cli/#compiling)

## 3. 휴대폰에서 확인할 항목

| 시험 | 조작과 확인할 결과 |
| --- | --- |
| 카카오 로그인·계정 전환 | QA 카카오 계정으로 로그인하고 원래 앱으로 돌아와 역할별 홈을 확인한다. 앱을 백그라운드로 보냈다가 복귀한다. 로그아웃 후 다른 시험 계정으로 로그인하고 이전 계정의 일정·출퇴근·급여가 남는지 확인한다. |
| 앱 안의 웹 화면과 키보드 | 홈에서 WebView를 열고 내비게이션·Android 뒤로 가기를 확인한다. 입력창에 한글을 입력하고 키보드 표시·닫기, 스크롤, 하단 버튼 가림과 안전영역을 확인한다. 위치 화면에 갔다가 복귀해 원래 경로와 조작 가능 상태를 확인한다. |
| GPS 허용·거부 | 시험 매장의 확인된 위치 안에서 직원으로 출·퇴근한다. 정밀 위치, 정확도 50m 이하·관측 30초 이내·반경 100m 이내에서 서버의 출퇴근 기록이 각 1번 반영되는지 확인한다. 별도 시험 근무로 위치 권한 거부, 위치 서비스 끄기와 반경 밖을 확인한다. 점주 위치 미설정, 정확도 부족, 오래된 관측은 각 조건을 실제 재현했을 때만 결과를 기록한다. 거부 시 출퇴근 기록이 생기면 결함으로 기록한다. |
| 통신 단절·재실행 | 웹/API 접근이 끊긴 시험 상태에서 출퇴근을 누르고 완료 표시가 생기는지 확인한다. 네트워크 복구 후 앱을 닫았다 열고 서버 기록을 조회한다. 전송 직후 응답 유실을 재현할 수 있으면 접수 조회로 복구되고 출퇴근이 중복되지 않는지도 확인한다. USB 경유 서버가 계속 응답하면 비행기 모드만으로 단절이 재현되지 않는다. |
| 푸시·알림 이동 | QA 전송이 준비되면 알림 권한 거부·허용과 등록 상태를 확인한다. 사전 동의한 시험 계정에만 시험 알림을 전송한다. 백그라운드 및 종료 상태에서 탭하고 해당 계정·매장의 목표 화면이 열리는지 확인한다. 로그아웃·계정 전환 후 이전 계정 알림으로 이전 데이터가 열리는지도 확인한다. 실제 도착·탭 결과를 각각 기록한다. |

## 4. 결과를 남기는 방법

```powershell
adb -d shell getprop ro.product.model
adb -d shell getprop ro.build.version.release
adb -d shell getprop ro.build.version.sdk
adb -d shell dumpsys webviewupdate | Select-String 'Current WebView package'
adb -d shell dumpsys package $env:RSSOL_ANDROID_PACKAGE | Select-String '^\s*version(Name|Code)='
git rev-parse HEAD
```

시험 일시(KST), 기기 모델·Android·WebView·앱 버전, 앱 Git SHA, 웹/API SHA, 각 시험의 **통과 / 실패 / 미실행**, 관찰한 표시와 재현 순서를 기록한다. 로그인 화면이나 알림의 증빙은 개인 식별정보·매장 주소·좌표·계정·인증값을 가려 첨부한다. 실제 폰을 조작한 항목만 실기기 결과에 포함한다.
