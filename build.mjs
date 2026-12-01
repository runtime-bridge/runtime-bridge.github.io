// Builds the site into dist/. No dependencies: the docs are written in a
// small Markdown dialect rendered here, code is highlighted at build time,
// and a search index is written for the docs search box.
//
//   node build.mjs            build into dist/
//   node build.mjs --serve    build, then serve dist/ on http://localhost:4173

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "src");
const out = path.join(root, "dist");
const site = {
  name: "rbridge",
  author: "Levi Chinecherem Chidi",
  handle: "0xSemantic",
  url: "https://runtime-bridge.github.io",
  repo: "https://github.com/runtime-bridge/rbridge",
  org: "https://github.com/runtime-bridge",
};

// ---------- videos ----------
//
// Every video lives on YouTube in one of two playlists. A video without an id
// is not public yet and is left out everywhere until its id is filled in.

const playlists = {
  guides: {
    title: "rbridge video guides",
    url: "https://www.youtube.com/playlist?list=PLPYGnfWUr4-k",
    blurb: "Seven short guides, from installing rbridge to building small apps on it with Python and Node.js.",
  },
  projects: {
    title: "rbridge projects",
    url: "https://www.youtube.com/playlist?list=PLRiBlgso7BpY",
    blurb: "Longer builds where agents do real work: reconciling bank statements, writing a sales report as a team, reviewing a pull request and more.",
  },
};
const videos = [
  { id: "2N06KCrks4M", list: "guides", time: "4:17", title: "rbridge from scratch", about: "Install rbridge, check your runtimes, run a first task, pick a model, bring files and hold a conversation." },
  { id: "2UigdSka8_A", list: "guides", time: "4:04", title: "Skills, policy and the daemon", about: "Add skills, decide what tasks may do with profiles and approvals, read the audit log and share one rbridge between programs." },
  { id: "wOFW9GBEXkQ", list: "guides", time: "3:44", title: "The Python SDK", about: "Runs, streaming, conversations, run_many, Pydantic answers, files, skills and AsyncRbridge." },
  { id: "0htmPerPQd8", list: "guides", time: "3:00", title: "The Node.js SDK", about: "A first run, streaming and conversations, triaging tickets side by side, skills and files." },
  { id: "Ij6H64-tpfc", list: "guides", time: "3:23", title: "The HTTP API and Go", about: "The local HTTP API with curl, then rbridge inside a Go program and connected to the daemon." },
  { id: "qGRmmeT5jpc", list: "guides", time: "3:24", title: "An expenses inbox with FastAPI", about: "Receipts and invoices checked against an expenses policy by a skill and a Pydantic schema." },
  { id: "4-DMPotD3yg", list: "guides", time: "3:50", title: "A meeting action board in Node.js", about: "Meeting notes become action cards, and a conversation per meeting answers follow-up questions." },
  { id: "ND2zjc5OgaY", list: "projects", time: "9:42", title: "Bank reconciliation in Python", about: "The rules live in a skill; the runtime writes and runs its own matcher, then reviews what is left." },
  { id: "w-8ir_H_jkM", list: "projects", time: "8:11", title: "A sales report by a team of agents", about: "A lead and one analyst per shop working in parallel, each writing its own analysis and chart tools." },
  { id: "MYVVyJzuO0s", list: "projects", time: "8:08", title: "Pull request review agents in Node.js", about: "Security, correctness and test reviewers that prove every finding, under a profile that judges every write." },
  { id: "", list: "projects", time: "8:33", title: "Supplier quotes in Go", about: "One agent per quote (PDF, Word and email) and a cost tool the runtime writes to apply the buying rules." },
  { id: "", list: "projects", time: "8:10", title: "A staff rota, solved and checked", about: "A solver tool plans the week and an independent checker agent with its own tool verifies every rule." },
];
const live = videos.filter((v) => v.id);

