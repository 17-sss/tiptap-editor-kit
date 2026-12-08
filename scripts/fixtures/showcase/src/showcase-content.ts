/// <reference types="vite/client" />

import previewImage from './showcase-image.png?inline';

const codeExamples = [
  ['java', 'Java', `public class Greeting {
    public static void main(String[] args) {
        System.out.println("Hello, Java!");
    }
}`],
  ['javascript', 'JavaScript', `const names = ['Ada', 'Grace'];
const greetings = names.map(name => 'Hello, ' + name);
console.log(greetings);`],
  ['typescript', 'TypeScript', `interface Note {
  title: string;
  pinned: boolean;
}

const note: Note = { title: 'Launch checklist', pinned: true };`],
  ['python', 'Python', `def greet(name: str) -> str:
    return f"Hello, {name}"

print(greet("Ada"))`],
  ['cpp', 'C++', `#include <iostream>

int main() {
    std::cout << "Hello, C++!" << '\\n';
    return 0;
}`],
  ['bash', 'Bash', `#!/usr/bin/env bash
files=("notes.md" "checklist.md")
for file in "\${files[@]}"; do
  printf '%s\\n' "$file"
done`],
  ['html', 'HTML', `<article id="release-notes">
  <h1>Release notes</h1>
  <p class="summary">Ready for review.</p>
</article>`],
  ['css', 'CSS', `.summary {
  margin-block: 0.75rem;
  color: #185bb5;
  font-weight: 600;
}`],
  ['json', 'JSON', `{
  "title": "Release notes",
  "version": 2,
  "published": false,
  "tags": ["draft", "internal"]
}`],
  ['sql', 'SQL', `SELECT title, updated_at
FROM documents
WHERE status = 'draft' AND version >= 2
ORDER BY updated_at DESC;`],
  ['markdown', 'Markdown', `# Release notes

- **Added:** Java examples
- \`pnpm dev\` starts the demo

> Ready for review.`],
  ['plaintext', 'Plain text', `title = Release notes
status = ready for review`],
  ['mermaid', 'Mermaid', `flowchart LR
    A[Draft] --> B[Review]
    B --> C[Publish]`],
] as const;

function escapeCode(code: string) {
  return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const codeBlocks = codeExamples.map(([language, label, code]) =>
  `<h3>${label}</h3><pre><code class="language-${language}">${escapeCode(code)}</code></pre>`,
).join('\n');

export const initialSample = `<h1>Release notes</h1>
<p>This draft is ready for review.</p>
<ul><li><p>Summarize the changes.</p></li><li><p>Confirm the release date.</p></li></ul>`;

export const fullSample = String.raw`<h1>Full editor sample</h1>
<h2>Text and formatting</h2>
<h3>Heading level 3</h3>
<h4>Heading level 4</h4>
<h5>Heading level 5</h5>
<h6>Heading level 6</h6>
<p><strong>Bold</strong>, <em>italic</em>, <u>underlined</u>, <s>struck through</s>, and <code>inline code</code>.</p>
<p><span style="color:#9c5ade">Colored text</span>, <mark style="background-color:#ffe079;color:#182233">highlighted text</mark>, H<sub>2</sub>O, x<sup>2</sup>, and <a href="https://example.com/" title="Example website">a link</a>.</p>
<p>First line<br>Second line in the same paragraph</p>
<p style="text-align:left">Left aligned</p>
<p style="text-align:center">Centered</p>
<p style="text-align:right">Right aligned</p>
<p style="text-align:justify">Justified text: the team collects release notes, reviews the changes, and prepares a short summary for everyone who uses the application. The summary stays with the draft until the release is ready to publish.</p>
<hr>
<h2>Lists, quotes, and callouts</h2>
<ul><li><p>Customer notes</p><ul><li><p>Nested bullet</p></li></ul></li><li><p>Release summary</p></li></ul>
<ol start="3"><li><p>Review the draft</p></li><li><p>Publish the notes</p></li></ol>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="true"><p>Write the first draft</p></li>
  <li data-type="taskItem" data-checked="false"><p>Review with the team</p></li>
</ul>
<blockquote><p>Good release notes start with what changed for the reader.</p></blockquote>
<callout data-border-color="#4680cf" data-border-width="2px"><p><strong>Review note:</strong> Check links and screenshots before publishing.</p></callout>
<h2>Table</h2>
<table><tbody>
  <tr><th><p>Item</p></th><th><p>Status</p></th><th><p>Owner</p></th></tr>
  <tr><th><p>Draft</p></th><td><p>Ready</p></td><td><p>Ada</p></td></tr>
  <tr><td colspan="2"><p>Merged cells</p></td><td><p>Grace</p></td></tr>
</tbody></table>
<h2>Images</h2>
<p>An inline image <img data-tiptap-inline-image src="${previewImage}" width="64" alt="Inline editor screenshot"> inside a sentence.</p>
<img src="${previewImage}" width="440" style="text-align:center" alt="Resizable editor screenshot">
<h2>Math</h2>
<p>Inline formula: <span data-type="inline-math" data-latex="E=mc^2"></span>.</p>
<div data-type="block-math" data-latex="\frac{a}{b}=\sqrt{x^2+y^2}"></div>
<h2>Code blocks</h2>
${codeBlocks}`;
