#!/usr/bin/env node
/**
 * Ardu-Labs UTF-8 & Mojibake Audit Script
 * Usage: node scripts/check-encoding.js
 * Exits with code 1 if any UTF-8 BOM, U+FFFD replacement char, or mojibake pattern is found.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const EXTS = new Set([".html", ".js", ".css", ".json", ".sql", ".md"]);
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "playwright-report",
  "test-results",
]);
const SKIP_FILES = new Set(["package-lock.json", "check-encoding.js"]);

// Common UTF-8-as-Windows-1252/Latin-1 mojibake signatures + U+FFFD replacement char
const MOJIBAKE_RE =
  /[\uFFFD]|âœ|â†|â€|âš|â˜|â™|â–|â—|â”|â•|â³|â°|â­|â¬|âž|â¤|â¥|Ã[\x80-\xBF]|Â[\x80-\xBF\u00A0-\u00FF]|ðŸ|ï¸/;

const findings = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const fullPath = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (SKIP_FILES.has(ent.name)) continue;
    if (!EXTS.has(path.extname(ent.name).toLowerCase())) continue;

    const buf = fs.readFileSync(fullPath);
    const hasBom =
      buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    const text = buf.toString("utf8");
    const lines = text.split(/\r?\n/);
    const hits = [];

    lines.forEach((line, idx) => {
      if (MOJIBAKE_RE.test(line)) {
        hits.push({ line: idx + 1, text: line.trim().slice(0, 140) });
      }
    });

    if (hasBom || hits.length > 0) {
      findings.push({
        file: path.relative(ROOT, fullPath).replace(/\\/g, "/"),
        hasBom,
        hits,
      });
    }
  }
}

walk(ROOT);

if (findings.length === 0) {
  console.log("OK: Tidak ditemukan karakter mojibake, U+FFFD, atau UTF-8 BOM.");
  process.exit(0);
}

console.log(`Ditemukan masalah encoding pada ${findings.length} file:\n`);
for (const f of findings) {
  console.log(`- ${f.file}${f.hasBom ? " [UTF-8 BOM]" : ""} (${f.hits.length} baris)`);
  for (const h of f.hits) {
    console.log(`    L${h.line}: ${h.text}`);
  }
}
process.exit(1);