function videoCard(id, start = 0) {
  const v = live.find((x) => x.id === id);
  if (!v) return "";
  const pl = playlists[v.list];
  const inList = live.filter((x) => x.list === v.list);
  const n = inList.indexOf(v) + 1;
  const at = start ? `${Math.floor(start / 60)}:${String(start % 60).padStart(2, "0")}` : "";
  const watch = `https://www.youtube.com/watch?v=${v.id}${start ? `&t=${start}s` : ""}`;
  return `<figure class="video">
<a class="video-frame" href="${watch}" rel="noopener" data-video="${v.id}" data-start="${start}" aria-label="Play ${esc(v.title)}">
<img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><span class="video-play" aria-hidden="true"></span><span class="video-time">${at ? `from ${at}` : v.time}</span></a>
<figcaption><strong>${esc(v.title)}</strong><span>${esc(v.about)}</span><span class="video-meta">Video ${n} of the <a href="${pl.url}" rel="noopener">${esc(pl.title)}</a> playlist. <a href="${watch}" rel="noopener">Watch on YouTube</a></span></figcaption>
</figure>`;
}

function playlistGrid(key) {
  const pl = playlists[key];
  const items = live.filter((v) => v.list === key);
  return `<div class="playlist">
<div class="playlist-head"><div><strong>${esc(pl.title)}</strong><span>${esc(pl.blurb)}</span></div><a class="btn btn-blue" href="${pl.url}" rel="noopener">Open the playlist</a></div>
<div class="video-grid">${items.map((v) => videoCard(v.id)).join("\n")}</div>
</div>`;
}

