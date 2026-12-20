// Currency, step 406: the payroll calculation rounds every amount to the payroll rounding by currency of the company (the dinar stays as it is).
// node patch-employee-portal-406.js <project-root>
// Needs step 405. No SQL. The changed files must be exactly as the earlier steps left them.
// the old files are kept in .employee-portal-406-backup/ and undo-employee-portal-406.js puts them back.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = process.argv[2] ? path.resolve(process.argv[2]) : "";
if (!root) { console.log("usage: node patch-employee-portal-406.js <project-root>"); process.exit(1); }
const R = (p) => path.join(root, p);
const MANIFEST = R(".employee-portal-406-manifest.json");
const BACKUP = R(".employee-portal-406-backup");
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
if (!fs.existsSync(R(".employee-portal-405-manifest.json"))) { console.log("FAILED: install package 405 first"); process.exit(1); }
if (fs.existsSync(MANIFEST)) { console.log("already: step 406"); process.exit(0); }

const LIST = JSON.parse(fs.readFileSync(path.join(__dirname, "files.json"), "utf8"));
// everything is checked first: nothing is changed unless every file is as expected
for (const e of LIST) {
  if (e.before === null) { if (fs.existsSync(R(e.file))) { console.log("FAILED: this new file already exists: " + e.file); process.exit(1); } }
  else if (!fs.existsSync(R(e.file))) { console.log("FAILED: file not found: " + e.file); process.exit(1); }
  else if (sha(fs.readFileSync(R(e.file))) !== e.before) { console.log("FAILED: this file is not as the earlier steps left it (it was changed): " + e.file); process.exit(1); }
  if (!fs.existsSync(path.join(__dirname, "files", e.file))) { console.log("FAILED: missing in the package: " + e.file); process.exit(1); }
}
for (const e of LIST) {
  if (e.before !== null) {
    fs.mkdirSync(path.dirname(path.join(BACKUP, e.file)), { recursive: true });
    fs.writeFileSync(path.join(BACKUP, e.file), fs.readFileSync(R(e.file)));
  }
  fs.mkdirSync(path.dirname(R(e.file)), { recursive: true });
  fs.writeFileSync(R(e.file), fs.readFileSync(path.join(__dirname, "files", e.file)));
}
fs.writeFileSync(MANIFEST, JSON.stringify({ at: new Date().toISOString(), files: LIST }, null, 2));
console.log("OK payroll rounding by currency (step 406): " + LIST.length + " files");
