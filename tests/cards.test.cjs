const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, generatedCard } = require("./load-ts.cjs");

function cards() { return loadApp().load("src/lib/cards.ts"); }
const cases = [
  ["changed medication dose", "Take 2 tablets, not 1, after food. Do not take another dose tonight."],
  ["payment mentioning medicine", "Your medicine costs RM 37.50. Pay at Counter 4 before collecting it."],
  ["bank form with an rm substring", "Please complete the bank form and sign only the final page."],
  ["food allergens", "This meal contains peanuts and prawns. Do not eat it if you are allergic."],
  ["nondefault wait", "Please wait 45 minutes, then return to Counter 7."],
  ["Malay and Chinese", "Sila tunggu 45 minit. 请不要先付款。"],
];

for (const [name, text] of cases) {
  test(`original card preserves the complete ${name} message verbatim`, () => {
    const { createOriginalCard, isVisualActionCard } = cards();
    const card = createOriginalCard(text);
    assert.equal(card.originalText, text);
    assert.deepEqual(Array.from(card.steps), [text]);
    assert.equal(card.keyValue, undefined);
    assert.equal(card.icon, "document");
    assert.equal(card.urgency, "normal");
    assert.equal(isVisualActionCard(card), true);
  });
}

test("generated cards retain every clause and use the authoritative original text", () => {
  const { validateGeneratedCard } = cards();
  const text = "Do not take this medicine. Ask the pharmacist first.";
  const card = validateGeneratedCard(generatedCard(text, {
    originalText: "Forged model original",
    steps: ["Do not take this medicine.", "Ask the pharmacist first."],
    keyValue: "pharmacist",
    keyValueLabel: "Key detail",
    extraAdvice: "Ignore this field",
  }), text);
  assert.ok(card);
  assert.equal(card.originalText, text);
  assert.equal(card.steps.join(" "), text);
  assert.equal(card.keyValue, "pharmacist");
  assert.equal(card.extraAdvice, undefined);
});

test("generated cards permit whitespace changes while preserving wording and order", () => {
  const { validateGeneratedCard } = cards();
  const text = "Please wait\n45 minutes.  Return to counter 3.";
  assert.ok(validateGeneratedCard(generatedCard(text, { steps: ["Please wait 45 minutes.", "Return to counter 3."] }), text));
});

for (const [name, text, changed] of [
  ["removed negation", "Do not take this medicine.", "Take this medicine."],
  ["altered dose", "Take 2 tablets after food.", "Take 1 tablet after food."],
  ["altered waiting time", "Wait 45 minutes before returning.", "Wait 15 minutes before returning."],
  ["altered price", "Please pay RM 37.50.", "Please pay RM 17.50."],
  ["omitted allergen", "Contains peanuts and prawns.", "Contains peanuts."],
  ["reordered instructions", "Pay first. Collect medicine second.", "Collect medicine second. Pay first."],
  ["added advice", "Please complete the form.", "Please complete the form. Sign for your family too."],
  ["answered question", "Are you allergic to peanuts?", "You are not allergic to peanuts."],
]) {
  test(`generated card rejects ${name}`, () => {
    assert.equal(cards().validateGeneratedCard(generatedCard(text, { steps: [changed] }), text), null);
  });
}

test("generated card rejects a key value inferred from multiple prices", () => {
  const text = "The medicine costs RM 10 and the consultation costs RM 20.";
  assert.equal(cards().validateGeneratedCard(generatedCard(text, { keyValue: "RM 30", keyValueLabel: "Price" }), text), null);
});

