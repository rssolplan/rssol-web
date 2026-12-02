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
| `VITE_KAKAO_CLIENT_ID` | 새 개발용 Kakao 앱의 공개 client ID. 예제는 빈 값입니다. |

기존 `.env.development`와 `.env.production`은 현재 main에서 삭제했습니다. 과거 이력과 다른 브랜치에는 남습니다. 실제 로컬 환경파일은 추적하지 않고 `.env.example`만 공유합니다. `VITE_*` 값은 브라우저에 포함되므로 비밀번호·client secret·서명키를 넣지 않습니다.

`VITE_USE_MOCK`은 기존 환경파일에 있었지만 현재 소스에서 참조되지 않아 예제에서 제외했습니다. `Api.js`에는 운영 API 기본값이, `kakaoLogin.js`에는 기존 배포 FE 주소가 남아 있습니다. P00에서는 기능 코드를 수정하지 않았습니다. 실행 전 로컬 환경변수를 채우고, OAuth 등록·리다이렉트·기본값 정비는 P01에서 검증합니다.

- `npm run dev`: Vite 개발 서버, 기본 포트 5173
- `npm run lint`: ESLint
- `npm run build`: 프로덕션 빌드
- `npm run preview`: 빌드 결과 확인

자동 테스트 스크립트는 없습니다. 이번 P00에서는 의존성 설치·서버 실행·lint·빌드·기능 검증을 수행하지 않았습니다.

## 배포 제한

2026-12-02 push 준비 시 대상 저장소가 비공개이고 GitHub Actions가 비활성화되었으며 저장소 웹훅이 없음을 API로 확인했습니다. 조직 GitHub App은 chatgpt-codex-connector만 확인되었습니다. GitHub 밖의 서비스 설정은 직접 조회하지 않았습니다. 자동 배포 설정을 새로 활성화하거나 운영 배포를 수행하지 않습니다.
