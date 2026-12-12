// Builds www/ from src/Study-HQ.html:
//  - precompiles the <script type="text/babel"> JSX (no Babel in the shipped app)
//  - bundles React/ReactDOM locally (no CDN)
//  - compiles Tailwind CSS from the markup (no Tailwind CDN)
//  - bundles the Google fonts locally (works fully offline)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const babel = require("@babel/core");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.join(root, "src", "Study-HQ.html");
const www = path.join(root, "www");
const nm = (p) => path.join(root, "node_modules", p);

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, "vendor"), { recursive: true });
fs.mkdirSync(path.join(www, "fonts"), { recursive: true });

let html = fs.readFileSync(src, "utf8");

// 1. JSX -> JS
const m = html.match(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/);
if (!m) throw new Error("Could not find <script type=\"text/babel\"> in source");
const compiled = babel.transformSync(m[1], { presets: [require.resolve("@babel/preset-react")], compact: false, comments: false }).code;
fs.writeFileSync(path.join(www, "app.js"), compiled);
html = html.replace(m[0], '<script src="app.js"></script>');

// 2. React vendor files
fs.copyFileSync(nm("react/umd/react.production.min.js"), path.join(www, "vendor", "react.production.min.js"));
fs.copyFileSync(nm("react-dom/umd/react-dom.production.min.js"), path.join(www, "vendor", "react-dom.production.min.js"));
html = html.replace(/<script src="https:\/\/unpkg\.com\/react@[^"]*"[^>]*><\/script>/, '<script src="vendor/react.production.min.js"></script>');
html = html.replace(/<script src="https:\/\/unpkg\.com\/react-dom@[^"]*"[^>]*><\/script>/, '<script src="vendor/react-dom.production.min.js"></script>');
html = html.replace(/<script src="https:\/\/unpkg\.com\/@babel\/standalone[^"]*"[^>]*><\/script>/, "");

// 3. Tailwind (scan the ORIGINAL source so every class is found)
fs.writeFileSync(path.join(root, "scripts", ".tw.config.cjs"), `module.exports={content:[${JSON.stringify(src)},${JSON.stringify(path.join(www, "app.js"))}],theme:{extend:{}},plugins:[]};`);
fs.writeFileSync(path.join(root, "scripts", ".tw.in.css"), "@tailwind base;@tailwind components;@tailwind utilities;");
execFileSync(process.execPath, [nm("tailwindcss/lib/cli.js"), "-c", path.join(root, "scripts", ".tw.config.cjs"), "-i", path.join(root, "scripts", ".tw.in.css"), "-o", path.join(www, "tailwind.css"), "--minify"], { stdio: "inherit" });
fs.rmSync(path.join(root, "scripts", ".tw.config.cjs")); fs.rmSync(path.join(root, "scripts", ".tw.in.css"));
html = html.replace(/<script src="https:\/\/cdn\.tailwindcss\.com[^"]*"><\/script>/, '<link rel="stylesheet" href="tailwind.css" />');

// 4. Fonts: @fontsource css + woff2 files, latin subset only (+ weights the page uses)
const fontPkgs = [
  ["archivo-black", ["400"]],
  ["inter", ["400", "500", "600", "700", "800"]],
  ["space-grotesk", ["600", "700"]],
  ["space-mono", ["400", "700"]],
  ["syne", ["700", "800"]],
];
let fontCss = "";
for (const [pkg, weights] of fontPkgs) {
  const dir = path.join(root, "node_modules", "@fontsource", pkg);
  for (const w of weights) {
    const f = `${pkg}-latin-${w}-normal.woff2`;
    const from = path.join(dir, "files", f);
    if (!fs.existsSync(from)) { console.warn("missing font file", f); continue; }
    fs.copyFileSync(from, path.join(www, "fonts", f));
    const family = pkg.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join(" ");
    fontCss += `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${w};src:url(fonts/${f}) format('woff2');}\n`;
  }
}
fs.writeFileSync(path.join(www, "fonts.css"), fontCss);
html = html.replace(/<link rel="preconnect"[^>]*>\s*/g, "");
html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="fonts.css" />');

