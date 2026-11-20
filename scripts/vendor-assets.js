// Copies browser libraries from node_modules into the renderer, which loads only local files (CSP `script-src 'self'`).
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const target = path.join(root, "src", "renderer", "vendor");
const prismDir = path.join(root, "node_modules", "prismjs");
const prismLanguages = ["core", "clike", "javascript", "bash", "python", "applescript"];

const prism = [
  // Highlighting runs only on request, never on page load.
  "window.Prism = { manual: true, disableWorkerMessageHandler: true };",
  ...prismLanguages.map((name) =>
    fs.readFileSync(path.join(prismDir, "components", `prism-${name}.min.js`), "utf8").trim(),
  ),
].join("\n");

fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, "prism.js"), prism + "\n");
fs.copyFileSync(path.join(prismDir, "LICENSE"), path.join(target, "prism.LICENSE"));
const version = require(path.join(prismDir, "package.json")).version;
fs.writeFileSync(
  path.join(target, "VERSIONS.json"),
  JSON.stringify({ prismjs: { version, languages: prismLanguages } }, null, 2) + "\n",
);
console.log(`Vendored prismjs ${version} into ${path.relative(root, target)}`);
