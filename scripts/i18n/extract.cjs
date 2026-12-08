// Finds every object literal written as { en, hi, mr } (screen text, labels, spoken lines) and lists
// the ones that do not yet have kn / ta / te. Output: scripts/i18n/todo.json  { file, pos, en, hi, mr }.
const ts = require("typescript");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "../..");
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f.name) && !/\.test\./.test(f.name)) files.push(p);
  }
})(path.join(root, "src"));
const out = [];
for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isObjectLiteralExpression(n)) {
      const props = {};
      for (const p of n.properties) if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) props[p.name.getText(sf)] = p;
      if (props.en && props.hi && props.mr && !props.kn) {
        const txt = (k) => (ts.isPropertyAssignment(props[k]) ? props[k].initializer.getText(sf) : k);
        out.push({ file: path.relative(root, file).split(path.sep).join("/"), line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, en: txt("en"), hi: txt("hi"), mr: txt("mr") });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
fs.writeFileSync(path.join(__dirname, "todo.json"), JSON.stringify(out, null, 1));
const uniq = new Set(out.map((o) => o.en));
console.log(out.length, "objects,", uniq.size, "unique English sources,", [...uniq].join("").length, "chars");
const byFile = {};
for (const o of out) byFile[o.file] = (byFile[o.file] || 0) + 1;
console.log(byFile);
