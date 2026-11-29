import type { CardIconType, VisualActionCard } from "./types";

const icons: CardIconType[] = ["pill", "money", "clock", "document", "food", "warning", "check", "location"];
export const CARD_HEADLINES = ["Message from staff", "Medication information", "Payment information", "Waiting and timing", "Forms and documents", "Food and ingredients", "Important message", "Where to go"];
export const KEY_LABELS = ["Key detail", "Price", "Waiting time", "Counter", "Dosage", "Reference", "Location", "Ingredient"];
export const LANGUAGES = ["English", "Bahasa Melayu", "Mandarin Chinese", "Tamil", "Hokkien", "Cantonese", "Mixed languages", "Unknown"];
const normalize = (value: string) => value.normalize("NFKC").replace(/\s+/g, " ").trim();
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const startsToken = /^[\p{L}\p{N}\p{M}_]/u;
const endsToken = /[\p{L}\p{N}\p{M}_]$/u;
const startsConnectedToken = /^[.,:/+\-\u2010-\u2014\u2212][\p{L}\p{N}\p{M}_]/u;
const endsConnectedToken = /[\p{L}\p{N}\p{M}_][.,:/+\-\u2010-\u2014\u2212]$/u;
const followingUnit = /^\s*(?:[%‰]|(?:mg|mcg|μg|g|kg|ml|l|mmol|mmhg|°c|°f|tablets?|pills?|capsules?|drops?|puffs?|doses?|times?|minutes?|mins?|minit|hours?|hrs?|jam|days?|hari|weeks?|minggu|months?|years?)(?![\p{L}\p{N}\p{M}_]))/iu;

function joinsToken(left: string, right: string): boolean {
  return (endsToken.test(left) && (startsToken.test(right) || startsConnectedToken.test(right)))
    || (endsConnectedToken.test(left) && startsToken.test(right));
}

function hasWholeQuotedDetail(text: string, detail: string): boolean {
  const original = normalize(text);
  const quote = normalize(detail);
  for (let index = original.indexOf(quote); index !== -1; index = original.indexOf(quote, index + 1)) {
    const before = original.slice(0, index);
    const after = original.slice(index + quote.length);
    if (joinsToken(before, quote) || joinsToken(quote, after)) continue;
    // Preserve signs, leading decimal points, and units attached to a quoted quantity.
    if (/^\p{N}/u.test(quote) && /[+\-\u2212.,]$/u.test(before)) continue;
    if (/\p{N}$/u.test(quote) && followingUnit.test(after)) continue;
    return true;
  }
  return false;
}

// Offline means verbatim text, never guessed dosages, prices, or instructions.
export function createOriginalCard(text: string): VisualActionCard {
  return { headline: "Message from staff", steps: [text], icon: "document", urgency: "normal", originalText: text, detectedLanguage: "Original wording" };
}

export function isVisualActionCard(value: unknown): value is VisualActionCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const card = value as Record<string, unknown>;
  return isText(card.headline, 120) && isText(card.originalText, 5000)
    && Array.isArray(card.steps) && card.steps.length > 0 && card.steps.length <= 8 && card.steps.every(step => isText(step, 5000))
    && icons.includes(card.icon as CardIconType)
    && ["normal", "attention", "urgent"].includes(card.urgency as string)
    && isText(card.detectedLanguage, 80)
    && (card.keyValue === undefined || card.keyValue === "" || isText(card.keyValue, 160))
    && (card.keyValueLabel === undefined || card.keyValueLabel === "" || isText(card.keyValueLabel, 80));
}

export function validateGeneratedCard(value: unknown, text: string): VisualActionCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const card = { ...input, originalText: text };
  if (!isVisualActionCard(card)) return null;
  if (!CARD_HEADLINES.includes(card.headline) || !LANGUAGES.includes(card.detectedLanguage)) return null;
  if (card.keyValueLabel && !KEY_LABELS.includes(card.keyValueLabel)) return null;
  // Every original word must survive in order, including negations and quantities.
  if (normalize(card.steps.join(" ")) !== normalize(text)) return null;
  if (card.keyValue && !hasWholeQuotedDetail(text, card.keyValue)) return null;
  return {
    headline: card.headline.trim(),
    steps: card.steps.map(step => step.trim()),
    icon: card.icon,
    urgency: card.urgency,
    detectedLanguage: card.detectedLanguage.trim(),
    originalText: text,
    ...(card.keyValue ? { keyValue: card.keyValue.trim(), keyValueLabel: card.keyValueLabel?.trim() || "Key detail" } : {}),
  };
}
