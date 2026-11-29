const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, generatedCard } = require("./load-ts.cjs");

const REVISION = "84aa9892-1cc4-4d72-81a7-b763c7765128";
const SECOND_REVISION = "19cd9270-6354-4f6f-b9af-187b167f22b9";
const TEXT = "Do not take 2 tablets. Ask the pharmacist first.";

function protocol() {
  const app = loadApp();
  return { ...app.load("src/lib/display.ts"), ...app.load("src/lib/cards.ts") };
}
function state(overrides = {}) {
  return {
    revision: REVISION, scenario: "clinic",
    card: { headline: "Message from staff", steps: [TEXT], icon: "document", urgency: "normal", originalText: TEXT, detectedLanguage: "Original wording" },
    source: "original", processing: false, muted: false, lastReply: null,
    ...overrides,
  };
}
function reply(overrides = {}) {
  return { type: "reply", text: "Please repeat that.", scenario: "clinic", revision: REVISION, ...overrides };
}
function replay(overrides = {}) {
  return { type: "replay", scenario: "clinic", revision: REVISION, ...overrides };
}

test("display session identifiers accept canonical case-insensitive UUID shapes", () => {
  const { isDisplaySessionId } = protocol();
  for (const value of [REVISION, SECOND_REVISION, REVISION.toUpperCase()]) {
    assert.equal(isDisplaySessionId(value), true, value);
  }
});

test("display session identifiers reject missing, truncated, padded, and non-UUID values", () => {
  const { isDisplaySessionId } = protocol();
  for (const value of [undefined, null, false, 12, [], {}, "", "initial", "session-1", "#" + REVISION,
    " " + REVISION, REVISION + "\n", REVISION.slice(1), REVISION + "0", REVISION.replace(/-/g, ""), REVISION.replace("8", "z")]) {
    assert.equal(isDisplaySessionId(value), false, JSON.stringify(value));
  }
});

test("initial empty display state is valid, including a preselected mute setting", () => {
  const { emptyDisplay, isDisplayState, isStaffDisplayMessage } = protocol();
  assert.equal(isDisplayState(emptyDisplay), true);
  assert.equal(isDisplayState({ ...emptyDisplay, muted: true }), true);
  assert.equal(isStaffDisplayMessage({ type: "state", state: emptyDisplay }), true);
  assert.equal(emptyDisplay.card, null);
  assert.equal(emptyDisplay.lastReply, null);
});

test("a live display state accepts all supported scenarios and boolean settings", () => {
  const { isDisplayState, isStaffDisplayMessage } = protocol();
  for (const scenario of ["clinic", "bank", "hawker"]) {
    for (const muted of [false, true]) {
      const value = state({ scenario, muted });
      assert.equal(isDisplayState(value), true);
      assert.equal(isStaffDisplayMessage({ type: "state", state: value }), true);
    }
  }
  assert.equal(isDisplayState(state({ card: null, processing: true })), true);
});

test("display state accepts a grounded Gemini card with every original clause intact", () => {
  const { isDisplayState, validateGeneratedCard } = protocol();
  const card = validateGeneratedCard(generatedCard(TEXT, {
    headline: "Medication information",
    steps: ["Do not take 2 tablets.", "Ask the pharmacist first."],
    keyValue: "2 tablets", keyValueLabel: "Dosage", icon: "pill",
  }), TEXT);
  assert.ok(card);
  assert.equal(isDisplayState(state({ source: "gemini", card })), true);
});

test("the special initial revision cannot carry stale conversation or processing data", () => {
  const { emptyDisplay, isDisplayState } = protocol();
  for (const change of [
    { card: state().card },
    { source: "gemini" },
    { processing: true },
    { lastReply: { text: "Old reply", status: "spoken" } },
  ]) {
    assert.equal(isDisplayState({ ...emptyDisplay, ...change }), false, JSON.stringify(change));
  }
});

test("display state rejects nonobjects and older payloads without a valid revision", () => {
  const { isDisplayState } = protocol();
  for (const value of [undefined, null, false, "state", 4, [], {}, { ...state(), revision: undefined },
    state({ revision: "old-session" }), state({ revision: "" })]) {
    assert.equal(isDisplayState(value), false);
  }
});

for (const [name, changes] of [
  ["an unsupported scenario", { scenario: "airport" }],
  ["a missing scenario", { scenario: undefined }],
  ["an unknown source", { source: "offline" }],
  ["a missing source", { source: undefined }],
  ["nonboolean processing", { processing: "false" }],
  ["nonboolean mute", { muted: 0 }],
  ["a missing mute setting", { muted: undefined }],
  ["a malformed card", { card: {} }],
  ["an array card", { card: [] }],
  ["a missing card", { card: undefined }],
  ["an oversized original", { card: { ...state().card, originalText: "x".repeat(5001) } }],
  ["an unsupported card icon", { card: { ...state().card, icon: "bank" } }],
  ["missing reply feedback", { lastReply: undefined }],
  ["nonobject reply feedback", { lastReply: "Please repeat that." }],
]) {
  test(`display state rejects ${name}`, () => {
    const { isDisplayState, isStaffDisplayMessage } = protocol();
    const value = state(changes);
    assert.equal(isDisplayState(value), false);
    assert.equal(isStaffDisplayMessage({ type: "state", state: value }), false);
  });
}

