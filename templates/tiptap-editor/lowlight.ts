import bash from 'highlight.js/lib/languages/bash';
import cpp from 'highlight.js/lib/languages/cpp';
import hljsCss from 'highlight.js/lib/languages/css';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import html from 'highlight.js/lib/languages/xml';
import {createLowlight} from 'lowlight';

export const tiptapEditorLowlight = createLowlight();

tiptapEditorLowlight.register('bash', bash);
tiptapEditorLowlight.register('cpp', cpp);
tiptapEditorLowlight.register('css', hljsCss);
tiptapEditorLowlight.register('html', html);
tiptapEditorLowlight.register('java', java);
tiptapEditorLowlight.register('javascript', javascript);
tiptapEditorLowlight.register('json', json);
tiptapEditorLowlight.register('markdown', markdown);
tiptapEditorLowlight.register('plaintext', plaintext);
tiptapEditorLowlight.register('python', python);
tiptapEditorLowlight.register('sql', sql);
tiptapEditorLowlight.register('typescript', typescript);
