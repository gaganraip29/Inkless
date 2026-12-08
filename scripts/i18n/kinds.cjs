// Groups todo.json entries: plain strings, templates with ${...}, and other expressions.
const t = require("./todo.json");
const kind = (e) => (/^"(?:[^"\\]|\\.)*"$/.test(e) ? "str" : /^`[^`]*`$/.test(e) ? (e.includes("${") ? "tmpl" : "str") : "expr");
const c = {};
for (const o of t) c[kind(o.en)] = (c[kind(o.en)] || 0) + 1;
console.log(c);
if (process.argv[2]) for (const o of t) if (kind(o.en) === process.argv[2]) console.log(o.file + ":" + o.line, "|", o.en.slice(0, 100), "|", o.mr.slice(0, 70));
module.exports = { kind };
