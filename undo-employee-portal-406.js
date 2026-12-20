// Takes step 406 back out. node undo-employee-portal-406.js <project-root>
// It puts back the files kept in .employee-portal-406-backup/ (only a file that is still as step 406 left it).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = process.argv[2] ? path.resolve(process.argv[2]) : "";
if (!root) { console.log("usage: node undo-employee-portal-406.js <project-root>"); process.exit(1); }
const R = (p) => path.join(root, p);
const MANIFEST = R(".employee-portal-406-manifest.json");
const BACKUP = R(".employee-portal-406-backup");
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
if (!fs.existsSync(MANIFEST)) { console.log("nothing to undo: step 406 is not installed (no manifest found)"); process.exit(0); }
const m = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
let problems = 0;
for (const e of m.files) {
  const b = path.join(BACKUP, e.file);
  if (e.before === null) {
    if (!fs.existsSync(R(e.file))) { continue; }
    if (sha(fs.readFileSync(R(e.file))) !== e.after) { console.log("COULD NOT undo (the file was changed after step 406): " + e.file); problems++; continue; }
    fs.unlinkSync(R(e.file));
    continue;
  }
  if (!fs.existsSync(R(e.file)) || !fs.existsSync(b)) { console.log("MISSING: " + e.file); problems++; continue; }
  if (sha(fs.readFileSync(R(e.file))) !== e.after) { console.log("COULD NOT undo (the file was changed after step 406): " + e.file); problems++; continue; }
  fs.writeFileSync(R(e.file), fs.readFileSync(b));
}
if (problems === 0) {
  fs.rmSync(BACKUP, { recursive: true, force: true });
  fs.unlinkSync(MANIFEST);
}
console.log(problems === 0 ? "OK: step 406 (payroll rounding by currency) was removed." : "Done with " + problems + " problem(s): the manifest was kept. Send me the lines above.");
