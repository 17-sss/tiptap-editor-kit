# 에디터 릴리스 관리

루트 [package.json](../package.json)의 안정 버전 하나로 CLI와 복사되는 에디터를 함께 관리한다.
템플릿의 의존성 버전은 별도로 유지한다. GitHub Release를 생성해도 npm에 게시하지 않으며 이미 복사한 파일은 자동으로 바뀌지 않는다.

## PR을 올릴 때

최신 main에서 작업 브랜치를 만들고 [PR 양식](../.github/PULL_REQUEST_TEMPLATE.md)에 검증 결과와 호환성 영향을 적는다.
소비자가 받는 변경 중 영향이 가장 큰 라벨 하나를 지정한다. PR에서 루트 버전을 직접 수정하지 않는다.

| 라벨 | 판단 기준 | 0.1.0에서 병합한 결과 |
| --- | --- | --- |
| `release:major` | 기존 CLI 옵션, 공개 API 또는 저장 문서와 호환되지 않는 변경 | 1.0.0 |
| `release:minor` | 기존 사용법을 유지하는 옵션이나 편집 기능 추가 | 0.2.0 |
| `release:patch` | 호환되는 오류 수정 | 0.1.1 |
| `release:none` | 문서, 테스트, CI처럼 소비자 동작에 영향이 없는 변경 | 버전, 태그, Release 유지 |

- **Check Release Version**은 PR 생성, 재오픈, 코드와 라벨 변경 시 실행한다. 누락, 중복, 알 수 없는 릴리스 라벨과 수동 버전 변경을 거부한다. 생성 직후 라벨이 없어서 실패하면 라벨을 붙여 다시 검사한다.
- **CI**는 PR 생성, 재오픈, 코드 갱신과 main 반영 시 `pnpm test`를 실행한다. 중간 작업을 보관하는 PR에만 `ci:skip`을 추가할 수 있다. 이미 시작한 실행은 계속될 수 있다. 이 라벨은 릴리스 검증과 main 검사를 생략하지 않는다. 병합 전에는 제거하고 최신 커밋의 전체 검사 성공을 확인한다.
- **Sync Release Labels**는 관련 워크플로 또는 라벨 코드가 main에 반영될 때 누락된 라벨만 만든다. 필요하면 Actions에서 main을 선택해 수동 실행한다. 기존 라벨은 변경하지 않는다.

## 병합과 복구

**Publish Editor Release**는 main push의 SHA와 병합 SHA가 일치하는 PR을 찾는다. 직접 push와 `release:none`은 건너뛴다.
병합 시점부터 게시 완료까지 릴리스 라벨을 유지한다. 대기 중인 작업은 순차 실행하며 최신 main에서 버전을 계산한다.
버전 커밋과 버전명 태그(예: `0.2.0`)를 한 번에 push하고 GitHub Release를 생성한다. 경합 시 최대 세 번 시도한다.
자동화에는 main과 태그 쓰기 권한이 필요하다. 보호 규칙이나 저장소 권한을 자동 변경하지 않는다.

실패하면 Actions 로그에서 PR 번호와 태그를 확인한다. 병합 PR을 찾지 못해 건너뛴 경우도 포함한다.
원인을 해결한 뒤 **Publish Editor Release**의 수동 실행에서 main과 병합한 PR 번호를 선택한다.
같은 PR의 기존 버전 커밋을 검증해 재사용하며 누락된 태그나 Release만 복구한다.
다른 커밋의 태그가 이미 있거나 기존 버전 커밋과 라벨이 다르면 이력을 덮어쓰지 말고 원인을 확인한다.

## 로컬 검증

`pnpm test:release`는 임시 Git 저장소에서 정책, 버전 커밋, 태그 충돌과 재실행을 검사한다.
GitHub 게시 단계는 모의 처리한다. `node scripts/release-labels.mjs`는 인증된 GitHub CLI로 누락된 라벨만 조회한다.
전체 검증 명령은 [README](../README.md#local-verification)를 참고한다.
