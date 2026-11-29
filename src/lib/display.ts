import type { ScenarioId, VisualActionCard } from "./types";
import { isVisualActionCard, validateGeneratedCard } from "./cards";

export interface ReplyFeedback {
  text: string;
  status: "queued" | "speaking" | "spoken" | "shown" | "error";
}

export interface DisplayState {
  revision: string;
  scenario: ScenarioId;
  card: VisualActionCard | null;
  source: "original" | "gemini";
  processing: boolean;
  muted: boolean;
  lastReply: ReplyFeedback | null;
}

export const emptyDisplay: DisplayState = {
  revision: "initial", scenario: "clinic", card: null, source: "original", processing: false, muted: false, lastReply: null,
};

export type CustomerDisplayMessage =
  | { type: "ready" }
  | { type: "reply"; text: string; scenario: ScenarioId; revision: string }
  | { type: "replay"; scenario: ScenarioId; revision: string };

export type StaffDisplayMessage =
  | { type: "state"; state: DisplayState }
  | { type: "closed" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isScenario = (value: unknown): value is ScenarioId =>
  value === "clinic" || value === "bank" || value === "hawker";

export function isDisplaySessionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

function hasConsistentCard(value: unknown, source: unknown): boolean {
  if (value === null) return true;
  if (!isVisualActionCard(value)) return false;
  if (source === "gemini") return validateGeneratedCard(value, value.originalText) !== null;
  return source === "original" && value.headline === "Message from staff"
    && value.steps.length === 1 && value.steps[0] === value.originalText
    && value.icon === "document" && value.urgency === "normal"
    && value.detectedLanguage === "Original wording"
    && value.keyValue === undefined && value.keyValueLabel === undefined
    && value.translatedSubtext === undefined;
}

export function isDisplayState(value: unknown): value is DisplayState {
  if (!isRecord(value)) return false;
  const data = value;
  const reply = data.lastReply;
  const initial = data.revision === "initial" && data.card === null
    && data.source === "original" && data.processing === false && reply === null;
  return (initial || isDisplaySessionId(data.revision))
    && isScenario(data.scenario)
    && hasConsistentCard(data.card, data.source)
    && (data.source === "original" || data.source === "gemini")
    && typeof data.processing === "boolean" && typeof data.muted === "boolean"
    && (reply === null || (isRecord(reply) && typeof reply.text === "string"
      && reply.text.trim().length > 0 && reply.text.length <= 500
      && ["queued", "speaking", "spoken", "shown", "error"].includes(reply.status as string)));
}

export function isCustomerDisplayMessage(value: unknown): value is CustomerDisplayMessage {
  if (!isRecord(value)) return false;
  if (value.type === "ready") return true;
  if (!isScenario(value.scenario) || !isDisplaySessionId(value.revision)) return false;
  if (value.type === "replay") return true;
  return value.type === "reply" && typeof value.text === "string"
    && value.text.trim().length > 0 && value.text.length <= 500;
}

export function isStaffDisplayMessage(value: unknown): value is StaffDisplayMessage {
  return isRecord(value) && (value.type === "closed"
    || (value.type === "state" && isDisplayState(value.state)));
}

export const replyStatus = {
  queued: "Preparing audio…",
  speaking: "Speaking to staff…",
  spoken: "Spoken to staff",
  shown: "Shown as text · audio off",
  error: "Audio could not play. Please show this reply to staff.",
};