// ---------- text helpers ----------

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) =>
  s.toLowerCase().replace(/<[^>]+>/g, "").replace(/`/g, "").replace(/[^a-z0-9 -]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-");

function inline(text) {
  // Links first, so their text may hold code; then code spans, so nothing
  // inside them is formatted.
  const links = [];
  text = text.replace(/\[((?:`[^`]*`|[^\]])+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const ext = /^https?:/.test(url);
    links.push(`<a href="${esc(url)}"${ext ? ' rel="noopener"' : ""}>${inline(label)}</a>`);
    return `\u0000${links.length - 1}\u0000`;
  });
  const html = text
    .split(/(`[^`]+`)/)
    .map((part) => {
      if (part.startsWith("`") && part.endsWith("`") && part.length > 1) return `<code>${esc(part.slice(1, -1))}</code>`;
      let s = esc(part);
      s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
      return s;
    })
    .join("");
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
}

// ---------- syntax highlighting ----------

const kw = (words) => new RegExp(`\\b(?:${words.split(" ").join("|")})\\b`, "y");
const common = {
  dq: [/"(?:\\.|[^"\\\n])*"/y, "s"],
  sq: [/'(?:\\.|[^'\\\n])*'/y, "s"],
  bt: [/`[^`]*`/y, "s"],
  num: [/\b\d+(?:\.\d+)?(?:ms|s|m|h)?\b/y, "n"],
};
const langs = {
  sh: [
    [/#.*/y, "c"], common.dq, common.sq,
    [/\$\{?[A-Za-z_][A-Za-z0-9_]*\}?/y, "v"],
    [/(?<=^|\n|\|\s?|&&\s?|\$\s)(?:rbridge|go|npm|node|pip|python3?|curl|git|export|cd|echo|brew|scoop|docker|make|cat|jq)\b/y, "f"],
    [/(?<=\s)--?[A-Za-z][\w-]*/y, "k"],
  ],
  go: [
    [/\/\/.*/y, "c"], common.dq, common.bt,
    [kw("package import func return if else for range var const type struct interface map chan go defer select case switch default break continue nil true false err"), "k"],
    [/\b[A-Z][A-Za-z0-9]*(?=\()/y, "f"], [/\b[a-z][A-Za-z0-9]*(?=\()/y, "f"], common.num,
  ],
  js: [
    [/\/\/.*/y, "c"], common.dq, common.sq, common.bt,
    [kw("import from export const let var function return if else for of in await async new try catch finally throw class extends null undefined true false typeof"), "k"],
    [/\b[A-Za-z_$][\w$]*(?=\()/y, "f"], common.num,
  ],
  py: [
    [/#.*/y, "c"], [/"""[\s\S]*?"""/y, "s"], common.dq, common.sq,
    [kw("import from as def return if elif else for in while with try except finally raise class lambda None True False and or not is pass print"), "k"],
    [/\b[A-Za-z_]\w*(?=\()/y, "f"], common.num,
  ],
  json: [[/"(?:\\.|[^"\\])*"(?=\s*:)/y, "k"], common.dq, [kw("true false null"), "k"], common.num],
  yaml: [[/#.*/y, "c"], [/^[ \t-]*[A-Za-z_][\w.-]*(?=:)/my, "k"], common.dq, common.sq, [kw("true false null"), "k"], common.num],
  http: [[/^(?:GET|POST|PUT|DELETE)\b/my, "k"], [/^[A-Za-z-]+(?=:)/my, "f"], common.dq],
  text: [],
};
langs.ts = langs.js;
langs.python = langs.py;
langs.bash = langs.sh;

function highlight(code, lang) {
  const rules = langs[lang] ?? [];
  let html = "";
  let i = 0;
  let plain = "";
  outer: while (i < code.length) {
    for (const [re, cls] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m[0].length > 0) {
        html += esc(plain);
        plain = "";
        html += `<span class="t-${cls}">${esc(m[0])}</span>`;
        i += m[0].length;
        continue outer;
      }
    }
    plain += code[i++];
  }
  return html + esc(plain);
}

function codeBlock(lang, title, code) {
  const label = title || { sh: "Terminal", go: "Go", js: "JavaScript", ts: "TypeScript", py: "Python", json: "JSON", yaml: "YAML", http: "HTTP" }[lang] || "";
  return `<figure class="code"><figcaption><span>${esc(label)}</span><button class="copy" type="button" aria-label="Copy code">Copy</button></figcaption><pre><code class="lang-${lang}">${highlight(code, lang)}</code></pre></figure>`;
}

// ---------- Markdown dialect ----------

function parseFence(line) {
  const m = /^```(\w*)(?:\s+title="([^"]*)")?\s*$/.exec(line);
  return m ? { lang: m[1] || "text", title: m[2] || "" } : null;
}

function markdown(text, toc) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let i = 0;
  const para = [];
  const flush = () => {
    if (para.length) html += `<p>${inline(para.join(" "))}</p>\n`;
    para.length = 0;
  };
  const readFence = (start) => {
    const f = parseFence(lines[start]);
    const body = [];
    let j = start + 1;
    while (j < lines.length && lines[j] !== "```") body.push(lines[j++]);
    return { ...f, code: body.join("\n"), end: j + 1 };
  };
  let tabGroup = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      flush();
      const f = readFence(i);
      html += codeBlock(f.lang, f.title, f.code);
      i = f.end;
      continue;
    }
    if (line === ":::tabs") {
      flush();
      const tabs = [];
      i++;
      while (i < lines.length && lines[i] !== ":::") {
        if (lines[i].startsWith("```")) {
          const f = readFence(i);
          tabs.push(f);
          i = f.end;
        } else i++;
      }
      i++;
      tabGroup++;
      const names = tabs.map((t) => t.title || t.lang);
      html += `<div class="tabs" data-tabs>`;
      html += `<div class="tab-list" role="tablist">${names
        .map((n, k) => `<button role="tab" type="button" data-tab="${esc(n)}" aria-selected="${k === 0}">${esc(n)}</button>`)
        .join("")}</div>`;
      html += tabs
        .map((t, k) => `<div class="tab-panel" role="tabpanel" data-panel="${esc(names[k])}"${k ? " hidden" : ""}>${codeBlock(t.lang, t.title, t.code)}</div>`)
        .join("");
      html += `</div>\n`;
      continue;
    }
    // :::video <id> [start seconds]   one video
    // :::playlist <guides|projects>   a playlist with all its videos
    const vid = /^:::video\s+(\S+)(?:\s+(\d+))?\s*$/.exec(line);
    if (vid) {
      flush();
      if (!live.some((v) => v.id === vid[1])) throw new Error(`unknown video ${vid[1]}`);
      html += videoCard(vid[1], Number(vid[2] ?? 0)) + "\n";
      i++;
      continue;
    }
    const plist = /^:::playlist\s+(\w+)\s*$/.exec(line);
    if (plist) {
      flush();
      if (!playlists[plist[1]]) throw new Error(`unknown playlist ${plist[1]}`);
      html += playlistGrid(plist[1]) + "\n";
      i++;
      continue;
    }
    const callout = /^:::(note|tip|warn)(?:\s+(.*))?$/.exec(line);
    if (callout) {
      flush();
      const body = [];
      i++;
      while (i < lines.length && lines[i] !== ":::") body.push(lines[i++]);
      i++;
      const label = callout[2] || { note: "Note", tip: "Tip", warn: "Careful" }[callout[1]];
      html += `<aside class="callout callout-${callout[1]}"><div class="callout-label">${esc(label)}</div>${markdown(body.join("\n"), null)}</aside>\n`;
      continue;
    }
    const h = /^(#{2,4})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = h[1].length;
      const id = slug(h[2]);
      if (toc && level <= 3) toc.push({ level, id, text: h[2].replace(/`/g, "") });
      html += `<h${level} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inline(h[2])}</h${level}>\n`;
      i++;
      continue;
    }
    if (line.startsWith("|")) {
      flush();
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, "|")));
      const head = cells(rows[0]);
      html += `<div class="table"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>`;
      for (const r of rows.slice(2)) html += `<tr>${cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`;
      html += `</tbody></table></div>\n`;
      continue;
    }
    const li = /^(\s*)(?:- |(\d+)\. )(.*)$/.exec(line);
    if (li) {
      flush();
      const ordered = li[2] !== undefined;
      const items = [];
      while (i < lines.length) {
        const m = /^(?:- |\d+\. )(.*)$/.exec(lines[i]);
        if (m) items.push(m[1]);
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += " " + lines[i].trim();
        else break;
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      html += `<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join("")}</${tag}>\n`;
      continue;
    }
    if (line.trim() === "") {
      flush();
      i++;
      continue;
    }
    if (line.startsWith("<")) {
      flush();
      html += line + "\n";
      i++;
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flush();
  return html;
}

function frontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const meta = {};
  if (!m) return { meta, body: text };
  for (const l of m[1].split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(l);
    if (kv) meta[kv[1]] = kv[2];
  }
  return { meta, body: text.slice(m[0].length) };
}

// ---------- layout ----------

const socials = [
  { name: "GitHub", url: "https://github.com/0xSemantic", cls: "s-github" },
  { name: "X", url: "https://x.com/0xsemantic", cls: "s-x" },
  { name: "LinkedIn", url: "https://www.linkedin.com/in/0xsemantic", cls: "s-linkedin" },
  { name: "YouTube", url: "https://www.youtube.com/@0xsemantic", cls: "s-youtube" },
];
const icons = {
  "s-github": '<path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/>',
  "s-x": '<path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z"/>',
  "s-linkedin": '<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V21h-4z"/>',
  "s-youtube": '<path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15.1V8.9l5.8 3.1z"/>',
};
const socialLinks = (size = "") =>
  socials
    .map((s) => `<a class="social ${s.cls} ${size}" href="${s.url}" rel="noopener me" aria-label="${s.name}: @0xsemantic"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[s.cls]}</svg><span>${s.name}</span></a>`)
    .join("");

const sections = ["Start here", "Use it", "Concepts", "Reference"];

function head({ title, description, pathname }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${site.url}/assets/img/logo-light.png">
<meta name="author" content="${site.author} (${site.handle})">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:creator" content="@0xsemantic">
<link rel="canonical" href="${site.url}${pathname}">
<link rel="icon" href="/assets/img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bangers&family=Space+Grotesk:wght@400;500;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/site.css">
<script>document.documentElement.dataset.theme=localStorage.getItem("rb-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day")</script>
</head>`;
}

function topbar(active) {
  const link = (href, label, key) => `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<header class="topbar">
  <a class="brand" href="/"><img src="/assets/img/mark.png" alt="" width="54" height="20"><span>rbridge</span></a>
  <nav class="topnav" aria-label="Main">
    ${link("/docs/", "Docs", "docs")}
    ${link("/docs/cli/", "CLI", "cli")}
    ${link("/docs/sdks/", "SDKs", "sdks")}
    ${link("/docs/examples/", "Examples", "examples")}
    ${link("/docs/videos/", "Videos", "videos")}
    <a href="${site.repo}" rel="noopener">GitHub</a>
  </nav>
  <div class="topbar-tools">
    <button class="search-open" type="button" aria-label="Search the docs"><span>Search</span><kbd>/</kbd></button>
    <button class="theme" type="button" aria-label="Switch between day and night"><span class="sun">Day</span><span class="moon">Night</span></button>
  </div>
</header>
<div class="search" hidden role="dialog" aria-label="Search the docs">
  <div class="search-box"><input type="search" placeholder="Search the docs" aria-label="Search"><ol class="search-results"></ol></div>
</div>`;
}

const footer = () => `<footer class="footer">
  <div class="footer-credit">
    <img src="https://github.com/0xSemantic.png?size=96" alt="" width="44" height="44" loading="lazy">
    <div>Created by <a href="https://github.com/0xSemantic" rel="noopener me">${site.author}</a>, <strong>@0xsemantic</strong> everywhere.</div>
    <div class="footer-socials">${socialLinks("small")}</div>
  </div>
  <div class="footer-inner">
    <div><strong>rbridge</strong> is free and open source under the Apache 2.0 licence.<br>It never touches your credentials.</div>
    <nav aria-label="Footer">
      <a href="/docs/">Docs</a><a href="${site.repo}" rel="noopener">GitHub</a>
      <a href="https://github.com/runtime-bridge/rbridge-sdk-ts" rel="noopener">Node.js SDK</a>
      <a href="https://github.com/runtime-bridge/rbridge-sdk-python" rel="noopener">Python SDK</a>
      <a href="${site.repo}/security/advisories/new" rel="noopener">Report a security issue</a>
    </nav>
  </div>
</footer>
<script src="/assets/js/site.js" defer></script>
</body>
</html>`;

function docPage(page, pages) {
  const nav = sections
    .map((sec) => {
      const items = pages.filter((p) => p.meta.section === sec);
      if (!items.length) return "";
      return `<div class="side-group"><div class="side-title">${esc(sec)}</div><ul>${items
        .map((p) => `<li><a href="${p.url}"${p === page ? ' aria-current="page"' : ""}>${esc(p.meta.title)}</a></li>`)
        .join("")}</ul></div>`;
    })
    .join("");
  const idx = pages.indexOf(page);
  const prev = pages[idx - 1];
  const next = pages[idx + 1];
  const toc = page.toc.filter((t) => t.level === 2);
  const active = { cli: "cli", sdks: "sdks", examples: "examples", videos: "videos" }[page.slug] ?? "docs";
  return `${head({ title: `${page.meta.title} - rbridge docs`, description: page.meta.description || "rbridge documentation", pathname: page.url })}
<body class="docs-body">
${topbar(active)}
<div class="docs">
  <aside class="sidebar" aria-label="Documentation">
    <button class="sidebar-toggle" type="button" aria-expanded="false">Contents</button>
    <nav>${nav}</nav>
  </aside>
  <main class="doc" id="main">
    <div class="doc-kicker">${esc(page.meta.section)}</div>
    <h1>${inline(page.meta.title)}</h1>
    ${page.meta.description ? `<p class="lede">${inline(page.meta.description)}</p>` : ""}
    ${page.html}
    <nav class="pager" aria-label="Pages">
      ${prev ? `<a class="prev" href="${prev.url}"><small>Previous</small>${esc(prev.meta.title)}</a>` : "<span></span>"}
      ${next ? `<a class="next" href="${next.url}"><small>Next</small>${esc(next.meta.title)}</a>` : "<span></span>"}
    </nav>
    <p class="edit"><a href="https://github.com/runtime-bridge/runtime-bridge.github.io/edit/main/src/docs/${page.file}" rel="noopener">Improve this page on GitHub</a></p>
  </main>
  <aside class="toc" aria-label="On this page">
    ${toc.length ? `<div class="toc-title">On this page</div><ul>${toc.map((t) => `<li><a href="#${t.id}">${inline(t.text)}</a></li>`).join("")}</ul>` : ""}
  </aside>
</div>
${footer()}`;
}

// ---------- build ----------

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function write(rel, content) {
  const p = path.join(out, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

export function build() {
  fs.rmSync(out, { recursive: true, force: true });
  copyDir(path.join(src, "assets"), path.join(out, "assets"));

  const pages = fs
    .readdirSync(path.join(src, "docs"))
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const { meta, body } = frontMatter(fs.readFileSync(path.join(src, "docs", file), "utf8"));
      const s = file.replace(/^\d+-/, "").replace(/\.md$/, "");
      const toc = [];
      const html = markdown(body, toc);
      const url = s === "introduction" ? "/docs/" : `/docs/${s}/`;
      return { file, slug: s, meta, html, toc, url, text: body };
    })
    .sort((a, b) => sections.indexOf(a.meta.section) - sections.indexOf(b.meta.section) || Number(a.meta.order) - Number(b.meta.order));

  for (const p of pages) {
    if (!sections.includes(p.meta.section)) throw new Error(`${p.file}: unknown section ${p.meta.section}`);
    write(path.join(p.url, "index.html"), docPage(p, pages));
  }

  const landing = fs.readFileSync(path.join(src, "index.html"), "utf8");
  write(
    "index.html",
    landing
      .replace("{{head}}", head({ title: "rbridge: one bridge to every agent runtime on your machine", description: "Use the agent runtimes you already have (Claude Code, OpenCode, Codex, Gemini CLI, any ACP agent) from any software, with skills, policy and audit. Free, open source, local first.", pathname: "/" }))
      .replace("{{topbar}}", topbar("home"))
      .replace("{{footer}}", footer())
      .replace("{{socials}}", socialLinks())
      .replace(/\{\{video:([\w-]+)\}\}/g, (_, id) => videoCard(id))
      .replace(/\{\{playlist-url:(\w+)\}\}/g, (_, key) => playlists[key].url)
      .replace(/\{\{count:(\w+)\}\}/g, (_, key) => String(live.filter((v) => v.list === key).length))
      .replace(/\{\{code:(\w+)\}\}([\s\S]*?)\{\{\/code\}\}/g, (_, lang, code) => highlight(code.replace(/^\n/, ""), lang)),
  );
  write("404.html", `${head({ title: "Lost in another universe - rbridge", description: "Page not found", pathname: "/404.html" })}
<body>${topbar("")}<main class="lost"><div class="burst">404</div><h1>This panel was never drawn.</h1><p><a class="btn" href="/">Back to the front page</a> <a class="btn btn-ghost" href="/docs/">Read the docs</a></p></main>${footer()}`);

  // Search index: page titles, headings and a stripped excerpt.
  const index = pages.map((p) => ({
    t: p.meta.title,
    u: p.url,
    s: p.meta.section,
    h: p.toc.map((t) => [t.text, t.id]),
    x: p.text.replace(/^:::(?:video|playlist) .*$/gm, " ").replace(/```[\s\S]*?```/g, " ").replace(/[#*`|>:[\]()-]/g, " ").replace(/\s+/g, " ").slice(0, 4000),
  }));
  write("search.json", JSON.stringify(index));
  write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", ...pages.map((p) => p.url)].map((u) => `  <url><loc>${site.url}${u}</loc></url>`).join("\n")}\n</urlset>\n`);
  write(".nojekyll", "");
  return pages.length;
}

const n = build();
console.log(`built ${n} docs pages into dist/`);

if (process.argv.includes("--serve")) {
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".xml": "application/xml" };
  http
    .createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const file = path.join(out, path.normalize(p));
      if (!file.startsWith(out) || !fs.existsSync(file)) {
        res.writeHead(404, { "content-type": "text/html" });
        return res.end(fs.readFileSync(path.join(out, "404.html")));
      }
      res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
      res.end(fs.readFileSync(file));
    })
    .listen(4173, () => console.log("serving http://localhost:4173"));
}