test("reply feedback accepts every known delivery status and the 500-character boundary", () => {
  const { isDisplayState, replyStatus } = protocol();
  for (const status of ["queued", "speaking", "spoken", "shown", "error"]) {
    assert.equal(isDisplayState(state({ lastReply: { text: "Please repeat that.", status } })), true);
    assert.equal(typeof replyStatus[status], "string");
    assert.ok(replyStatus[status].trim());
  }
  assert.equal(isDisplayState(state({ lastReply: { text: "x".repeat(500), status: "shown" } })), true);
});

test("reply feedback rejects blank, oversized, malformed, and unknown-status payloads", () => {
  const { isDisplayState } = protocol();
  for (const lastReply of [[], {}, { text: "", status: "shown" }, { text: " \n\t ", status: "spoken" },
    { text: "x".repeat(501), status: "queued" }, { text: 12, status: "shown" },
    { text: "Hello", status: "pending" }, { text: "Hello", status: undefined }]) {
    assert.equal(isDisplayState(state({ lastReply })), false);
  }
});

test("customer messages accept ready, current-shaped replies, and replay requests", () => {
  const { isCustomerDisplayMessage } = protocol();
  assert.equal(isCustomerDisplayMessage({ type: "ready" }), true);
  for (const scenario of ["clinic", "bank", "hawker"]) {
    assert.equal(isCustomerDisplayMessage(reply({ scenario })), true);
    assert.equal(isCustomerDisplayMessage(replay({ scenario })), true);
  }
  assert.equal(isCustomerDisplayMessage(reply({ text: "x".repeat(500) })), true);
  assert.equal(isCustomerDisplayMessage(reply({ text: "Sila ulang. 请重复。" })), true);
});

test("customer reply messages reject blank, long, and nonstring reply text", () => {
  const { isCustomerDisplayMessage } = protocol();
  for (const text of [undefined, null, false, 12, {}, [], "", " \n\t ", "\u00a0", "x".repeat(501)]) {
    assert.equal(isCustomerDisplayMessage(reply({ text })), false, typeof text);
  }
});

test("reply and replay messages both require supported scenarios and valid revisions", () => {
  const { isCustomerDisplayMessage } = protocol();
  for (const make of [reply, replay]) {
    for (const scenario of [undefined, null, "", "airport", 12]) {
      assert.equal(isCustomerDisplayMessage(make({ scenario })), false);
    }
    for (const revision of [undefined, null, "", "initial", "old-session", REVISION + "\n", 12]) {
      assert.equal(isCustomerDisplayMessage(make({ revision })), false);
    }
  }
});

test("customer messages reject nonobjects, unknown types, and staff-only messages", () => {
  const { isCustomerDisplayMessage } = protocol();
  for (const value of [undefined, null, false, 12, "ready", [], {}, { type: "READY" },
    { type: "closed" }, { type: "state", state: state() }, { ...reply(), type: "speak" },
    { ...replay(), type: "reset" }]) {
    assert.equal(isCustomerDisplayMessage(value), false);
  }
});

test("staff messages accept only closed or a validated state envelope", () => {
  const { isStaffDisplayMessage } = protocol();
  assert.equal(isStaffDisplayMessage({ type: "closed" }), true);
  assert.equal(isStaffDisplayMessage({ type: "state", state: state() }), true);
  for (const value of [undefined, null, false, [], {}, "closed", { type: "CLOSED" },
    { type: "state" }, { type: "state", state: null }, { type: "state", state: {} },
    { type: "ready" }, reply(), replay(), { type: "reconnect", state: state() }]) {
    assert.equal(isStaffDisplayMessage(value), false);
  }
});

for (const [name, changes] of [
  ["removed negation", { steps: ["Take 2 tablets. Ask the pharmacist first."] }],
  ["altered dosage", { steps: ["Do not take 3 tablets. Ask the pharmacist first."] }],
  ["invented headline", { headline: "The medicine is safe to take now" }],
  ["invented key detail", { keyValue: "3 tablets", keyValueLabel: "Dosage" }],
  ["invented key detail label", { keyValue: "2 tablets", keyValueLabel: "Safe daily dosage" }],
]) {
  test(`display state and staff envelopes reject Gemini cards with ${name}`, () => {
    const { isDisplayState, isStaffDisplayMessage } = protocol();
    const card = { ...generatedCard(TEXT), originalText: TEXT, ...changes };
    const value = state({ source: "gemini", card });
    assert.equal(isDisplayState(value), false);
    assert.equal(isStaffDisplayMessage({ type: "state", state: value }), false);
  });
}

for (const [name, changes] of [
  ["altered wording", { steps: ["Take 2 tablets. Ask the pharmacist first."] }],
  ["restructured original steps", { steps: ["Do not take 2 tablets.", "Ask the pharmacist first."] }],
  ["a replacement original headline", { headline: "Medication information" }],
  ["an inferred original icon", { icon: "pill" }],
  ["inferred original urgency", { urgency: "urgent" }],
  ["an inferred language", { detectedLanguage: "English" }],
  ["an extracted key value", { keyValue: "2 tablets" }],
  ["an empty key value", { keyValue: "" }],
  ["an added key detail label", { keyValueLabel: "Dosage" }],
  ["an added translation", { translatedSubtext: "A translation was not requested." }],
]) {
  test(`display state and staff envelopes reject noncanonical original cards with ${name}`, () => {
    const { isDisplayState, isStaffDisplayMessage } = protocol();
    const card = { ...state().card, ...changes };
    const value = state({ card });
    assert.equal(isDisplayState(value), false);
    assert.equal(isStaffDisplayMessage({ type: "state", state: value }), false);
  });
}
