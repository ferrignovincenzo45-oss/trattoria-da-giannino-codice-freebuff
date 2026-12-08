// Renames Worker module files to characters allowed by the hosting manifest,
// then rewrites the relative import specifiers so the bundle still resolves.
import fs from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "sitepkg/server";

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(base);
const original = files.map((f) => path.relative(base, f).split(path.sep).join("/"));

// New names: keep dirs, keep [A-Za-z0-9._-], collapse everything else to "-".
const mapping = new Map();
const used = new Set();
for (const rel of original) {
  const parts = rel.split("/");
  const file = parts.pop();
  const sanitize = (s) => s.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "x";
  const name = sanitize(file);
  const dir = parts.map((p) => sanitize(p)).join("/");
  let candidate = dir ? `${dir}/${name}` : name;
  let i = 1;
  while (used.has(candidate)) {
    const ext = path.extname(name);
    const stem = name.slice(0, name.length - ext.length);
    candidate = `${dir ? dir + "/" : ""}${stem}-${i++}${ext}`;
  }
  used.add(candidate);
  mapping.set(rel, candidate);
}

// Move files to their new locations.
for (const rel of original) {
  const from = path.join(base, rel);
  const to = path.join(base, mapping.get(rel));
  if (from === to) continue;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

// Remove now-empty directories.
function prune(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    prune(full);
    if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
  }
}
prune(base);

// Rewrite relative import/export specifiers and dynamic imports.
const specifier = /(["'])(\.{1,2}\/[^"']+\.m?js)\1/g;
for (const rel of original) {
  const newRel = mapping.get(rel);
  const file = path.join(base, newRel);
  const oldDir = path.posix.dirname(rel);
  const newDir = path.posix.dirname(newRel);
  const source = fs.readFileSync(file, "utf8");
  const next = source.replace(specifier, (match, quote, spec) => {
    const targetOld = path.posix.normalize(path.posix.join(oldDir, spec));
    if (!mapping.has(targetOld)) return match;
    const targetNew = mapping.get(targetOld);
    let relNew = path.posix.relative(newDir, targetNew);
    if (!relNew.startsWith(".")) relNew = "./" + relNew;
    return quote + relNew + quote;
  });
  if (next !== source) fs.writeFileSync(file, next);
}

const changed = original.filter((r) => mapping.get(r) !== r).length;
console.log(`files: ${original.length}, renamed: ${changed}`);
for (const rel of original.slice(0, 3)) console.log(`  ${rel} -> ${mapping.get(rel)}`);
