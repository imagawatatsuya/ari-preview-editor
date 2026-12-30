// Only committed, regular files from the production repository are eligible.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, posix } from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';

const files = [
  'components/ManuscriptFile.tsx', 'lib/manuscriptFile.ts',
  'components/ArticleLayout.tsx', 'components/NearbyPreview.tsx', 'components/PreviewReturnButton.tsx',
  'styles/article-layout.css', 'lib/manuscriptCount.ts',
  'components/usePreviewReturn.ts', 'components/FootnoteRenderer.tsx',
  'components/AnnotationTools.tsx', 'components/ManuscriptEditor.tsx',
  'components/ManuscriptEditor.css', 'styles/footnote-renderer.css',
  'lib/manuscriptLint.ts', 'lib/noteCorrection.ts', 'lib/formatLint.ts',
  'lib/editorIndentation.ts', 'assets/fonts/ari-novel-dashes.woff2',
  'assets/fonts/noto-serif-jp-dashes.woff2', 'public/licenses/OFL-Noto-Serif-JP.txt',
];
const manifest = 'public/editor-source.json';
const normalize = (path, bytes) => path.endsWith('.woff2') ? bytes :
  Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const check = process.argv[2] === '--check';
const previous = JSON.parse(readFileSync(manifest, 'utf8'));
const git = (...args) => execFileSync('git', ['-C', process.argv[2], ...args], {maxBuffer: 4*1024*1024});
const commit = check ? previous.commit : git('rev-parse','HEAD').toString().trim();
assert.match(commit,/^[a-f0-9]{40}$/);
const dependency = JSON.parse(readFileSync('package.json')).dependencies['jisage-core'];
if (!check) assert.equal(JSON.parse(git('show',commit+':package.json')).dependencies['jisage-core'],dependency);
const blobs = {};
for (const path of files) {
  for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) assert.ok(lstatSync(dir).isDirectory());
  assert.ok(lstatSync(path).isFile());
  const src = path.replace('lib/editorIndentation.ts','shared/editorIndentation.ts');
  if (!check) assert.match(git('ls-tree',commit,'--',src).toString(),/^100644 blob /);
  let buffer = normalize(path,check ? readFileSync(path) : git('show',commit+':'+src));
  if (!check && /\/(AnnotationTools|ManuscriptEditor)\.tsx$/.test(path)) {
    buffer = Buffer.from(buffer.toString().replaceAll('RefObject<HTMLTextAreaElement>', 'RefObject<HTMLTextAreaElement | null>'));
  }
  if (!check && path === 'components/ArticleLayout.tsx') {
    buffer = Buffer.from(buffer.toString().replace("'../shared/editorIndentation'", "'../lib/editorIndentation'"));
  }
  if (/\.tsx?$/.test(path)) {
    const source = ts.createSourceFile(path,buffer.toString(),ts.ScriptTarget.Latest,true);
    function inspect(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        const name = node.moduleSpecifier?.text;
        if (name && !['react','react-dom','jisage-core'].includes(name)) {
          assert.ok(name.startsWith('.') && ['','.ts','.tsx'].some(ext =>
            files.includes(posix.join(dirname(path),name+ext))), 'Unapproved editor dependency');
        }
      }
      assert.ok(node.kind !== ts.SyntaxKind.ImportKeyword && !ts.isImportEqualsDeclaration(node));
      if (ts.isIdentifier(node)) assert.ok(!/^(require|supabase|fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|eval|process)$/.test(node.text), 'Unexpected external access');
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  if (path.endsWith('.css')) {
    const css = buffer.toString().replaceAll("url('../assets/fonts/ari-novel-dashes.woff2')",'');
    assert.doesNotMatch(css, /@import|url\s*\(/i);
  }
  blobs[path] = buffer;
}
const hashes = Object.fromEntries(files.map(path => [path,digest(blobs[path])]));
const next = { commit, dependency, hashes };
if (check) {
  assert.deepEqual(next,previous);
} else {
  for (const path of files) if (!normalize(path,readFileSync(path)).equals(blobs[path])) writeFileSync(path,blobs[path]);
  if (JSON.stringify(hashes) !== JSON.stringify(previous.hashes) || previous.dependency !== dependency)
    writeFileSync(manifest, JSON.stringify(next,null,2)+'\n');
  if (process.argv.includes('--stage')) execFileSync('git',['add','--',...files,manifest]);
}
console.log('Editor assets verified', commit);
