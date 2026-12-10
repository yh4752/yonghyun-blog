# 블로그 관리자

블로그 주소의 `/admin/`에서 GitHub로 로그인하면 새 글 작성, 이미지 첨부, 비공개 초안 저장, 발행 요청과 CI 결과 확인을 할 수 있다. 기존 공개 글은 목록에서 검색하고 글 페이지를 열 수 있다.

## 운영 관리자 열기

로그인 전에는 [블로그 관리자](https://yonghyun-blog.vercel.app/admin/) 주소를 열고 GitHub로 로그인한다. 관리자 세션이 활성화되어 있으면 블로그 홈의 상단 메뉴에 **관리**가 표시된다. Vercel 대시보드에서는 블로그 프로젝트의 **Deployments**에서 **Production** 배포의 **Ready** 상태를 확인하고, **Visit**으로 운영 도메인을 연 뒤 주소 끝에 `/admin/`을 붙인다. 초안 링크를 받은 경우 해당 링크로 들어가면 GitHub 로그인 뒤 같은 글이 열린다.

## 처음 한 번 설정

1. 준비된 [비공개 초안 저장소](https://github.com/yh4752/yonghyun-blog-drafts)를 사용한다. 다른 계정에 설치한다면 공개 블로그와 같은 소유자 아래 비공개 저장소를 만들고 README를 추가해 기본 브랜치를 초기화한다.
2. 같은 계정에서 [GitHub App을 등록한다](https://github.com/settings/apps/new). 홈페이지는 공개 블로그 주소를 사용하고, Callback URL에는 `https://yonghyun-blog.vercel.app/admin/api/callback`을 입력한다. GitHub App 설치 중 사용자 승인 요청과 Webhook은 해제한다. 설치 범위는 본인 계정으로 제한한다.
3. Repository permissions에서 **Contents**와 **Pull requests**는 Read and write, **Checks**는 Read-only로 설정한다. App 설치 화면에서 공개 블로그와 비공개 초안 저장소 두 곳을 선택한다.
4. GitHub App 설정에서 Client ID, Client secret, Private key를 준비한다. App 설치 설정 주소의 마지막 숫자가 Installation ID다. Private key PEM 전체를 줄바꿈 없이 Base64로 인코딩한다. 세션 키는 `openssl rand -hex 32`로 생성할 수 있다.
5. Vercel 블로그 프로젝트에서 Astro 프리셋과 Node.js 24.x를 선택하고, **Production** 환경에 아래 값을 추가한다. 커스텀 도메인에서 운영할 때는 관리자 Origin과 GitHub 콜백 URL 모두 같은 도메인으로 바꾼다.

| 환경 변수 | 값 |
| --- | --- |
| `BLOG_ADMIN_ORIGIN` | 끝에 슬래시가 없는 운영 주소. 예시 `https://yonghyun-blog.vercel.app` |
| `BLOG_ADMIN_OWNER_ID` | 관리자 GitHub 사용자 ID. `yh4752`의 경우 `69383800` |
| `BLOG_ADMIN_GITHUB_CLIENT_ID` | GitHub App Client ID |
| `BLOG_ADMIN_GITHUB_CLIENT_SECRET` | GitHub App Client secret |
| `BLOG_ADMIN_GITHUB_INSTALLATION_ID` | GitHub App Installation ID |
| `BLOG_ADMIN_GITHUB_PRIVATE_KEY_BASE64` | Base64로 인코딩한 PEM 전체 |
| `BLOG_ADMIN_SESSION_SECRET` | 관리자 세션에 서명할 32자 이상의 비밀 키 |
| `BLOG_ADMIN_DRAFT_REPO` | 비공개 저장소의 `owner/repo` |
| `BLOG_ADMIN_PUBLIC_REPO` | 공개 발행 저장소의 `owner/repo` |

6. 관리자 코드가 포함된 커밋을 배포한 뒤 `/admin/`에서 로그인한다. 초안을 저장하고 페이지를 새로고침해 같은 글이 열리는지 확인한다. 공개해도 되는 글로 첫 발행을 테스트하고, PR의 `Node 22.x checks` 통과 후 병합한다.

설정 값은 서버 환경에만 넣는다. `PUBLIC_` 접두사를 붙이면 안 된다. 개발 서버에서 실제 GitHub 로그인을 시험할 때는 테스트 App과 저장소를 사용하고 해당 설정을 프로세스 환경 변수로 넘긴다. `npm run preview`는 빌드된 공개 페이지와 검색을 미리 보는 명령이고, 관리자 화면의 로컬 동작은 `npm run dev`에서 확인할 수 있다.

## 글 작성과 발행

- **초안 저장**은 Markdown과 메타데이터를 비공개 저장소에 버전과 함께 저장한다. 본문을 시각 편집기, Markdown, 읽기 전용 미리보기로 전환할 수 있다.
- 이미지는 파일을 고르거나 편집기에 놓아 첨부한다. PNG, JPEG, WebP를 지원하며 파일당 2MB, 발행하는 글당 12개까지 지원한다. 시각 편집기에서 이미지를 선택하면 대체 텍스트를 입력할 수 있다.
- **발행 요청**은 선택한 글과 본문에서 참조한 이미지만 공개 PR로 옮긴다. PR은 생성할 때부터 공개다. CI가 해당 PR의 현재 커밋을 통과하면 **병합하고 발행**이 활성화된다. 병합 직후 공개 사이트 반영에는 Vercel 빌드 시간이 걸린다.
- 이 버전에서 관리자 화면으로 쓸 수 있는 범위는 `yonghyun-blog` 프로젝트의 새 글이다. 발행을 요청한 글은 링크와 상태를 확인할 수 있다. 기존 발행본을 수정하거나 Sigak 등 다른 프로젝트의 원본과 Learning Ops를 관리할 때는 해당 프로젝트의 기존 작업 흐름을 사용한다.

[GitHub App 등록](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) · [Vercel 환경 변수](https://vercel.com/docs/environment-variables)

## Codex가 작성한 초안 검토

Codex가 작성한 Markdown은 관리자와 같은 비공개 저장소에 넣을 수 있다. GitHub CLI에 로그인된 계정을 사용하므로 Codex 작업 환경에 별도 GitHub App 키를 넣을 필요가 없다.

```bash
npm run admin:draft -- docs/blog/example.md
```

Codex가 반환한 주소를 열면 담당 초안으로 이동한다. 로그인 화면이 먼저 나오면 GitHub 로그인 후에도 같은 초안이 열린다. 원본과 첨부가 같은 글을 다시 가져오면 기존 초안으로 연결하므로 관리자에서 수정한 내용이 보존된다. 원본이나 첨부를 바꿔 가져오면 새 검토용 초안이 생긴다.

Markdown에는 기존 작성 규칙과 같은 YAML frontmatter와 로컬 상대 경로 이미지가 필요하다. 이미지가 Markdown 파일의 디렉터리 밖에 있다면 `--assets-root <directory>`를 지정하고, 저장 전에 파일만 검사하려면 `--dry-run`을 사용한다. 저장소나 사이트 주소를 바꿨다면 CLI에도 운영 환경과 같은 `BLOG_ADMIN_DRAFT_REPO`와 `BLOG_ADMIN_ORIGIN`을 전달한다.
