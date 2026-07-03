import {useMemo} from 'react';

import type {TiptapEditorLabels} from './types';

export const DEFAULT_TIPTAP_LABELS: TiptapEditorLabels = {
  placeholder: '내용을 입력하세요.',
  toolbar: {
    ariaLabel: '텍스트 편집 도구',
  },
  groups: {
    history: '기록',
    blockFormatting: '블록 서식',
    marks: '글자 서식',
    scriptMarks: '첨자',
    alignment: '정렬',
    insert: '삽입',
    theme: '테마',
  },
  history: {
    undo: '실행 취소',
    redo: '다시 실행',
  },
  theme: {
    switchToLight: '라이트 테마로 전환',
    switchToDark: '다크 테마로 전환',
  },
  blocks: {
    paragraph: '문단',
    heading: '제목',
    list: '목록',
    headingLevel: '제목 {{level}}',
    blockquote: '인용문',
    codeBlock: '코드 블록',
    codeLanguage: '코드 언어',
    horizontalRule: '구분선',
  },
  lists: {
    bullet: '글머리 목록',
    ordered: '번호 목록',
    task: '작업 목록',
  },
  marks: {
    bold: '굵게',
    italic: '기울임',
    strike: '취소선',
    code: '인라인 코드',
    inlineCode: '인라인 코드',
    underline: '밑줄',
    textColor: '글자 색상',
    textColorInput: '글자 색상 선택',
    clearTextColor: '글자 색상 해제',
    unsetTextColor: '글자 색상 해제',
    highlight: '하이라이트',
    highlightInput: '하이라이트 색상 선택',
    clearHighlight: '하이라이트 해제',
    unsetHighlight: '하이라이트 해제',
    superscript: '위 첨자',
    subscript: '아래 첨자',
    link: '링크',
  },
  link: {
    label: '링크',
    url: '링크 URL',
    apply: '적용',
    remove: '제거',
    back: '뒤로',
  },
  align: {
    left: '왼쪽 정렬',
    center: '가운데 정렬',
    right: '오른쪽 정렬',
    justify: '양쪽 정렬',
  },
  table: {
    label: '표',
    insert: '표 삽입',
    insertTable: '표 삽입',
    addColumnBefore: '왼쪽 열 추가',
    addColumnAfter: '오른쪽 열 추가',
    deleteColumn: '열 삭제',
    addRowBefore: '위 행 추가',
    addRowAfter: '아래 행 추가',
    deleteRow: '행 삭제',
    toggleHeaderRow: '헤더 행 전환',
    toggleHeaderColumn: '헤더 열 전환',
    mergeOrSplit: '셀 병합/분할',
    deleteTable: '표 삭제',
  },
  image: {
    label: '이미지',
  },
  insert: {
    addImage: '이미지 추가',
    uploadingImage: '이미지 업로드 중',
    horizontalRule: '구분선',
  },
  customBlocks: {
    callout: '콜아웃',
    calloutBorderColor: '콜아웃 테두리 색상',
    calloutBorderColorShort: '선',
    calloutBackgroundColor: '콜아웃 배경 색상',
    calloutBackgroundColorShort: '배경',
    calloutBorderWidth: '콜아웃 테두리 두께',
    calloutBorderWidthShort: '두께',
    unsetCallout: '콜아웃 해제',
  },
  callout: {
    label: '콜아웃',
    borderColor: '콜아웃 테두리 색상',
    borderColorCompact: '선',
    backgroundColor: '콜아웃 배경 색상',
    backgroundColorCompact: '배경',
    borderWidth: '콜아웃 테두리 두께',
    borderWidthCompact: '두께',
    unset: '콜아웃 해제',
  },
  codeBlock: {
    copy: 'Copy',
    copied: 'Copied',
    failed: 'Failed',
    copyMermaid: 'Copy Mermaid',
  },
  codeLanguages: {
    plaintext: 'Plain text',
    bash: 'Bash',
    cpp: 'C++',
    css: 'CSS',
    html: 'HTML',
    java: 'Java',
    javascript: 'JavaScript',
    json: 'JSON',
    markdown: 'Markdown',
    mermaid: 'Mermaid',
    python: 'Python',
    sql: 'SQL',
    typescript: 'TypeScript',
  },
  mermaid: {
    errorTitle: 'Mermaid 렌더링 오류',
    emptyPreview: 'Mermaid 코드를 입력하세요.',
  },
  errors: {
    imageUploadMaxCount: '이미지는 최대 {{max}}개까지 업로드할 수 있습니다.',
    imageFileOnly: '이미지 파일만 업로드할 수 있습니다.',
    imageMaxFileSize: '이미지는 최대 {{max}}MB까지 업로드할 수 있습니다.',
    imageReadFailed: '이미지를 읽을 수 없습니다.',
    imageUploadFailed: '이미지 업로드에 실패했습니다.',
  },
};

type AnyRecord = Record<string, unknown>;

function deepMerge<T extends AnyRecord>(base: T, override?: Partial<T>): T {
  if (!override) return base;
  const result: AnyRecord = {...base};
  for (const [key, value] of Object.entries(override)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && typeof result[key] === 'object') {
      result[key] = deepMerge(result[key] as AnyRecord, value as AnyRecord);
    } else if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as T;
}

function resolvePath(source: AnyRecord, key: string) {
  return key.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as AnyRecord)[part];
  }, source);
}

function interpolate(template: string, params?: Record<string, string | number>) {
  if (!params) return template;
  return template.replace(/{{\s*(\w+)\s*}}/g, (_, key) => String(params[key] ?? ''));
}

export function useTiptapTranslation(labelOverrides?: Partial<TiptapEditorLabels>) {
  const labels = useMemo(
    () => deepMerge(DEFAULT_TIPTAP_LABELS as unknown as AnyRecord, labelOverrides as AnyRecord | undefined) as unknown as TiptapEditorLabels,
    [labelOverrides],
  );

  return {
    labels,
    t(key: string, params?: Record<string, string | number>) {
      const value = resolvePath(labels as unknown as AnyRecord, key);
      return interpolate(typeof value === 'string' ? value : key, params);
    },
  };
}