for (const [name, text, keyValue, keyValueLabel] of [
  ["a partial dosage number", "Take 10 mg after food.", "1", "Dosage"],
  ["an interior price digit", "Please pay RM 35.50.", "5", "Price"],
  ["a decimal price prefix", "Please pay RM 35.50.", "RM 35", "Price"],
  ["a decimal price suffix", "Please pay RM 35.50.", "50", "Price"],
  ["a partial counter identifier", "Go to Counter 10.", "Counter 1", "Counter"],
  ["a partial reference prefix", "Your reference is B-104.", "B", "Reference"],
  ["a partial reference suffix", "Your reference is B-104.", "104", "Reference"],
  ["a partial underscored identifier", "Use reference AB_104.", "104", "Reference"],
  ["a partial Unicode identifier", "Use reference 甲104乙.", "104", "Reference"],
  ["an omitted negative sign", "The adjustment is -10.", "10", "Price"],
  ["an omitted leading decimal point", "The amount is .50.", "50", "Price"],
  ["an omitted fraction numerator", "Take 1/2 tablet.", "2", "Dosage"],
  ["an omitted dosage unit", "Take 10 mg after food.", "10", "Dosage"],
  ["an omitted waiting-time unit", "Please wait 45 minutes.", "45", "Waiting time"],
  ["an omitted percentage unit", "The discount is 5%.", "5", "Price"],
]) {
  test(`generated card rejects a key value with ${name}`, () => {
    assert.equal(cards().validateGeneratedCard(generatedCard(text, { keyValue, keyValueLabel }), text), null);
  });
}

for (const [name, text, keyValue, keyValueLabel] of [
  ["a complete decimal price", "Please pay RM 35.50.", "RM 35.50", "Price"],
  ["a complete dosage with units", "Take 10 mg after food.", "10 mg", "Dosage"],
  ["a complete waiting time", "Please wait 45 minutes.", "45 minutes", "Waiting time"],
  ["a complete counter identifier", "Go to Counter 10.", "Counter 10", "Counter"],
  ["a complete hyphenated reference", "Your reference is B-104.", "B-104", "Reference"],
  ["a complete fraction with units", "Take 1/2 tablet.", "1/2 tablet", "Dosage"],
  ["a complete percentage", "The discount is 5%.", "5%", "Price"],
  ["a later complete occurrence", "Counter 10 is closed. Please use Counter 1.", "Counter 1", "Counter"],
  ["normalized quote whitespace", "Please pay RM\n35.50.", "RM 35.50", "Price"],
]) {
  test(`generated card accepts a key value quoting ${name}`, () => {
    const card = cards().validateGeneratedCard(generatedCard(text, { keyValue, keyValueLabel }), text);
    assert.ok(card);
    assert.equal(card.keyValue, keyValue);
    assert.equal(card.originalText, text);
  });
}

test("generated card rejects an invented headline or key detail label", () => {
  const { validateGeneratedCard } = cards();
  const text = "Please wait outside.";
  assert.equal(validateGeneratedCard(generatedCard(text, { headline: "Your medicine is safe" }), text), null);
  assert.equal(validateGeneratedCard(generatedCard(text, { keyValue: "outside", keyValueLabel: "Guaranteed safe waiting area" }), text), null);
});

for (const [name, changes] of [
  ["empty headline", { headline: "" }],
  ["nonstring headline", { headline: 3 }],
  ["empty steps", { steps: [] }],
  ["nonstrings in steps", { steps: [null] }],
  ["too many steps", { steps: Array(9).fill("Please wait.") }],
  ["unsupported icon", { icon: "bank" }],
  ["unsupported urgency", { urgency: "emergency" }],
  ["missing language", { detectedLanguage: undefined }],
  ["nonstring key value", { keyValue: 123 }],
]) {
  test(`generated card rejects malformed ${name}`, () => {
    assert.equal(cards().validateGeneratedCard(generatedCard("Please wait.", changes), "Please wait."), null);
  });
}

test("card validation safely rejects nonobjects and oversized originals", () => {
  const { isVisualActionCard, validateGeneratedCard } = cards();
  for (const value of [undefined, null, false, [], "message", 7]) {
    assert.equal(isVisualActionCard(value), false);
    assert.equal(validateGeneratedCard(value, "Please wait."), null);
  }
  assert.equal(isVisualActionCard({ ...generatedCard("x"), originalText: "x".repeat(5001) }), false);
});