// 5. The runtime manifest/PWA script is not needed inside the native app (kept harmless), but make sure no CDN refs remain
const leftovers = html.match(/https?:\/\/(?:unpkg|cdn\.tailwindcss|fonts\.(?:googleapis|gstatic))[^"')\s]*/g);
if (leftovers) throw new Error("CDN references remain: " + leftovers.join(", "));


// 6. Web extras: installable PWA (manifest, icons, offline service worker) + Privacy / Terms pages
const iconSrc = path.join(root, "assets", "icon-512.png");
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(www, "icon-192.png"));
  fs.copyFileSync(iconSrc, path.join(www, "icon-512.png"));
}
fs.writeFileSync(path.join(www, "manifest.webmanifest"), JSON.stringify({
  name: "Study HQ", short_name: "Study HQ", description: "HSC and IBA-DU study OS",
  start_url: "./", scope: "./", display: "standalone", orientation: "any",
  background_color: "#FFFDF5", theme_color: "#FFD23F",
  icons: [
    { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  ],
}, null, 2));
const buildId = Date.now().toString(36);
fs.writeFileSync(path.join(www, "sw.js"), `// STUDY HQ service worker: network first, falls back to the last copy when offline.
const CACHE = "studyhq-${buildId}";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch Supabase / Google requests
  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});
`);
const legal = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · STUDY HQ</title><link rel="icon" href="icon-192.png"><style>
body{margin:0;background:#FFD23F;font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#000}
main{max-width:760px;margin:32px auto;padding:0 16px}
.card{background:#fff;border:3px solid #000;box-shadow:8px 8px 0 #000;padding:24px 22px}
h1{font-size:34px;line-height:1.1;margin:0 0 4px;text-transform:uppercase}
h2{font-size:18px;margin:26px 0 6px;text-transform:uppercase}
.tag{display:inline-block;background:#000;color:#FFD23F;font:700 11px monospace;padding:2px 8px;text-transform:uppercase}
a{color:#000;font-weight:700}li{margin:4px 0}
</style></head><body><main><p><a href="./">← Back to STUDY HQ</a></p><div class="card"><span class="tag">STUDY HQ</span><h1>${title}</h1><p><small>Last updated: December 2026</small></p>${body}</div></main></body></html>`;
fs.writeFileSync(path.join(www, "privacy.html"), legal("Privacy Policy", `
<p>STUDY HQ is a study planner for HSC and IBA-DU students. This page explains what we store and why.</p>
<h2>What we collect</h2>
<ul><li>When you create an account: your email address, full name, birthday, gender, college, HSC batch and study group.</li>
<li>If you sign in with Google: your Google name and email address. We never see your Google password.</li>
<li>Your study data: chapters, tasks, notes, flashcards, mock scores, habits, planner entries, exams and mistake log.</li></ul>
<h2>How we use it</h2>
<p>Only to run the app: to sign you in, to show your details back to you, and to sync your study data between your devices. We do not sell your data, show ads, or share it with advertisers.</p>
<h2>Where it is stored</h2>
<p>Account and study data is stored with Supabase (database and sign-in). Each account can only read its own data. Without an account, your data stays in your browser on your own device.</p>
<h2>Your choices</h2>
<ul><li>You can edit your profile any time from the account panel.</li>
<li>You can use the app without an account (this device only).</li>
<li>To delete your account and data, email <a href="mailto:abulfazalhumaidi1@gmail.com">abulfazalhumaidi1@gmail.com</a>.</li></ul>
<h2>Contact</h2>
<p>Questions about privacy: <a href="mailto:abulfazalhumaidi1@gmail.com">abulfazalhumaidi1@gmail.com</a>.</p>`));
fs.writeFileSync(path.join(www, "terms.html"), legal("Terms of Service", `
<p>By using STUDY HQ you agree to these simple terms.</p>
<h2>Using the app</h2>
<p>The app is free to use as a personal study tool. Please keep your account details accurate and your password private.</p>
<h2>Your content</h2>
<p>The notes, tasks and other study data you add belong to you. We store them only to provide the app to you.</p>
<h2>Study material</h2>
<p>Chapter lists and study guides are provided to help you plan. They are not an official syllabus or a guarantee of exam results. Always check official board and university sources for the latest requirements.</p>
<h2>Availability</h2>
<p>The app is provided as is. Features may change, and we cannot promise it will always be available or free of errors. Keep your own backup of anything important.</p>
<h2>Contact</h2>
<p><a href="mailto:abulfazalhumaidi1@gmail.com">abulfazalhumaidi1@gmail.com</a></p>`));

fs.writeFileSync(path.join(www, "index.html"), html);
const size = (p) => (fs.statSync(p).size / 1024).toFixed(0) + " KB";
console.log("built www/: index.html", size(path.join(www, "index.html")), "| app.js", size(path.join(www, "app.js")), "| tailwind.css", size(path.join(www, "tailwind.css")), "| fonts", fs.readdirSync(path.join(www, "fonts")).length);
