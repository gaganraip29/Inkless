// Prints the unique English sources (with their Marathi, for context) numbered, a range at a time.
const t = require("./todo.json");
const { kind } = require("./kinds.cjs");
const seen = new Map();
for (const o of t) if (kind(o.en) !== "expr" && !seen.has(o.en)) seen.set(o.en, o);
const all = [...seen.values()];
const [a, b] = [Number(process.argv[2] || 0), Number(process.argv[3] || all.length)];
if (process.argv[4] === "count") { console.log(all.length); process.exit(0); }
all.slice(a, b).forEach((o, i) => console.log(`${a + i}\t${o.file.replace(/^src\//, "")}\t${o.en}`));
