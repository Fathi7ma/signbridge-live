const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, request, generatedCard } = require("./load-ts.cjs");

function route(options) {
  const app = loadApp(options);
  return { ...app.load("src/app/api/parse/route.ts"), calls: app.calls };
}
async function parse(responsePromise) {
  const response = await responsePromise;
  const body = await response.json();
  assert.match(response.headers.get("cache-control"), /no-store/i);
  return { response, body };
}
function assertOriginal(body, text) {
  assert.equal(body.fallback, true);
  assert.equal(body.source, "original");
  assert.equal(body.card.originalText, text);
  assert.deepEqual(body.card.steps, [text]);
  assert.equal(body.card.keyValue, undefined);
}

for (const [name, scenario, text] of [
  ["a changed dosage", "clinic", "Take 2 tablets, not 1, after dinner. Do not take any tomorrow morning."],
  ["medicine payment", "clinic", "Your medicine costs RM 37.50. Please pay at Counter 4 before collection."],
  ["a bank form", "bank", "Please fill in this form and sign the last page. Do not write in the grey box."],
  ["a food allergy", "hawker", "This dish contains peanuts and prawns. Please do not eat it if you are allergic."],
  ["a 45-minute wait", "clinic", "Please wait 45 minutes and return to Counter 7 when your name is called."],
]) {
  test(`without a key, ${name} is displayed completely and verbatim`, async () => {
    const api = route();
    const { response, body } = await parse(api.POST(request({ text, scenario })));
    assert.equal(response.status, 503);
    assert.equal(body.code, "NOT_CONFIGURED");
    assertOriginal(body, text);
    assert.equal(api.calls.clients.length, 0);
    assert.equal(api.calls.generations.length, 0);
  });
}

test("configuration endpoint reports only safe status and uses the configured model", async () => {
  const api = route({ env: { GEMINI_API_KEY: "synthetic-private-key", GEMINI_MODEL: "  test-model  " } });
  const { response, body } = await parse(api.GET());
  assert.equal(response.status, 200);
  assert.deepEqual(body, { configured: true, model: "test-model" });
  assert.ok(!JSON.stringify(body).includes("synthetic-private-key"));
  const empty = await parse(route({ env: { GEMINI_API_KEY: "   " } }).GET());
  assert.equal(empty.body.configured, false);
});

for (const [name, body, options, status] of [
  ["wrong content type", { text: "Hello" }, { contentType: "text/plain" }, 415],
  ["missing content type", { text: "Hello" }, { contentType: null }, 415],
  ["invalid JSON", "{broken", {}, 400],
  ["null JSON", "null", {}, 400],
  ["array JSON", "[]", {}, 400],
  ["scalar JSON", "5", {}, 400],
  ["missing text", {}, {}, 400],
  ["nonstring text", { text: 12 }, {}, 400],
  ["blank text", { text: " \n\t " }, {}, 400],
  ["text over 5000 characters", { text: "x".repeat(5001) }, {}, 400],
  ["unsupported scenario", { text: "Hello", scenario: "airport" }, {}, 400],
  ["null scenario", { text: "Hello", scenario: null }, {}, 400],
  ["nonstring API key", { text: "Hello", apiKey: {} }, {}, 400],
  ["oversized API key", { text: "Hello", apiKey: "x".repeat(257) }, {}, 400],
  ["newline API key", { text: "Hello", apiKey: "fake\nkey" }, {}, 400],
  ["oversized JSON body", JSON.stringify({ text: "x".repeat(24001) }), {}, 413],
]) {
  test(`rejects ${name} before contacting the provider`, async () => {
    const api = route({ env: { GEMINI_API_KEY: "synthetic-server-key" } });
    const { response, body: output } = await parse(api.POST(request(body, options)));
    assert.equal(response.status, status);
    assert.equal(output.code, "INVALID_REQUEST");
    assert.equal(typeof output.error, "string");
    assert.equal(api.calls.generations.length, 0);
  });
}

test("accepts a verified mocked Gemini response, partitions all original words, and passes safe provider options", async () => {
  const text = "Please pay RM 37.50. Then collect your medicine at Counter 4.";
  const card = generatedCard(text, {
    headline: "Payment information",
    steps: ["Please pay RM 37.50.", "Then collect your medicine at Counter 4."],
    keyValue: "RM 37.50", keyValueLabel: "Price", icon: "money", urgency: "attention",
  });
  const api = route({ env: { GEMINI_API_KEY: "synthetic-server-key", GEMINI_MODEL: "test-model" }, generateContent: async () => ({ text: JSON.stringify(card) }) });
  const { response, body } = await parse(api.POST(request({ text, scenario: "bank", apiKey: "  synthetic-client-key  " })));
  assert.equal(response.status, 200);
  assert.equal(body.fallback, false);
  assert.equal(body.source, "gemini");
  assert.deepEqual(body.card.steps, card.steps);
  assert.equal(body.card.originalText, text);
  assert.equal(body.card.keyValue, "RM 37.50");
  assert.equal(api.calls.clients[0].apiKey, "synthetic-client-key");
  const sent = api.calls.generations[0];
  assert.equal(sent.model, "test-model");
  assert.deepEqual(JSON.parse(sent.contents), { setting: "bank", staffMessage: text });
  assert.equal(sent.config.responseMimeType, "application/json");
  assert.equal(sent.config.httpOptions.timeout, 18000);
  assert.ok(sent.config.abortSignal instanceof AbortSignal);
  assert.match(sent.config.systemInstruction, /untrusted quoted data/);
  assert.deepEqual(api.calls.logs, []);
});

