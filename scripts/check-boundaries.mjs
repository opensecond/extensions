import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSIONS_ROOT = path.join(REPO_ROOT, "extensions");

const IMPORT_RE =
  /(?:^|[\r\n;])[ \t]*(?:import|export)\s+(?:type\s+)?(?:(?:\*\s*(?:as\s+\w+\s+)?|\{[^}]*\}|\w+(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+))?)\s+from\s+)?["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
const DOM_GLOBAL_RE =
  /(?<![.\w$])(?:window|document|HTMLElement|HTMLCanvasElement|CanvasRenderingContext2D|ImageData|OffscreenCanvas|DOMParser|localStorage|sessionStorage|navigator)\b/g;

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function extractImports(source) {
  const specs = [];
  for (const match of stripComments(source).matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2];
    if (spec) specs.push(spec);
  }
  return specs;
}

function walkJsFiles(dir, recursive) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) {
      if (recursive) out.push(...walkJsFiles(full, true));
    } else if (name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

function isAllowedCoreImport(spec) {
  if (spec.startsWith("./") || spec.startsWith("../")) return true;
  return (
    spec === "@opensecond/api-types" ||
    spec.startsWith("@opensecond/api-types/") ||
    spec === "@opensecond/client-kernel" ||
    spec.startsWith("@opensecond/client-kernel/")
  );
}

function isAllowedUiImport(spec) {
  if (spec.startsWith("./") || spec.startsWith("../")) return true;
  if (spec.endsWith(".css")) return false;
  return (
    spec === "react" ||
    spec === "react/jsx-runtime" ||
    spec === "react/jsx-dev-runtime" ||
    spec === "@opensecond/api-types" ||
    spec.startsWith("@opensecond/api-types/") ||
    spec === "@opensecond/client-kernel" ||
    spec.startsWith("@opensecond/client-kernel/") ||
    spec === "@opensecond/design-tokens" ||
    spec.startsWith("@opensecond/design-tokens/")
  );
}

const violations = [];
const extNames = readdirSync(EXTENSIONS_ROOT).filter((name) => statSync(path.join(EXTENSIONS_ROOT, name)).isDirectory());
let clientCount = 0;

for (const name of extNames) {
  const clientDir = path.join(EXTENSIONS_ROOT, name, "client");
  const serverDir = path.join(EXTENSIONS_ROOT, name, "server");
  const hasClient = existsSync(clientDir);
  const hasServer = existsSync(serverDir);
  if (!hasClient && !hasServer) {
    violations.push(`extensions/${name} must contain client/ and/or server/`);
    continue;
  }
  if (!hasClient) continue;
  clientCount += 1;

  const distDir = path.join(clientDir, "dist");
  if (!existsSync(distDir)) {
    violations.push(`extensions/${name}/client/dist is missing`);
    continue;
  }

  for (const file of walkJsFiles(distDir, false)) {
    const rel = path.relative(REPO_ROOT, file);
    const content = readFileSync(file, "utf8");
    for (const spec of extractImports(content)) {
      if (!isAllowedCoreImport(spec)) {
        violations.push(`[core] ${rel} -> forbidden import "${spec}"`);
      }
    }
    for (const match of stripComments(content).matchAll(DOM_GLOBAL_RE)) {
      violations.push(`[core] ${rel} -> forbidden DOM global "${match[0]}"`);
    }
  }

  for (const file of walkJsFiles(path.join(distDir, "desktop"), true)) {
    const rel = path.relative(REPO_ROOT, file);
    const content = readFileSync(file, "utf8");
    for (const spec of extractImports(content)) {
      if (!isAllowedUiImport(spec)) {
        violations.push(`[desktop] ${rel} -> forbidden import "${spec}"`);
      }
    }
  }

  for (const file of walkJsFiles(path.join(distDir, "mobile"), true)) {
    const rel = path.relative(REPO_ROOT, file);
    const content = readFileSync(file, "utf8");
    for (const spec of extractImports(content)) {
      if (!isAllowedUiImport(spec)) {
        violations.push(`[mobile] ${rel} -> forbidden import "${spec}"`);
      }
    }
    for (const match of stripComments(content).matchAll(DOM_GLOBAL_RE)) {
      violations.push(`[mobile] ${rel} -> forbidden DOM global "${match[0]}"`);
    }
  }
}

if (violations.length > 0) {
  console.error("[check-boundaries] FAILED:\n" + violations.join("\n"));
  process.exit(1);
}

console.log(`[check-boundaries] OK: ${clientCount} client extensions (${extNames.length} total) passed core/desktop/mobile boundary checks`);
