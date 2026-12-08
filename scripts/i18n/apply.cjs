// Adds kn / ta / te next to every { en, hi, mr } object whose English text has a translation in tx/*.txt
// (lines "index ¦ kn ¦ ta ¦ te", index = position in list.cjs). "SKIP" leaves an object for a hand edit.
const ts = require("typescript");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "../..");
const todo = require("./todo.json");
const { kind } = require("./kinds.cjs");

const seen = new Map();
for (const o of todo) if (kind(o.en) !== "expr" && !seen.has(o.en)) seen.set(o.en, o);
const sources = [...seen.keys()];

const tx = new Map();
for (const f of fs.readdirSync(path.join(__dirname, "tx")).sort()) {
  for (const line of fs.readFileSync(path.join(__dirname, "tx", f), "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split(" ¦ ");
    if (parts.length !== 4) throw new Error(`${f}: bad line: ${line.slice(0, 80)}`);
    const i = Number(parts[0]);
    if (!(i in sources)) throw new Error(`${f}: no source ${i}`);
    if (parts[1] === "SKIP") continue;
    tx.set(sources[i], parts.slice(1));
  }
}
const missing = sources.filter((s) => !tx.has(s));
console.log(tx.size, "translated;", missing.length, "left for hand edits");

const code = (enSrc, text) => (enSrc.startsWith("`") ? "`" + text + "`" : JSON.stringify(text));

const files = [...new Set(todo.map((o) => o.file))];
let edits = 0;
for (const rel of files) {
  const file = path.join(root, rel);
  let src = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ins = [];
  const visit = (n) => {
    if (ts.isObjectLiteralExpression(n)) {
      const props = {};
      for (const p of n.properties) if (ts.isPropertyAssignment(p)) props[p.name.getText(sf)] = p;
      if (props.en && props.hi && props.mr && !props.kn) {
        const en = props.en.initializer.getText(sf);
        const t = tx.get(en);
        if (t) ins.push({ at: props.mr.getEnd(), text: `, kn: ${code(en, t[0])}, ta: ${code(en, t[1])}, te: ${code(en, t[2])}` });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  ins.sort((a, b) => b.at - a.at);
  for (const e of ins) src = src.slice(0, e.at) + e.text + src.slice(e.at);
  edits += ins.length;
  fs.writeFileSync(file, src);
}
console.log(edits, "objects filled");
