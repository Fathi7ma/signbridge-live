export type ScenarioId = "clinic" | "hawker" | "bank";

export type TargetLanguage = "en" | "ms" | "zh";

export type CardIconType =
  | "pill"
  | "money"
  | "clock"
  | "document"
  | "food"
  | "warning"
  | "check"
  | "location";

export interface VisualActionCard {
  headline: string;
  keyValue?: string;
  keyValueLabel?: string;
  steps: string[];
  icon: CardIconType;
  urgency: "normal" | "attention" | "urgent";
  originalText: string;
  detectedLanguage: string;
  translatedSubtext?: string;
}

export interface ReplyTile {
  id: string;
  label: string;
  sublabel: string;
  intent: string;
  icon: "check" | "repeat" | "alert" | "money" | "clock" | "help" | "receipt" | "no";
}

export interface ScenarioConfig {
  id: ScenarioId;
  name: string;
  subtitle: string;
  staffSamples: { label: string; text: string }[];
  replyTiles: ReplyTile[];
}

export interface ConversationEntry {
  id: string;
  speaker: "staff" | "deaf";
  text: string;
  timestamp: string;
  source?: "gemini" | "original";
}
