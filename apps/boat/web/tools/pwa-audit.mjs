import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = new URL("../", import.meta.url);
const origin = "https://pwa-audit.invalid";
let passed = 0;
let failed = 0;

function check(label, verify) {
  try {
    const detail = verify();
    console.log(`OK   ${label}${detail ? ` (${detail})` : ""}`);
    passed++;
  } catch (error) {
    console.log(`FAIL ${label} (${error.message})`);
    failed++;
  }
}

function read(name) {
  return readFileSync(new URL(name, web), "utf8");
}

function assetPath(url, allowRoot = false) {
  if (url.origin !== origin) throw new Error("expected a local asset");
  const path = fileURLToPath(new URL(`.${url.pathname}`, web));
  const file = statSync(path, { throwIfNoEntry: false });
  if (allowRoot && url.pathname === "/" && file?.isDirectory()) return path;
  if (!file?.isFile()) throw new Error("file not found");
  return path;
}

function attributes(source) {
  const values = new Map();
  for (const [, name, doubleQuoted, singleQuoted, unquoted] of source.matchAll(
    /([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g,
  )) {
    const key = name.toLowerCase();
    if (!values.has(key)) values.set(key, doubleQuoted ?? singleQuoted ?? unquoted ?? "");
  }
  return values;
}

function checkIcon(icon) {
  if (typeof icon?.src !== "string" || !icon.src.trim()) throw new Error("missing src");
  if (typeof icon.sizes !== "string" || !icon.sizes.trim()) throw new Error("missing sizes");
  const sizes = icon.sizes.trim().toLowerCase().split(/\s+/);
  const path = assetPath(new URL(icon.src, origin));
  const data = readFileSync(path);

  if (data.length >= 33 && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      && data.readUInt32BE(8) === 13 && data.toString("ascii", 12, 16) === "IHDR") {
    const size = `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`;
    if (sizes.some((declared) => declared !== size)) {
      throw new Error(`declared ${icon.sizes}, found ${size}`);
    }
    return size;
  }

  const svg = data.toString("utf8").match(/<svg\b([^>]*)>/i);
  if (svg) {
    const attrs = attributes(svg[1]);
    const width = attrs.get("width")?.match(/^([1-9]\d*)(?:px)?$/i)?.[1];
    const height = attrs.get("height")?.match(/^([1-9]\d*)(?:px)?$/i)?.[1];
    const size = width && height ? `${width}x${height}` : undefined;
    if (sizes.some((declared) => declared !== "any" && declared !== size)) {
      throw new Error(`declared ${icon.sizes}, found ${size ?? "no intrinsic pixel size"}`);
    }
    return icon.sizes;
  }

  throw new Error("unsupported or invalid icon image");
}

function auditManifest() {
  let manifest;
  try {
    manifest = JSON.parse(read("manifest.json"));
  } catch (error) {
    check("manifest.json", () => { throw error; });
    return;
  }

  for (const field of ["name", "short_name", "start_url", "display"]) {
    check(`manifest.${field}`, () => {
      if (typeof manifest?.[field] !== "string" || !manifest[field].trim()) {
        throw new Error("expected a non-empty string");
      }
    });
  }
  check("manifest.icons", () => {
    if (!Array.isArray(manifest?.icons) || !manifest.icons.length) {
      throw new Error("expected a non-empty array");
    }
  });
  if (Array.isArray(manifest?.icons)) {
    for (const [index, icon] of manifest.icons.entries()) {
      check(`manifest.icons[${index}] ${icon?.src ?? ""}`.trimEnd(), () => checkIcon(icon));
    }
  }
}

function auditPrecache() {
  let entries;
  try {
    const list = read("sw.js").match(/^\s*const\s+PRECACHE\s*=\s*\[([\s\S]*?)\]\s*;/m)?.[1];
    const quotedPath = /"[^"\\\r\n]*"|'[^'\\\r\n]*'/g;
    const item = `(?:${quotedPath.source})`;
    const arrayContents = new RegExp(`^\\s*${item}(?:\\s*,\\s*${item})*\\s*,?\\s*$`);
    if (!list || !arrayContents.test(list)) {
      throw new Error("expected a non-empty array of quoted paths");
    }
    entries = list.match(quotedPath).map((literal) => literal.slice(1, -1));
  } catch (error) {
    check("sw.js PRECACHE", () => { throw error; });
    return;
  }

  for (const entry of entries) {
    check(`sw.js PRECACHE ${entry}`, () => {
      if (!entry.trim()) throw new Error("empty path");
      assetPath(new URL(entry, origin), true);
    });
  }
}

function auditIndex() {
  let html;
  try {
    html = read("index.html");
  } catch (error) {
    check("index.html", () => { throw error; });
    return;
  }

  const tagAttributes = /(?=[\s/>])((?:"[^"]*"|'[^']*'|[^"'<>])*)>/;
  const tags = new RegExp(
    `<!--[\\s\\S]*?-->|<(script|style)${tagAttributes.source}[\\s\\S]*?(?:<\\/\\1\\s*>|$)|<(link)${tagAttributes.source}`,
    "gi",
  );
  for (const match of html.matchAll(tags)) {
    const tag = (match[1] ?? match[3])?.toLowerCase();
    if (!tag || tag === "style") continue;
    const attrs = attributes(match[2] ?? match[4]);
    const reference = attrs.get(tag === "script" ? "src" : "href");
    if (!reference) continue;
    checkIndexReference(tag, attrs, reference);
  }
}

function checkIndexReference(tag, attrs, reference) {
  const url = URL.canParse(reference, origin) ? new URL(reference, origin) : null;
  const rel = (attrs.get("rel") ?? "").toLowerCase().split(/\s+/);
  const isScriptOrStyle = tag === "script" || rel.includes("stylesheet")
    || rel.includes("modulepreload") || /\.(?:m?js|css)$/i.test(url?.pathname ?? "");
  if (!isScriptOrStyle || (url && url.origin !== origin)) return;
  check(`index.html ${reference}`, () => {
    if (!url) throw new Error("invalid URL");
    assetPath(url);
  });
}

auditManifest();
auditPrecache();
auditIndex();
console.log(`\n${passed} OK, ${failed} FAIL`);
if (failed) process.exitCode = 1;
