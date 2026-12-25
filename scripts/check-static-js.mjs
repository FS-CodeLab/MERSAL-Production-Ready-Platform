import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = process.cwd();
const sharedDir = path.join(root, "public", "shared");
const htmlFiles = [
  "public/admin/index.html",
  "public/citizen/index.html",
  "public/captain/index.html",
  "public/business/index.html"
];
let checked = 0;
for (const file of fs.readdirSync(sharedDir).filter((name) => name.endsWith(".js"))) {
  const full = path.join(sharedDir, file);
  new vm.Script(fs.readFileSync(full, "utf8"), { filename: full });
  checked++;
}
for (const relative of htmlFiles) {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, "utf8");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let inlineIndex = 0;
  for (const match of scripts) {
    const attrs = match[1] || "";
    const source = match[2] || "";
    if (!source.trim() || /\bsrc\s*=/.test(attrs) || /application\/(ld\+json|json)/i.test(attrs)) continue;
    inlineIndex++;
    new vm.Script(source, { filename: relative + "#inline-" + inlineIndex });
    checked++;
  }
}
console.log("Static JavaScript syntax check passed (" + checked + " scripts).");
