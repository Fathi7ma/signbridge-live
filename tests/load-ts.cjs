const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

// Compile the real application modules in isolation. Only synthetic environment
// variables are visible, and the Gemini import never reaches the real SDK.
function loadApp({ env = {}, generateContent, now, immediateTimeout = false } = {}) {
  const cache = new Map();
  const calls = { clients: [], generations: [], logs: [], timeouts: [] };
  class GoogleGenAI {
    constructor(options) {
      calls.clients.push(options);
      this.models = {
        generateContent: async (request) => {
          calls.generations.push(request);
          if (!generateContent) throw new Error("Unexpected provider call in regression test");
          return generateContent(request);
        },
      };
    }
  }
  class TestDate extends Date {
    static now() { return now ? now() : Date.now(); }
  }
  const context = vm.createContext({
    process: { env: { ...env } },
    console: Object.fromEntries(["log", "error", "warn", "info", "debug"].map((method) => [method, (...args) => calls.logs.push({ method, args })])),
    Request, Response, Headers, AbortController, DOMException, URL,
    Date: TestDate,
    setTimeout: (callback, delay) => {
      calls.timeouts.push(delay);
      return setTimeout(callback, immediateTimeout ? 0 : delay);
    },
    clearTimeout,
  });
  function load(file) {
    const filename = path.resolve(root, file);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const localRequire = createRequire(filename);
    function resolve(specifier) {
      if (specifier === "@google/genai") return { GoogleGenAI, Type: { OBJECT: "OBJECT", STRING: "STRING", ARRAY: "ARRAY" } };
      if (specifier.startsWith("@/") || specifier.startsWith(".")) {
        const target = specifier.startsWith("@/")
          ? path.join(root, "src", specifier.slice(2))
          : path.resolve(path.dirname(filename), specifier);
        for (const candidate of [target, `${target}.ts`, `${target}.tsx`, path.join(target, "index.ts")]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return load(candidate);
        }
      }
      return localRequire(specifier);
    }
    const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    const wrapper = new vm.Script(`(function(require, module, exports, __filename, __dirname) {\n${source}\n})`, { filename }).runInContext(context);
    wrapper(resolve, module, module.exports, filename, path.dirname(filename));
    return module.exports;
  }
  return { load, calls };
}

function request(body, { headers = {}, contentType = "application/json", signal } = {}) {
  return new Request("http://localhost/api/parse", {
    method: "POST",
    headers: { ...(contentType === null ? {} : { "content-type": contentType }), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
}

function generatedCard(text, overrides = {}) {
  return { headline: "Message from staff", steps: [text], icon: "document", urgency: "normal", detectedLanguage: "English", ...overrides };
}

module.exports = { loadApp, request, generatedCard };
