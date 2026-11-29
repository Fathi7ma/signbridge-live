const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const pagePath = path.resolve(__dirname, "../src/app/page.tsx");

// Execute the production handlers, rather than copying their lifecycle logic.
// Extracting declarations avoids mounting React or invoking unrelated page effects.
function speechHandlersSource() {
  const sourceText = fs.readFileSync(pagePath, "utf8");
  const sourceFile = ts.createSourceFile(pagePath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = new Map();
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && ["stopAudio", "speakReply"].includes(node.name?.text)) {
      assert.equal(functions.has(node.name.text), false, `Expected one ${node.name.text} declaration`);
      functions.set(node.name.text, node.getText(sourceFile));
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  assert.equal(functions.size, 2, "Expected the actual stopAudio and speakReply handlers");
  return ts.transpileModule(
    `${functions.get("stopAudio")}\n${functions.get("speakReply")}\n({ stopAudio, speakReply });`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
}

const handlerSource = speechHandlersSource();

function createSpeechHarness({ muted = false, synthesis = true, utterance = true, throwOnSpeak = false } = {}) {
  const calls = { spoken: [], cancelled: 0, cleared: [], history: [], feedback: [] };
  const timers = new Map();
  const speechVersion = { current: 0 };
  const speechTimer = { current: null };
  let timerId = 0;
  class FakeUtterance {
    constructor(text) { this.text = text; }
  }
  const window = {};
  if (synthesis) window.speechSynthesis = {
    cancel() { calls.cancelled += 1; },
    speak(value) {
      if (throwOnSpeak) throw new Error("Speech output unavailable");
      calls.spoken.push(value);
    },
  };
  if (utterance) window.SpeechSynthesisUtterance = FakeUtterance;
  const handlers = new vm.Script(handlerSource, { filename: pagePath }).runInNewContext({
    window,
    SpeechSynthesisUtterance: FakeUtterance,
    speechVersion,
    speechTimer,
    isMuted: muted,
    appendHistory: (...args) => calls.history.push(args),
    setLastReply: value => calls.feedback.push({ text: value.text, status: value.status }),
    setTimeout(callback, delay) {
      const id = ++timerId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      calls.cleared.push(id);
      timers.delete(id);
    },
  });
  return {
    ...handlers, calls, timers, speechVersion, speechTimer,
    latestFeedback: () => calls.feedback.at(-1),
    fireTimer(id) {
      const timer = timers.get(id);
      assert.ok(timer, `Timer ${id} must still be scheduled`);
      timers.delete(id);
      timer.callback();
    },
  };
}

for (const event of ["onerror", "onend", "onstart"]) {
  test(`late ${event} from an older reply preserves the active reply timeout and feedback`, () => {
    const harness = createSpeechHarness();
    harness.speakReply("Reply A");
    const oldUtterance = harness.calls.spoken[0];
    const oldTimer = harness.speechTimer.current;
    harness.speakReply("Reply B");
    const activeTimer = harness.speechTimer.current;
    assert.notEqual(activeTimer, oldTimer);
    assert.equal(harness.timers.has(oldTimer), false);
    assert.equal(harness.timers.get(activeTimer)?.delay, 8000);
    const feedbackCount = harness.calls.feedback.length;
    const clearCount = harness.calls.cleared.length;

    oldUtterance[event]();

    assert.equal(harness.timers.has(activeTimer), true, "A stale event must not disable B's timeout");
    assert.equal(harness.calls.cleared.length, clearCount, "A stale event must not clear a timer");
    assert.equal(harness.calls.feedback.length, feedbackCount, "A stale event must not overwrite B's feedback");
    assert.deepEqual(harness.latestFeedback(), { text: "Reply B", status: "queued" });
    harness.fireTimer(activeTimer);
    assert.deepEqual(harness.latestFeedback(), { text: "Reply B", status: "error" });
    assert.equal(harness.calls.cancelled, 3, "B's timeout must still cancel stalled speech");
  });
}

test("active speech events update delivery feedback and clear the queued timeout", () => {
  const harness = createSpeechHarness();
  harness.speakReply("Please repeat slowly.");
  const active = harness.calls.spoken[0];
  const timer = harness.speechTimer.current;
  assert.deepEqual(harness.latestFeedback(), { text: "Please repeat slowly.", status: "queued" });
  active.onstart();
  assert.equal(harness.timers.has(timer), false);
  assert.deepEqual(harness.latestFeedback(), { text: "Please repeat slowly.", status: "speaking" });
  active.onend();
  assert.deepEqual(harness.latestFeedback(), { text: "Please repeat slowly.", status: "spoken" });
  assert.deepEqual(harness.calls.history, [["deaf", "Please repeat slowly."]]);
});

test("an active speech error remains visible and clears its timeout", () => {
  const harness = createSpeechHarness();
  harness.speakReply("I have an allergy.");
  const timer = harness.speechTimer.current;
  harness.calls.spoken[0].onerror();
  assert.equal(harness.timers.has(timer), false);
  assert.deepEqual(harness.latestFeedback(), { text: "I have an allergy.", status: "error" });
});

test("muted replies remain visible without speaking or scheduling audio", () => {
  const harness = createSpeechHarness({ muted: true });
  harness.speakReply("Thank you.");
  assert.equal(harness.calls.spoken.length, 0);
  assert.equal(harness.timers.size, 0);
  assert.deepEqual(harness.latestFeedback(), { text: "Thank you.", status: "shown" });
  assert.deepEqual(harness.calls.history, [["deaf", "Thank you."]]);
});

for (const missing of ["synthesis", "utterance"]) {
  test(`missing speech ${missing} reports an error while preserving reply text`, () => {
    const harness = createSpeechHarness({ [missing]: false });
    harness.speakReply("Please write it down.");
    assert.equal(harness.calls.spoken.length, 0);
    assert.equal(harness.timers.size, 0);
    assert.deepEqual(harness.latestFeedback(), { text: "Please write it down.", status: "error" });
  });
}

test("a synchronous speech failure clears the timeout and preserves reply text", () => {
  const harness = createSpeechHarness({ throwOnSpeak: true });
  harness.speakReply("Where should I wait?");
  assert.equal(harness.timers.size, 0);
  assert.deepEqual(harness.latestFeedback(), { text: "Where should I wait?", status: "error" });
});
