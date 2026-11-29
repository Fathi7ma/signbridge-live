"use client";

import { useEffect, useId, useState } from "react";
import { Check, Clock3, FileText, MapPin, MessageCircle, Pill, RotateCcw, Send, ShieldAlert, Utensils, Volume2, Wallet } from "lucide-react";
import { SCENARIOS } from "@/lib/scenarios";
import { replyStatus, type DisplayState } from "@/lib/display";
import type { CardIconType } from "@/lib/types";

const cardIcons = { pill: Pill, money: Wallet, clock: Clock3, document: FileText, food: Utensils, warning: ShieldAlert, check: Check, location: MapPin };
const replyIcons = { check: Check, repeat: RotateCcw, alert: ShieldAlert, money: Wallet, clock: Clock3, help: MessageCircle, receipt: FileText, no: Utensils };

export function CustomerPanel({ state, onReply, onReplay, disconnected = false }: {
  state: DisplayState;
  onReply: (text: string) => void;
  onReplay: () => void;
  disconnected?: boolean;
}) {
  const [customReply, setCustomReply] = useState("");
  const headingId = useId();
  const replyId = useId();
  const replyHeadingId = useId();
  const replyHintId = useId();
  useEffect(() => setCustomReply(""), [state.scenario, state.card?.originalText, state.processing]);
  const { card, source, processing, lastReply, muted } = state;
  const scenario = SCENARIOS[state.scenario];
  const Icon = cardIcons[(card?.icon || "document") as CardIconType];
  const canReply = Boolean(card) && !processing && !disconnected;
  const replyHint = disconnected ? "Reconnect the staff screen to reply" : processing ? "Wait for the new message before replying" : !card ? "Replies are available after a staff message" : muted ? "Replies shown as text" : "Tap a reply to speak";
  const replayUnavailable = !canReply || muted || lastReply?.status === "queued" || lastReply?.status === "speaking";

  return (
    <section className="customer-panel" aria-labelledby={headingId}>
      <div className="customer-heading-row">
        <div>
          <span className="section-label">For the customer</span>
          <h2 id={headingId}>Your side of the conversation</h2>
        </div>
        <MessageCircle size={25} aria-hidden="true" />
      </div>
      {disconnected && <div className="customer-notice" role="alert">The staff screen is disconnected. Ask staff to reopen it before continuing.</div>}
      <div className="message-region" aria-live="polite" aria-atomic="true" aria-busy={processing}>
        {processing ? (
          <div className="customer-empty">
            <span className="loading-indicator" aria-hidden="true" />
            <h3>Receiving a new message…</h3>
            <p>Please wait for the updated message before responding.</p>
          </div>
        ) : card ? (
          <article className={`instruction instruction-${card.urgency}`}>
            <div className="instruction-topline">
              <span className="source-label">{source === "gemini" ? "Organized with Gemini · original words preserved" : "Original message · AI not used"}</span>
              <Icon size={27} aria-hidden="true" />
            </div>
            <h3 dir="auto">{card.headline}</h3>
            {card.urgency !== "normal" && <p className="urgency-label"><ShieldAlert size={17} aria-hidden="true" />{card.urgency === "urgent" ? "Important safety message" : "Needs your attention"}</p>}
            {card.keyValue && <div className="key-detail"><span>{card.keyValueLabel || "Key detail"}</span><strong dir="auto">{card.keyValue}</strong></div>}
            {source === "original" ? <p className="verbatim-message" dir="auto">{card.originalText}</p> : <ol className="instruction-steps">{card.steps.map((step, index) => <li key={index} dir="auto">{step}</li>)}</ol>}
            {source === "gemini" && <details className="original-message"><summary>Read the original staff message</summary><p dir="auto">{card.originalText}</p></details>}
            <p className="message-language">{source === "gemini" ? card.detectedLanguage : "The complete message, exactly as entered by staff."}</p>
          </article>
        ) : (
          <div className="customer-empty">
            <MessageCircle size={44} strokeWidth={1.4} aria-hidden="true" />
            <h3>Ready when you are.</h3>
            <p>The staff member’s message will appear here. You can read it at your own pace, then tap a reply.</p>
          </div>
        )}
      </div>
      <div className="customer-replies" role="group" aria-labelledby={replyHeadingId} aria-describedby={replyHintId}>
        <div className="reply-heading"><h3 id={replyHeadingId}>What would you like to say?</h3><span id={replyHintId}>{replyHint}</span></div>
        <div className="reply-grid">{scenario.replyTiles.map(tile => {
          const TileIcon = replyIcons[tile.icon];
          return <button key={tile.id} type="button" className="reply-button" disabled={!canReply} onClick={() => onReply(tile.intent)}><TileIcon size={21} aria-hidden="true" /><span>{tile.label}</span><small>{tile.sublabel}</small></button>;
        })}</div>
        <form className="custom-reply" onSubmit={event => { event.preventDefault(); if (canReply && customReply.trim()) { onReply(customReply.trim()); setCustomReply(""); } }}>
          <label htmlFor={replyId}>Or write your own reply</label>
          <div className="custom-reply-row"><input id={replyId} dir="auto" autoComplete="off" enterKeyHint="send" aria-describedby={replyHintId} value={customReply} onChange={event => setCustomReply(event.target.value)} placeholder="What would you like staff to know?" maxLength={500} disabled={!canReply} /><button className="customer-send" type="submit" disabled={!canReply || !customReply.trim()}><Send size={18} aria-hidden="true" /><span>{muted ? "Show reply" : "Speak reply"}</span></button></div>
        </form>
        {lastReply && <div className={`reply-receipt ${lastReply.status === "error" ? "reply-error" : ""}`}><div role="status" aria-atomic="true"><span>{replyStatus[lastReply.status]}</span><p dir="auto">{lastReply.text}</p></div><button type="button" aria-label="Speak the last reply again" title={muted ? "Unmute audio to replay" : "Speak the last reply again"} onClick={onReplay} disabled={replayUnavailable}><Volume2 size={21} aria-hidden="true" /></button></div>}
      </div>
    </section>
  );
}
