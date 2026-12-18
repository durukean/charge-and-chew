/* The published index.html without its developer comments: 40% of the compressed page
   (199 KB -> ~120 KB, 2026-12-18) that nobody's phone needs. The repo keeps them.

       node --expose-internals tools/strip_comments.js <in.html> <out.html>

   Comments are found by acorn (the parser inside Node), never by a regex, and the result is
   parsed again: unless every script's syntax tree is identical the file is not written and this
   exits 1, and publish.py ships the original. */
'use strict';
const fs = require('fs');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const OPT = { ecmaVersion: 'latest', sourceType: 'script' };
const tree = src => JSON.stringify(acorn.parse(src, OPT), (k, v) => k === 'start' || k === 'end' ? undefined : typeof v === 'bigint' ? String(v) : v);

/* Cut [from, to): a comment alone on its lines goes with them; one inside a line leaves a space,
   or a line break if it held one (automatic semicolons depend on those). */
function cut(src, ranges) {
  let out = '', at = 0;
  for (const [a, b] of ranges) {
    const ls = src.lastIndexOf('\n', a - 1) + 1, le = src.indexOf('\n', b);
    if (ls >= at && le >= 0 && !src.slice(ls, a).trim() && !src.slice(b, le).trim()) { out += src.slice(at, ls); at = le + 1; continue; }
    out += src.slice(at, a) + (src.slice(a, b).includes('\n') ? '\n' : ' '); at = b;
  }
  return out + src.slice(at);
}
function js(src) {
  const ranges = [];
  acorn.parse(src, Object.assign({ onComment: (block, text, a, b) => ranges.push([a, b]) }, OPT));
  const out = cut(src, ranges);
  if (tree(out) !== tree(src)) throw new Error('a script changed meaning');
  return out;
}
function css(src) {
  const ranges = [], re = /"(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|\/\*[^]*?\*\//g;   // strings first: content:"/*" is not a comment
  for (let m; (m = re.exec(src));) if (m[0][0] === '/') ranges.push([m.index, m.index + m[0].length]);
  return cut(src, ranges);
}
const [, , from, to] = process.argv;
const html = fs.readFileSync(from, 'utf8');
const out = html.replace(/(<script>)([^]*?)(<\/script>)/g, (m, a, b, c) => a + js(b) + c)
                .replace(/(<style>)([^]*?)(<\/style>)/g, (m, a, b, c) => a + css(b) + c);
fs.writeFileSync(to, out);
console.log(`${html.length} -> ${out.length} characters`);
