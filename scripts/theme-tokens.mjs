// Converts fixed stone/amber utility classes in public site components to the
// themeable --site-* tokens. Values are identical today, but the Design panel
// can now change them. Admin UI components are included: outside the site
// wrapper they fall back to the :root defaults.
import fs from "node:fs";
import path from "node:path";

const stone = {
  50: "site-text",
  100: "site-text",
  200: "site-text-soft",
  300: "site-text-soft",
  400: "site-muted",
  500: "site-muted-dim",
  600: "site-muted-dim",
  700: "site-panel-strong",
  800: "site-panel",
  900: "site-bg-soft",
  950: "site-bg",
};
const amber = {
  100: "site-accent",
  200: "site-accent",
  300: "site-accent",
  400: "site-accent",
  500: "site-accent-strong",
  600: "site-accent-strong",
  950: "site-bg",
};

const re =
  /(?<![\w-])(bg|text|border|from|to|via|ring|shadow|decoration|outline|fill|stroke|divide)-(stone|amber)-(50|100|200|300|400|500|600|700|800|900|950)(\/\d+)?/g;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "ui") continue;
      walk(full, out);
    } else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out;
}

let changed = 0;
for (const file of walk("src")) {
  const source = fs.readFileSync(file, "utf8");
  const next = source.replace(re, (match, prefix, family, shade, opacity = "") => {
    const map = family === "stone" ? stone : amber;
    const token = map[shade];
    return token ? `${prefix}-${token}${opacity}` : match;
  });
  if (next !== source) {
    fs.writeFileSync(file, next);
    changed++;
    console.log("updated", file);
  }
}
console.log(`files updated: ${changed}`);
