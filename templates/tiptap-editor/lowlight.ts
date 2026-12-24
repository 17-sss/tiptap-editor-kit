import {all, createLowlight} from 'lowlight';

const {shell: shellSession, ...languages} = all;
const lowlight = createLowlight(languages);
// Keep highlight.js's shell session grammar under "shell-session" (and its "console" alias)
// so ```shell fences highlight as Bash rather than requiring "$ " prompts.
lowlight.register('shell-session', shellSession);
lowlight.registerAlias('bash', 'shell');

// Explicit code fences can highlight any language bundled with lowlight.
// Keep automatic detection bounded so unlabeled blocks stay fast and predictable.
const autoDetectLanguages = [
  'bash',
  'cpp',
  'css',
  'xml',
  'java',
  'javascript',
  'json',
  'markdown',
  'plaintext',
  'python',
  'sql',
  'typescript',
  'yaml',
];

export const tiptapEditorLowlight = {
  ...lowlight,
  highlightAuto: (code: string, options?: Parameters<typeof lowlight.highlightAuto>[1]) =>
    lowlight.highlightAuto(code, {subset: autoDetectLanguages, ...options}),
};
