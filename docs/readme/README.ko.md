# Tiptap Editor Kit: 도입 가이드

[프로젝트 소개](../../README.md) | [English](README.en.md) | **한국어**

React 앱에 에디터를 설치하고 설정하는 방법, 복사된 소스를 커스터마이징하는 방법, 문서를 저장하는 방법을 설명합니다. CLI가 완성형 에디터 소스를 프로젝트에 복사하면 이후 코드는 사용하는 프로젝트에서 직접 수정하고 관리합니다.

- [빠른 시작](#빠른-시작)
- [AI 에이전트로 도입하기](#ai-에이전트로-도입하기)
- [설치 옵션](#설치-옵션)
- [문서와 마크다운](#문서와-마크다운)
- [에디터 설정](#에디터-설정)
- [생성 소스와 의존성](#생성-소스와-의존성)
- [유지보수](#유지보수)
- [라이선스](#라이선스)

## 빠른 시작

**사전 요구사항**

- React(React 19 기준으로 검증)와 CSS import를 지원하는 번들러(Vite, Next.js, Webpack 등)
- CLI 실행은 Node.js 20 이상, Mermaid 12를 포함한 에디터 설치와 빌드는 Node.js 22.12 이상
- KaTeX가 표준 모드로 렌더링되도록 호스트 HTML에 `<!doctype html>` 선언(`labels.json` 타입은 복사되는 `json.d.ts`에서 기본 처리됩니다)

에디터를 사용할 React 프로젝트에서 다음 명령을 실행합니다.

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add
```

`tiptap-editor-kit` 이름으로 발행된 특정 릴리스 태그로 버전을 고정하려면 주소 뒤에 `#<태그>`(예: 출시 후 `#0.4.0`)를 붙입니다. 이름 변경 이전 태그(`0.3.0` 이하)는 명령 이름으로 `tiptap-editor`를 사용합니다.

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git#<태그> tiptap-editor-kit add
```

CLI가 출력한 디렉터리에서 안내된 설치 명령을 실행합니다. 다음은 기본 위치에 복사한 에디터를 `src/` 안의 파일에서 불러오는 예입니다. Next.js App Router 환경에서는 파일 상단에 `'use client'`를 추가하세요.

```tsx
import {useState} from 'react';
import {TiptapEditor} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

export function Example() {
  const [content, setContent] = useState('<p>안녕하세요</p>');

  return (
    <TiptapEditor
      locale="ko"
      content={content}
      onChange={({html}) => setContent(html)}
    />
  );
}
```

> 일반 DOM에서는 `EditorMath.ts`가 `katex/dist/katex.min.css`를 자동으로 불러옵니다. Shadow DOM 내부에 렌더링할 때만 KaTeX CSS를 별도로 불러오세요.

## AI 에이전트로 도입하기

Claude Code, Codex, Cursor 같은 코딩 에이전트를 사용 중이라면 대상 React 프로젝트에서 아래 프롬프트를 그대로 전달해 도입할 수 있습니다.

### 초기 도입 프롬프트

```text
https://github.com/17-sss/tiptap-editor-kit 저장소의 Tiptap Editor Kit을 이 프로젝트에 도입해 줘.
1. 먼저 저장소 구조(단독 앱 또는 모노레포)를 확인하고 아래 명령으로 변경 내용을 미리 확인해 줘.
   npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add --dry-run
   (필요하면 --path와 --package-json 옵션을 지정해 줘.)
2. 의존성 충돌이 없으면 실제 add 명령을 실행하고, CLI가 안내한 디렉터리에서 패키지 설치를 진행해 줘.
3. 요청한 화면에 TiptapEditor와 TiptapEditor.css를 연결해 줘. Next.js App Router라면 'use client' 경계를 두고, 호스트 HTML에 <!doctype html>이 선언되어 있는지도 확인해 줘.
4. 프로젝트의 타입 검사와 프로덕션 빌드를 실행해 정상 동작을 검증해 줘.
```

### 앱 맞춤 커스터마이징 프롬프트

```text
src/components/TiptapEditor에 복사된 TiptapEditor를 우리 앱에 맞게 수정해 줘.
1. 앱의 라이트/다크 테마 상태를 themeOptions에 연결하고, codeBlockOptions.mermaid.themes 팔레트도 앱 색상에 맞춰 줘.
2. 기존 이미지 업로드 API를 onImageUpload(AbortSignal과 진행률 전달 포함)에 연결하고, 문서 저장 버튼이 보이도록 documentToolbar(기본값 false)를 켠 뒤 onSave에 연동해 줘.
3. 번들 크기를 줄여야 한다면 src/components/TiptapEditor/lowlight.ts에서 실제로 쓰는 코드 언어만 남기도록 정리해 줘.
4. .tiptap-editor-root CSS 스코프 격리는 유지하고 타입 검사와 빌드로 확인해 줘.
```

## 설치 옵션

이 저장소를 로컬에 내려받았다면 다음과 같이 실행할 수 있습니다.

```sh
pnpm install
node ./bin/tiptap-editor-kit.js add \
  --cwd ../consumer-app \
  --path src/components/TiptapEditor
```

| 옵션 | 동작 |
| --- | --- |
| `--cwd <path>` | 대상 프로젝트의 루트를 지정합니다. 기본값은 현재 디렉터리입니다. |
| `--path <path>` | `--cwd`를 기준으로 복사 위치를 지정합니다. 기본값은 `src/components/TiptapEditor`입니다. |
| `--package-json <path>` | 수정할 `package.json`을 `--cwd` 기준으로 지정합니다. |
| `--dry-run` | 파일을 쓰지 않고 복사 및 의존성 변경 내용을 미리 확인합니다. |
| `--overwrite` | 기존 템플릿 파일을 덮어씁니다. 이미 수정한 코드가 있다면 먼저 변경 차이를 확인하세요. |

기존 스크립트와의 호환을 위해 `tiptap-editor` CLI 별칭과 `node ./bin/tiptap-editor.js` 진입점 모두 `tiptap-editor-kit`으로 연결해 유지합니다.

### 사용처가 모노레포인 경우

이 템플릿 저장소 자체는 단일 패키지입니다. 에디터를 복사해 갈 React 앱이 모노레포에 속해 있을 때만 아래 예제를 사용합니다. 사용처의 모노레포 루트에서 실행하면 `apps/admin/package.json`이 있을 때 워크스페이스 루트가 아닌 그 파일을 수정합니다.

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add \
  --cwd . \
  --path apps/admin/src/components/TiptapEditor
```

CLI는 복사 위치에서 `--cwd`까지 거슬러 올라가며 가장 가까운 `package.json`을 찾습니다. 수정할 파일을 직접 선택하려면 명령 끝에 `--package-json apps/admin/package.json`을 붙입니다. CLI는 의존성을 설치할 디렉터리와 명령도 출력합니다. 패키지 매니저는 Git 루트까지 확인하며, 잠금 파일이 아직 없어도 `pnpm-workspace.yaml`을 인식합니다.

## 문서와 마크다운

### 문서 가져오기

| 방법 | 동작 |
| --- | --- |
| `content` 속성 | HTML 문자열 또는 Tiptap JSON을 받습니다. Markdown 문자열은 `contentType="markdown"`을 함께 지정합니다. |
| 클립보드 붙여넣기 | 일반 텍스트가 Markdown으로 인식되면 변환합니다. 서식 있는 HTML이 있으면 HTML이 우선이고, 코드 블록 안에서는 붙여넣은 내용을 그대로 둡니다. |
| 본문에 파일 드롭 | UTF-8 Markdown, Tiptap JSON, HTML을 드롭 지점 근처에 삽입합니다. 삽입 위치를 찾지 못하면 현재 선택 위치에 삽입합니다. 한 번에 드롭한 지원 파일의 합계는 최대 32 MiB입니다. 상대 링크와 이미지 주소는 그대로 둡니다. |
| 문서 툴바의 **열기** | 본문을 교체하고 편집 이력을 초기화합니다. 저장하지 않은 변경이 있으면 먼저 확인합니다. UTF-8 Markdown, Tiptap JSON, HTML을 최대 64 MiB까지 열 수 있습니다. |

열기와 드롭은 `.md`, `.markdown`, `.json`, `.html`, `.htm`을 지원합니다. 드롭한 파일을 읽는 동안 커서를 옮기거나 다른 입력란을 선택하면 새 위치를 유지합니다. 그사이 본문을 수정하면 파일 삽입을 취소합니다. 드롭으로 삽입한 내용은 전후에 입력한 글과 별도로 실행 취소할 수 있습니다.

Markdown은 일반적인 CommonMark 문법과 표, 할 일 목록, URL 자동 링크, `~~취소선~~`을 지원합니다. 콜아웃(`:::callout`), 접기/펼치기 블록(`<details>` / `<summary>`), 본문 수식, Mermaid 미리보기는 에디터 확장 기능입니다. HTML을 가져올 때는 안전하게 정제한 뒤 에디터가 지원하는 요소와 속성만 유지합니다.

가져온 제목의 `id`는 Markdown, JSON, HTML로 저장해도 유지됩니다. `[목차](#contents)`처럼 같은 문서의 제목을 가리키는 링크를 열면 현재 에디터 안에서 해당 제목으로 이동합니다. `title`처럼 브라우저 속성과 겹치거나 `tiptap-heading-`으로 시작하는 ID는 화면에서 `tiptap-heading-` 접두사를 붙입니다. 내보낸 문서에서는 해당 제목으로 연결되는 링크만 함께 바꿉니다. 에디터에서 다시 열면 원래 ID와 링크를 복원합니다.

```tsx
<TiptapEditor contentType="markdown" content={'# 메모\n\n**초안**'} />
```

같은 내부 에디터로 여러 문서를 편집할 때는 레코드 ID처럼 문서마다 고유하고 안정적인 `documentKey`를 넘깁니다. 키가 바뀌면 편집 이력을 초기화하고 진행 중인 이미지 업로드를 취소합니다. 외부 `editor` 인스턴스를 넘긴다면 문서 전환은 사용처에서 관리합니다.

같은 문서의 HTML, JSON 또는 `editor.getMarkdown()` 값을 `content`로 돌려주면 선택 영역과 편집 이력, 업로드를 유지합니다. Markdown 문자열에는 `contentType="markdown"`을 지정하세요. JSON은 키 순서가 달라지거나 `textAlign: null` 같은 기본 속성이 생략돼도 에디터 스키마로 읽은 문서가 같으면 같은 값으로 처리합니다.

진행 중인 저장과 최근 두 번의 저장 결과가 `content`에 늦게 반영돼도 이후 입력은 유지됩니다. 더 오래된 응답은 앱에서 걸러 주세요. 초안을 버리고 특정 버전으로 되돌릴 때는 `documentKey`도 함께 바꾸세요.

같은 문서를 편집하다가 에디터가 읽을 수 없는 JSON이나 Markdown을 받으면 오류를 표시하고 현재 초안을 유지합니다. 처음 열거나 `documentKey`를 바꾼 직후 불러오기에 실패하면 이전 내용은 보이지 않고 편집과 저장이 비활성화됩니다. 올바른 `content`를 전달하거나 문서 툴바에서 파일을 열면 다시 편집할 수 있습니다.

### 로컬 또는 앱에 저장하기

`documentToolbar`를 켜면 실행 취소와 다시 실행 오른쪽에 **열기**, **저장**, **다른 이름으로 저장**이 표시됩니다.

기본 설정에서는 선택한 이미지를 문서에 data URL로 넣고 파일을 기기에 저장합니다. 서버에 연결하려면 앱에서 인증과 통신을 처리하고 `onImageUpload`, `onSave`, `onSaveAs` 중 필요한 콜백을 전달하세요. 문서에 외부 이미지 주소가 있으면 브라우저가 해당 주소에서 이미지를 불러옵니다.

```tsx
<TiptapEditor
  documentToolbar
  documentKey={note.id}
  documentName={note.name}
  onSave={(file) => saveNote(note.id, file.json)}
  onSaveAs={(file) => createNote(file.fileName, file.json)}
/>
```

- `onSave`와 `onSaveAs`는 각각 기본 저장 동작을 대체합니다. 같은 시점의 문서에서 생성한 `{fileName, format, markdown, html, json}`을 받습니다. 비동기 저장은 Promise를 반환하세요. 저장에 실패하면 미저장 상태를 유지합니다.
- `onChange`의 `editor`는 현재 편집기입니다. `html`과 `json`은 각각 처음 읽을 때 변경 당시의 문서로 계산하고 결과를 재사용합니다. 긴 문서에서는 필요한 필드만 읽으세요. 예를 들어 `onChange={({json}) => setDraft(json)}`은 HTML을 만들지 않습니다.
- 이미지나 표 등으로 끝나는 문서에서는 편집할 때만 마지막에 빈 입력 문단을 추가합니다. 내장 저장과 `onChange`, `onSave`, `onSaveAs`의 문서 데이터는 이 입력칸을 제외하고, 사용자가 작성한 빈 문단은 유지합니다. `editor.getJSON()`과 `editor.getHTML()`은 현재 입력칸까지 포함할 수 있습니다.
- 외부 `editor`에 Markdown 확장이 없으면 HTML과 JSON 파일만 열고 저장할 수 있습니다. 이 경우 저장 콜백에는 `markdown: null`이 전달됩니다.
- 내장 저장은 이미지와 서식을 포함한 최종 파일이 64 MiB를 넘으면 쓰기와 다운로드를 중단하고 미저장 상태를 유지합니다. 앱에서 구현한 저장 콜백에는 이 제한을 적용하지 않습니다.
- 핸들러가 없으면 첫 **저장**과 매번의 **다른 이름으로 저장**에서 이름과 형식을 지정한 뒤 브라우저의 저장 위치 선택 창을 엽니다. 브라우저가 위치 선택을 지원하지 않거나 차단하면 다운로드를 직접 확인합니다. 한 번 선택한 위치는 다음 저장에서 재사용할 수 있지만, 파일을 여는 것만으로 그 파일에 대한 쓰기 권한이 생기지는 않습니다.
- HTML 파일과 저장 콜백의 `html`에는 본문 스타일과 정적 MathML이 들어갑니다. 에디터나 CDN 없이 열 수 있습니다. 외부 이미지는 원래 주소에서 불러옵니다. 저장한 HTML 전체를 `content`로 다시 전달하면 연속 공백과 코드 들여쓰기도 유지됩니다. `onChange.html`은 본문 조각만 제공합니다.
- 페이지 배경은 지정하지 않습니다. 다크 테마에서 저장해도 밝은 바탕에서 읽을 수 있도록 일반 글자는 어둡게 표시합니다. 표와 인용문은 저장할 때의 테마 색상을 유지합니다. 직접 지정한 글자색이 배경과 비슷하면 해당 글자 뒤에만 밝거나 어두운 배경을 덧댑니다. 배경색을 지정한 콜아웃과 하이라이트는 배경에 맞춰 글자색을 조정합니다. 다시 편집할 때는 원래 색상을 유지합니다.
- 코드 블록의 구문 강조를 유지하고, Mermaid는 저장 시점의 원문과 일치하는 미리보기를 SVG 이미지로 포함합니다. 렌더링 중이거나 오류가 있으면 원문을 표시합니다. 에디터에서 파일을 다시 열면 도식을 코드로 편집할 수 있습니다.

Markdown 저장은 일반 문단과 단순한 표에 Markdown 문법을 사용합니다. 첨자, 서식이 있는 공백, 연속된 빈 문단, 목록이나 콜아웃 안의 빈 문단, 구분자가 겹치는 인라인 코드, 크기를 조절한 이미지, 정렬한 블록은 HTML로 보존합니다. 목록이나 인용문 등에 넣은 코드 블록에 탭이나 공백만 있는 줄이 있을 때도 HTML을 사용합니다. 머리글이 없거나 같은 열 안에서 셀마다 정렬이 다른 표도 HTML로 저장합니다. 열 너비를 지정하거나 셀을 병합한 표, 한 셀에 여러 문단이나 목록이 있는 표도 마찬가지입니다. 이 에디터에서 다시 열면 해당 서식이 유지됩니다. 외부 뷰어가 HTML을 제거한다면 원본 보관용으로 Tiptap JSON을 권장합니다.

앱에서 저장 형식을 안내할 때만 다음처럼 문서 JSON을 검사할 수 있습니다. 이 예시는 정렬, 열 너비 또는 셀 병합이 있는 경우에만 JSON을 권합니다. 사용자는 계속 Markdown을 선택할 수 있습니다.

```ts
import type {JSONContent} from '@tiptap/react';

function suggestJson({attrs, content}: JSONContent): boolean {
  if (attrs?.textAlign || attrs?.colwidth || attrs?.colspan > 1 || attrs?.rowspan > 1) return true;
  return content?.some(suggestJson) ?? false;
}
```

진행 중이거나 실패한 이미지가 남으면 내장 저장과 다른 이름으로 저장이 차단됩니다. 실패 항목을 다시 시도하거나 제외하세요. 저장 요청은 그 시점의 문서로 실행 취소 이력을 나눕니다. 저장 응답을 기다리는 동안 추가로 입력한 내용은 미저장 상태로 남습니다.

`documentToolbar`가 켜져 있으면 본문 안에서 Ctrl/Cmd+S로 저장하고 Shift를 함께 누르면 다른 이름으로 저장합니다. 이때 Ctrl/Cmd+Shift+S는 취소선보다 저장이 우선합니다. 한글 등 입력기에서 조합 중인 문자는 확정한 뒤 저장하세요. 조합 중에는 저장 단축키가 동작하지 않습니다. 앱이 단축키를 관리하면 `saveShortcut={false}`로 내장 단축키를 끄세요. 툴바가 꺼져 있을 때도 `onImageUploadStateChange`로 대기 및 전송 중인 수와 실패 수를 받아 앱의 저장 버튼과 단축키에 같은 조건을 적용할 수 있습니다.

```tsx
const [uploads, setUploads] = useState({pending: 0, failed: 0});
const saveBlocked = uploads.pending > 0 || uploads.failed > 0;

return (
  <>
    <TiptapEditor onImageUpload={upload} onImageUploadStateChange={setUploads} />
    <button disabled={saveBlocked} onClick={saveDraft}>저장</button>
  </>
);
```

앱에서 직접 저장할 때는 `onChange`로 받은 내부 에디터의 `editor.view.composing`과 위의 `saveBlocked`를 먼저 확인하세요. 저장할 값을 읽는 시점에 `editor.commands.closeHistoryGroup()`을 호출하면 저장 직후 입력한 글자만 따로 실행 취소할 수 있습니다. 저장 응답을 기다리기 전에 한 번 호출하세요. 외부 에디터는 구성한 확장에 따라 이 명령이 없을 수 있습니다.

### 문서 변환 API

복사된 진입점(`index.ts`)은 에디터와 같은 스키마 및 Markdown 확장을 재사용하는 세 가지 변환 함수를 제공합니다.

```ts
import {
  importMarkdown,
  jsonToMarkdown,
  markdownToDocument,
} from './components/TiptapEditor';

const doc = markdownToDocument('# 메모\n\n<details open>\n<summary>**요약**</summary>\n\n본문\n\n</details>');
const markdown = jsonToMarkdown(doc.toJSON());

// 현재 에디터 본문을 한 번의 실행 취소 단위로 교체합니다.
importMarkdown(editor, markdown);
```

| 함수 | 입력 | 반환값 | 오류 동작 | DOM 필요 여부 |
| --- | --- | --- | --- | --- |
| `markdownToDocument(source)` | Markdown 문자열(`string`) | 검증된 ProseMirror 문서 `Node` (`doc`) | 문자열이 아니면 `TypeError`, 스키마나 파싱 실패 시 오류를 던집니다. 임시 헤드리스 `Editor`는 항상 정리합니다. | 화면 마운트는 필요 없지만 브라우저 DOM 전역(`document`, `window`)이 필요합니다. DOM이 없는 Node.js 환경에서는 오류를 던집니다. |
| `jsonToMarkdown(source)` | Tiptap JSON 문자열(`string`) 또는 `JSONContent` 객체 | Markdown 문자열(`string`) | 잘못된 타입에는 `TypeError`, 잘못된 JSON이나 스키마 오류, 생성된 Markdown의 재파싱 및 스키마 검증(`Node.check()`) 실패 시 오류를 던집니다. 임시 헤드리스 `Editor`는 항상 정리합니다. | 화면 마운트는 필요 없지만 브라우저 DOM 전역(`document`, `window`)이 필요합니다. DOM이 없는 Node.js 환경에서는 오류를 던집니다. |
| `importMarkdown(editor, source)` | 활성 `Editor` 인스턴스와 Markdown 문자열(`string`) | `void` | 에디터가 파괴되었거나 Markdown이 비활성화된 경우, 문자열이 아니거나 파싱에 실패한 경우 오류를 던집니다. 실패 시 기존 본문, 실행 취소 이력, 진행 중인 업로드를 건드리지 않습니다. | 전달된 `Editor` 인스턴스와 해당 DOM 환경을 사용합니다. |

`importMarkdown(editor, source)`는 문서 교체를 하나의 실행 취소 단계로 기록하며 이전 편집 이력을 유지합니다. 교체 시 트랜잭션 메타데이터로 진행 중인 이미지 업로드를 취소하므로, 늦게 완료되는 업로드가 새 문서에 섞이지 않습니다.

### 수식, 접기 블록, 다이어그램

툴바의 **접기/펼치기** 버튼으로 `<details>`와 `<summary>` 블록을 만들거나 해제할 수 있습니다. 편집 중에는 본문에 언제든 접근할 수 있도록 블록이 펼쳐진 상태를 유지하며, 블록 상단 버튼으로 저장될 열림 상태(**기본 펼침** / **기본 접힘**)를 전환하거나 블록을 해제할 수 있습니다. 읽기 전용 화면과 내보낸 독립 HTML 파일에서는 저장된 `open` 상태와 스크립트 없는 네이티브 토글 동작이 그대로 유지됩니다. JSON, HTML, Markdown으로 저장하고 다시 열 때도 제목 인라인 서식, 중첩 본문, `open` 값이 보존됩니다.

Markdown을 가져올 때 문장 속 수식(`$...$`, `\(...\)`)과 독립된 블록 수식(`$$...$$`, `\[...\]`)을 인식합니다. 인라인 코드와 코드 블록은 그대로 둡니다. 툴바의 **수식 삽입**으로 새 수식을 추가하고, 기존 수식을 클릭하거나 선택한 상태에서 `Enter`를 누르면 KaTeX 미리보기를 보며 수정할 수 있습니다.

KaTeX가 표준 모드에서 렌더링되도록 호스트 페이지에 `<!doctype html>`을 사용하세요. `onChange`에 전달되는 `html`의 수식 요소에는 `data-latex`가 들어갑니다. 파일 저장 동작에서 생성하는 HTML에는 렌더링된 MathML도 포함됩니다. 코드 블록의 언어를 Mermaid로 설정하면 다이어그램을 미리 볼 수 있습니다.

## 에디터 설정

기본적으로 에디터는 본문 길이만큼 늘어나고, 페이지를 내리면 에디터가 화면에 있는 동안 툴바가 상단에 고정됩니다. 본문만 스크롤하려면 `TiptapEditor`에 `style={{height: '400px'}}` 또는 `style={{height: '100dvh'}}`를 지정하세요. 이 설정은 `documentToolbar`를 켜지 않아도 적용됩니다.

제목 메뉴에서 H1부터 H6까지 선택하고 현재 단계를 확인할 수 있습니다. 외부 에디터에서 제목 단계를 제한하면 해당 단계만 표시됩니다. 툴바가 컨테이너보다 길면 좌우 이동 버튼이 나타납니다. 버튼을 누르거나 가로로 스크롤해도 본문 선택은 유지됩니다.

`viewOnly`나 `editable={false}`로 문서를 읽을 때 화면보다 넓은 표는 Tab으로 선택하고 좌우 방향키로 스크롤할 수 있습니다. 편집 중에는 Tab으로 다음 셀로 이동합니다.

문단이나 제목의 일부를 선택해 콜아웃, 인용문, 코드 블록으로 바꾸면 앞뒤 글자의 서식이 유지됩니다. 한 번 실행 취소하면 원래 선택 영역과 서식이 돌아옵니다. 서로 다른 목록 항목이나 표 셀에 걸친 선택은 그대로 둡니다.

코드 블록은 텍스트와 줄바꿈을 보존합니다. 변환할 범위에 본문 이미지나 수식이 있으면 변환을 건너뜁니다. 커서만 있으면 해당 문단 전체를 검사하므로, 이미지나 수식 주변의 글만 바꾸려면 글을 선택하세요.

| 필요한 동작 | 설정 |
| --- | --- |
| 언어 변경 | `locale="ko"` 또는 `locale="en"`을 지정합니다. 일부 문구만 바꾸려면 `labels`를 사용합니다. |
| 표시 밀도 조절 | `density={0.9}`처럼 숫자 하나를 넘기거나 `{fontScale, spacingScale, componentScale}`로 따로 지정합니다. 생략하거나 유효하지 않은 값은 `1`로 처리합니다. |
| 편집 잠금 | `editable={false}`로 편집을 막을 수 있습니다. `viewOnly`는 편집 도구와 코드 언어 선택을 숨깁니다. 테마 전환과 코드 복사는 가능하며, Mermaid는 미리보기, 코드, 둘 다 중에서 선택할 수 있습니다. |
| Mermaid 표시와 테마 | 기본값은 Mermaid `default` 테마, 밝은 미리보기 바탕, `securityLevel: 'strict'`입니다. View Only에서는 메뉴로 코드, 미리보기, 둘 다를 전환하며 `codeBlockOptions={{ mermaid: { preview: true } }}`를 주면 메뉴 없이 다이어그램과 복사 버튼만 표시합니다. `codeBlockOptions={{ mermaid: { themes: { light, dark } } }}`로 라이트/다크별 `theme`, `themeVariables`, `fontFamily`, `flowchart`, `sequence`, `gantt`를 선택적으로 지정할 수 있습니다. |
| 코드 하이라이팅과 복사 버튼 | 명시된 코드 펜스는 `lowlight`가 지원하는 전체 언어를 하이라이팅하며(`shell`은 Bash 별칭으로 처리되고 `shell-session`, `console`도 유지됩니다), 자동 감지는 주요 13개 언어 목록으로 제한합니다. 드롭다운은 주요 언어만 간결하게 표시하되, 확장 언어나 알 수 없는 언어의 식별자와 원문은 그대로 유지합니다. 예: `codeBlockOptions={{ typescript: { showCopyButton: false } }}`. 언어가 없거나 인식되지 않으면 `plaintext` 설정을 사용합니다. |
| 이미지 업로드 연동 | `onImageUpload`로 저장소를 연결합니다. 업로드는 순차 처리되며 진행 상태와 취소를 지원합니다. 핸들러가 없으면 base64를 사용합니다. |

한 번에 이미지 3장까지 처리합니다. 예를 들어 `<TiptapEditor imageUploadLimit={10} onImageUpload={upload} />`로 10장까지 허용할 수 있습니다. 파일마다 이미지 타입과 5 MiB 제한을 검사하고, 유효한 파일부터 선택 순서대로 처리합니다. 한도 초과나 검증 실패는 파일별로 표시됩니다.

에디터 우측 하단의 상태 버튼을 누르면 파일별 진행 상태와 오류가 보입니다. Tab으로 동작을 선택하고 Escape로 목록을 닫을 수 있습니다. 키보드로 파일을 취소하거나 제외하면 다음 파일로 이동합니다. 마지막 파일을 지우면 이전 파일로 이동합니다. 전송률을 보고한 파일만 백분율로 표시합니다. 100%를 보고한 뒤 업로더가 응답할 때까지는 **서버 처리 중**으로 표시합니다.

업로드 중이거나 실패한 파일이 있으면 목록에는 해당 파일만 표시하고, 상태 버튼의 완료 수에는 이미 끝난 파일도 포함합니다. 파일을 취소하거나 제외하면 전체 수가 줄어듭니다. 남은 파일이 모두 성공하면 완료 알림이 잠시 표시된 뒤 사라집니다.

업로드를 시작할 때의 위치를 추적하므로 다른 곳에서 편집해도 이미지가 그 선택을 덮어쓰지 않습니다. 같은 문서에서 `viewOnly`나 `editable={false}`로 전환하면 새 업로드를 막고, 이미 시작한 작업과 실패 내역은 유지합니다. 에디터가 언마운트되면 진행 중인 요청을 취소하고 부모에 알린 수치를 0으로 초기화합니다. 삽입 위치가 지워지면 해당 요청을 취소하고 이유를 표시합니다. 실패한 요청은 편집 모드에서 해당 파일만 다시 시도하거나 제외할 수 있습니다. 영구 오류는 `throw Object.assign(new Error('지원하지 않는 형식'), {retryable: false})`처럼 표시하세요. 업로더는 세 번째 인자로 전달된 `AbortSignal`을 전송에 연결하세요.

기존 Mermaid `viewOnlyMode`는 제거되었습니다. `interactive`는 설정을 생략하고, `preview-with-copy`는 `{ preview: true }`로 바꾸세요. `preview-only`처럼 뷰어에서만 복사를 숨기려면 `{ preview: true, showCopyButton: !viewOnly }`를 사용하세요.

#### Mermaid 사용자 지정 테마

`codeBlockOptions.mermaid.themes`를 생략하면 기존과 동일하게 흰 배경과 Mermaid `default` 테마를 사용합니다. 앱의 라이트/다크 팔레트에 맞추려면 필요한 테마 설정만 선택적으로 전달하세요. 내부에서 전역 초기화와 렌더링을 직렬화하므로 서로 다른 설정의 에디터를 한 페이지에 함께 렌더링해도 설정이 섞이지 않으며, `securityLevel: 'strict'`가 항상 유지됩니다.

```tsx
<TiptapEditor
  codeBlockOptions={{
    mermaid: {
      themes: {
        light: {
          theme: 'base',
          fontFamily: 'Inter, system-ui, sans-serif',
          themeVariables: {
            background: '#f8fafc',
            primaryColor: '#e8f0fe',
            primaryBorderColor: '#1a73e8',
            primaryTextColor: '#1e293b',
            lineColor: '#3498db',
          },
          flowchart: {curve: 'basis', nodeSpacing: 44},
        },
        dark: {
          theme: 'base',
          fontFamily: 'Inter, system-ui, sans-serif',
          themeVariables: {
            darkMode: true,
            background: '#1e242c',
            primaryColor: '#243447',
            primaryBorderColor: '#64b5f6',
            primaryTextColor: '#e2e8f0',
            lineColor: '#60a5fa',
          },
        },
      },
    },
  }}
/>
```

번들 크기 참고: `lowlight`의 전체 언어(`all`)를 등록하면 12개 언어만 수동 등록할 때보다 Vite 소비자 앱 번들이 약 874 kB(gzip 기준 약 276 kB) 커집니다. 복사된 소스를 직접 관리하므로 번들 크기가 중요하다면 `lowlight.ts`에서 필요한 언어만 등록하도록 줄일 수 있습니다.

`TiptapEditor.css`는 에디터와 기본 ProseMirror 스타일을 `.tiptap-editor-root` 아래로 제한합니다. 내부 에디터는 Tiptap이 `document.head`에 CSS를 자동 삽입하지 않도록 설정합니다. 외부 에디터를 넘길 때도 전역 삽입을 막으려면 `injectCSS: false`를 지정하세요.

기본 에디터는 일반 DOM을 사용하므로 사용처의 스타일이 영향을 줄 수 있습니다. Shadow DOM으로 감싼다면 그 안에 `TiptapEditor.css`와 `katex/dist/katex.min.css`를 함께 로드합니다.

### 테마

| 원하는 동작 | `themeOptions` |
| --- | --- |
| 토글만 숨기기 | `{showToggle: false}` |
| 항상 밝게 또는 어둡게 | `{value: 'light'}` 또는 `{value: 'dark'}` |
| 운영체제 설정 따라가기 | `{value: 'system'}`. 페이지를 열어 둔 상태에서도 반영됩니다. |
| 앱 상태로 제어하기 | `{value: appTheme, onChange: setAppTheme}`. 토글을 누르면 앱에 변경을 요청합니다. |

고정 모드와 시스템 모드에는 토글이 없습니다. 직접 전환하는 기본 모드는 저장된 테마, `defaultValue`, 시스템 설정 순으로 초기값을 선택합니다. 기존 `theme`, `defaultTheme`, `onThemeChange`도 계속 사용할 수 있으며, 함께 지정하면 대응하는 `themeOptions` 값이 우선합니다.

SSR에서는 편집기 틀을 먼저 렌더링하고 본문 편집기는 브라우저에서 마운트합니다. 서버는 OS 설정이나 브라우저 쿠키를 읽지 않으므로 시스템 모드는 다크 기준, 수동 모드는 `defaultValue`(생략 시 다크)로 시작합니다. 브라우저가 서버 HTML에 연결된 뒤 실제 설정을 반영합니다. 서버에서도 같은 색을 보여야 한다면 앱에서 결정한 테마를 `value`로 전달하세요.

색상을 바꾸려면 밝은 테마와 어두운 테마 중 필요한 쪽의 토큰만 지정하세요. 값은 에디터 인스턴스에만 적용되므로 같은 페이지에서도 서로 다른 팔레트를 사용할 수 있습니다.

```tsx
<TiptapEditor themeOptions={{
  value: 'system',
  tokens: {
    light: {'--tiptap-content-bg': '#fffaf4', '--tiptap-fg': '#33291e'},
    dark: {'--tiptap-content-bg': '#201e24', '--tiptap-fg': '#f5edf8'},
  },
}} />
```

#### 이름 있는 테마

`themes`에 밝기 기준(`base`)과 토큰을 등록하고 `value: 'ocean'`으로 선택할 수 있습니다. 같은 이름이라도 각 에디터에 전달한 정의만 사용합니다. 아래 설정은 낮에는 기본 라이트 테마를, 시스템이 다크 모드일 때는 `ocean`을 적용합니다.

```tsx
<TiptapEditor themeOptions={{
  value: 'system',
  systemThemes: {dark: 'ocean'},
  themes: {
    ocean: {base: 'dark', tokens: {
      '--tiptap-content-bg': '#10232c',
      '--tiptap-code-control-bg': '#18343e',
      '--tiptap-syntax-keyword': '#97e5dc',
    }},
  },
}} />
```

기본 팔레트 위에 `tokens[base]`, 이름 있는 테마의 `tokens` 순으로 적용됩니다. 추가 CSS는 `.tiptap-editor-root[data-theme-name="ocean"]`으로 제한하세요. `data-theme`는 계속 `light` 또는 `dark`입니다. 이름 있는 테마는 앱에서 선택하며 편집기 토글은 숨깁니다. `light`, `dark`, `system`은 예약 이름입니다. 등록하지 않은 이름을 직접 지정하면 `defaultValue`(생략 시 `light`), 시스템 매핑에서 지정하면 해당 시스템 밝기로 돌아갑니다.

## 생성 소스와 의존성

[에디터 템플릿](../../templates/tiptap-editor)은 복사 위치에 React 소스로 들어갑니다. `index.ts` 진입점에서 에디터를 가져오고 `TiptapEditor.css`를 별도로 추가합니다. 컴포넌트, 확장, 로컬 아이콘과 `labels.json`은 복사된 폴더 안에서 관리합니다.

### 복사된 소스 구조와 수정 위치

복사된 파일은 모두 앱에서 소유하므로 props만으로 부족한 커스터마이징은 아래 파일을 직접 수정하세요.

| 바꾸고 싶은 부분 | 복사된 폴더 안의 대상 파일 |
| --- | --- |
| 공개 진입점과 타입 | `index.ts`, `types.ts` |
| 툴바 구성, 버튼 순서, 컨트롤 추가 또는 제거 | `TiptapEditor.tsx`, `components/` |
| Tiptap 확장, Markdown 규칙, 에디터 명령 | `index.hooks.ts`, `extensions/`, `markdown.ts` |
| 스타일, 여백, 시각적 커스터마이징 | `TiptapEditor.css`, `TiptapEditorCodeTheme.css` |
| 기본 테마 팔레트와 CSS 변수 토큰 | `palette.ts` |
| UI 문구와 다국어(`ko`, `en`) | `labels.json`, `labels.ts` |
| 코드 하이라이팅 언어 목록과 번들 크기 축소 | `lowlight.ts`, `constants.ts`, `components/CodeBlockNodeView.tsx` |
| Mermaid 미리보기 렌더링과 기본 테마 | `components/MermaidPreview.tsx`, `documentCode.ts` |
| 툴바 SVG 아이콘 | `icons/` |

[템플릿 의존성 메타데이터](../../templates/tiptap-editor/dependencies.json)는 CLI가 소비자 앱의 `package.json`에 추가하는 런타임 의존성 목록입니다. 이 파일 자체는 복사되지 않습니다. 저장소 루트의 [package.json](../../package.json)은 CLI 자체에 쓰입니다.

CLI는 호환되는 기존 의존성 선언을 유지하고, 충돌은 복사하거나 `package.json`을 수정하기 전에 알립니다. 필요한 런타임 패키지는 `dependencies`에 두거나 라이브러리라면 필수 peer 의존성으로 선언합니다. 개발 전용이나 선택 의존성으로만 선언하면 충족되지 않습니다. Tiptap 범위는 템플릿이 고정한 릴리스를 포함해야 하고 실제로 설치된 Tiptap 패키지 버전은 일치해야 합니다. 그 외 패키지도 지원 버전에 맞춰야 하며, 예를 들어 Mermaid 10이나 11을 사용 중이라면 별도로 업그레이드해야 합니다.

이 프로젝트는 npm이나 GitHub Packages에 게시하지 않고 Git을 통해 배포합니다. CLI는 의존성을 설치하거나 소비자 앱의 잠금 파일을 직접 바꾸지 않으며, 이전에 복사한 에디터도 자동으로 갱신하지 않습니다. 다시 복사할 때는 기존 변경을 확인하거나 필요한 수정만 사용처에 옮기세요.

## 유지보수

개발 중에는 [검증 명령](../../README.md#local-verification)에서 변경 범위에 맞는 검사를 선택합니다. 병합 전에는 `pnpm test`를 실행하고 화면에 영향을 주는 변경은 캡처를 비교합니다.

```sh
TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR="$PWD/.artifacts/visual-regression/tiptap-editor-kit" pnpm smoke:vite
```

스크린샷은 같은 뷰포트에서 비교하세요. 테스트는 `.tmp/smoke-vite`를 다시 만듭니다. `pnpm dev`를 실행하고 **Load full sample**을 누르면 문서 기능과 모든 코드 언어를 한 화면에서 확인할 수 있습니다. 데모는 `.tmp/demo-vite`를 사용하므로 테스트를 먼저 실행할 필요가 없습니다. 저장소 작업 규칙은 [AGENTS.md](../../AGENTS.md)에, 현재 아키텍처 메모와 향후 개선 과제는 [HANDOFF.md](../HANDOFF.md)에 정리되어 있습니다.

## 라이선스

[MIT](../../LICENSE). 템플릿에 포함된 로컬 SVG 아이콘(Lucide, Radix Icons)의 저작권과 라이선스 고지는 [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md)에 정리되어 있으며, CLI 복사 시 생성 폴더 안의 `LICENSE` 파일로 함께 복사됩니다. 빌드 번들을 재배포하는 소비자 앱은 런타임 및 전이 의존성의 라이선스(예: Mermaid 12의 전이 의존성 `elkjs`, `EPL-2.0 OR GPL-3.0-or-later`)도 함께 확인하세요.