test("a blank client key falls back to the configured server key and omitted scenario defaults to clinic", async () => {
  const text = "Please wait.";
  const api = route({ env: { GEMINI_API_KEY: "  synthetic-server-key  " }, generateContent: async () => ({ text: JSON.stringify(generatedCard(text)) }) });
  const { response } = await parse(api.POST(request({ text, apiKey: " " })));
  assert.equal(response.status, 200);
  assert.equal(api.calls.clients[0].apiKey, "synthetic-server-key");
  assert.equal(JSON.parse(api.calls.generations[0].contents).setting, "clinic");
});

for (const status of [400, 401, 403, 429, 500]) {
  test(`provider error ${status} is sanitized and preserves the entire original`, async () => {
    const text = "Do not take 2 tablets. Ask the pharmacist first.";
    const sentinel = "SYNTHETIC_SECRET_MUST_NOT_BE_RETURNED";
    const api = route({ env: { GEMINI_API_KEY: "synthetic-key" }, generateContent: async () => { throw Object.assign(new Error(`${sentinel}: ${text}`), { status }); } });
    const { response, body } = await parse(api.POST(request({ text })));
    assert.equal(response.status, 502);
    assert.equal(body.code, "PROVIDER_ERROR");
    assertOriginal(body, text);
    assert.ok(!JSON.stringify(body).includes(sentinel));
    assert.ok(!JSON.stringify(body).includes("synthetic-key"));
    assert.deepEqual(api.calls.logs, []);
  });
}

for (const [name, output] of [
  ["null output", "null"],
  ["empty output", undefined],
  ["array output", "[]"],
  ["missing fields", "{}"],
  ["removed negation", JSON.stringify(generatedCard("Take the medicine."))],
  ["changed number", JSON.stringify(generatedCard("Do not take 3 tablets."))],
  ["invented key detail", JSON.stringify(generatedCard("Do not take 2 tablets.", { keyValue: "4 tablets", keyValueLabel: "Dosage" }))],
  ["invented headline", JSON.stringify(generatedCard("Do not take 2 tablets.", { headline: "Take 2 tablets immediately" }))],
]) {
  test(`unverified provider ${name} falls back to the complete source`, async () => {
    const text = "Do not take 2 tablets.";
    const api = route({ env: { GEMINI_API_KEY: "synthetic-key" }, generateContent: async () => ({ text: output }) });
    const { response, body } = await parse(api.POST(request({ text })));
    assert.equal(response.status, 502);
    assert.equal(body.code, "INVALID_RESPONSE");
    assertOriginal(body, text);
  });
}

test("malformed provider JSON safely falls back without leaking raw output", async () => {
  const text = "Please wait 45 minutes.";
  const api = route({ env: { GEMINI_API_KEY: "synthetic-key" }, generateContent: async () => ({ text: "BROKEN_SYNTHETIC_PROVIDER_OUTPUT{" }) });
  const { response, body } = await parse(api.POST(request({ text })));
  assert.equal(response.status, 502);
  assertOriginal(body, text);
  assert.ok(!JSON.stringify(body).includes("BROKEN_SYNTHETIC_PROVIDER_OUTPUT"));
});

test("provider timeout aborts the request and retains exact staff wording", async () => {
  const text = "Please wait 45 minutes; do not leave before your name is called.";
  const api = route({
    env: { GEMINI_API_KEY: "synthetic-key" }, immediateTimeout: true,
    generateContent: ({ config }) => new Promise((_, reject) => config.abortSignal.addEventListener("abort", () => reject(new Error("synthetic abort")), { once: true })),
  });
  const { response, body } = await parse(api.POST(request({ text })));
  assert.equal(response.status, 504);
  assert.equal(body.code, "TIMEOUT");
  assertOriginal(body, text);
  assert.equal(api.calls.generations[0].config.abortSignal.aborted, true);
  assert.deepEqual(api.calls.timeouts, [18000]);
});

test("per-client rate limit blocks request 21 and resets after its one-minute window", async () => {
  const text = "Please wait.";
  let clock = 1000;
  const api = route({ env: { GEMINI_API_KEY: "synthetic-key" }, now: () => clock, generateContent: async () => ({ text: JSON.stringify(generatedCard(text)) }) });
  for (let index = 0; index < 20; index++) assert.equal((await api.POST(request({ text }, { headers: { "x-forwarded-for": "192.0.2.10, 192.0.2.99" } }))).status, 200);
  const { response, body } = await parse(api.POST(request({ text }, { headers: { "x-forwarded-for": "192.0.2.10" } })));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(body.code, "RATE_LIMITED");
  assertOriginal(body, text);
  assert.equal(api.calls.generations.length, 20);
  clock = 61000;
  assert.equal((await api.POST(request({ text }, { headers: { "x-forwarded-for": "192.0.2.10" } }))).status, 200);
  assert.equal(api.calls.generations.length, 21);
});

test("shared rate limit caps provider work across distinct clients", async () => {
  const text = "Please wait.";
  const api = route({ env: { GEMINI_API_KEY: "synthetic-key" }, generateContent: async () => ({ text: JSON.stringify(generatedCard(text)) }) });
  for (let index = 0; index < 100; index++) assert.equal((await api.POST(request({ text }, { headers: { "x-forwarded-for": `198.51.100.${index + 1}` } }))).status, 200);
  const { response, body } = await parse(api.POST(request({ text }, { headers: { "x-forwarded-for": "203.0.113.1" } })));
  assert.equal(response.status, 429);
  assert.equal(body.code, "RATE_LIMITED");
  assertOriginal(body, text);
  assert.equal(api.calls.generations.length, 100);
});
