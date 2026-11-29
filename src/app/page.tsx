"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, ExternalLink, HeartHandshake, KeyRound, Mic, MicOff, RotateCcw, Settings2, Volume2, VolumeX, X } from "lucide-react";
import { CustomerPanel } from "@/components/customer-panel";
import { createOriginalCard, validateGeneratedCard } from "@/lib/cards";
import { isCustomerDisplayMessage, replyStatus, type DisplayState, type ReplyFeedback } from "@/lib/display";
import { SCENARIOS } from "@/lib/scenarios";
import type { BrowserRecognition } from "@/lib/speech";
import type { ConversationEntry, ScenarioId, VisualActionCard } from "@/lib/types";

const settings: ScenarioId[] = ["clinic", "hawker", "bank"];
const voiceLanguages = [{ value: "en-MY", label: "English (Malaysia)" }, { value: "ms-MY", label: "Bahasa Melayu" }, { value: "zh-CN", label: "Mandarin Chinese" }];

function createId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default function SignBridgeDesktop() {
  const [selectedScenario, setSelectedScenario] = useState<ScenarioId>("clinic");
  const [staffInput, setStaffInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [connectionError, setConnectionError] = useState(false);
  const [verified, setVerified] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [lastReply, setLastReply] = useState<ReplyFeedback | null>(null);
  const [activeCard, setActiveCard] = useState<VisualActionCard | null>(null);
  const [source, setSource] = useState<"original" | "gemini">("original");
  const [history, setHistory] = useState<ConversationEntry[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [recognitionSupported, setRecognitionSupported] = useState<boolean | null>(null);
  const [voiceLanguage, setVoiceLanguage] = useState("en-MY");
  const [sessionId, setSessionId] = useState("");
  const [revision, setRevision] = useState("initial");
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const requestVersion = useRef(0);
  const speechVersion = useRef(0);
  const speechTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const replyHandler = useRef<(text: string) => void>(() => {});
  const replayHandler = useRef<() => void>(() => {});
  const currentScenario = SCENARIOS[selectedScenario];
  const displayState = useMemo<DisplayState>(() => ({ revision, scenario: selectedScenario, card: activeCard, source, processing: isProcessing, muted: isMuted, lastReply }), [revision, selectedScenario, activeCard, source, isProcessing, isMuted, lastReply]);
  const displayRef = useRef(displayState);
  displayRef.current = displayState;

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => controller.abort(), 8000);
    fetch("/api/parse", { signal: controller.signal, cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (mounted) setServerConfigured(data.configured === true); })
      .catch(() => { if (mounted) setConnectionError(true); })
      .finally(() => clearTimeout(timeout));
    return () => { mounted = false; clearTimeout(timeout); controller.abort(); };
  }, []);

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    setRecognitionSupported(Boolean(Recognition));
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = event => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) { setStaffInput(transcript.slice(0, 5000)); setNotice("Transcript ready. Check the words, then show the message."); setVoiceError(""); }
      setIsListening(false);
    };
    recognition.onerror = event => {
      setIsListening(false);
      if (event.error === "aborted") return;
      const messages: Record<string, string> = {
        "not-allowed": "Microphone access was denied. Allow it in your browser settings, or type the message below.",
        "service-not-allowed": "Voice input is unavailable in this browser. Please type the message instead.",
        "audio-capture": "No microphone was found. Connect one or type the message instead.",
        "no-speech": "No speech was detected. Try again or type the message.",
        "network": "Voice recognition could not connect. Check your internet connection or type the message.",
        "language-not-supported": "This voice language is not supported here. Choose another language or type instead.",
      };
      setVoiceError(messages[event.error] || "Voice input stopped unexpectedly. Try again or type the message.");
    };
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    return () => { recognition.onresult = null; recognition.onerror = null; recognition.onend = null; recognition.abort(); recognitionRef.current = null; };
  }, []);

  useEffect(() => { if (recognitionRef.current) recognitionRef.current.lang = voiceLanguage; }, [voiceLanguage]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [history]);
  useEffect(() => () => { requestRef.current?.abort(); speechVersion.current += 1; if (speechTimer.current) clearTimeout(speechTimer.current); window.speechSynthesis?.cancel(); }, []);

  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const id = createId();
    let channel: BroadcastChannel;
    try { channel = new BroadcastChannel(`signbridge-${id}`); } catch { return; }
    channelRef.current = channel;
    setSessionId(id);
    channel.onmessage = event => {
      const data = event.data;
      if (!isCustomerDisplayMessage(data)) return;
      if (data.type === "ready") { try { channel.postMessage({ type: "state", state: displayRef.current }); } catch { /* Keep the combined page usable. */ } return; }
      if (data.revision !== displayRef.current.revision || data.scenario !== displayRef.current.scenario || !displayRef.current.card || displayRef.current.processing) return;
      if (data.type === "reply") replyHandler.current(data.text.trim());
      if (data.type === "replay") replayHandler.current();
    };
    const suspend = () => {
      requestVersion.current += 1;
      requestRef.current?.abort();
      speechVersion.current += 1;
      if (speechTimer.current) clearTimeout(speechTimer.current);
      window.speechSynthesis?.cancel();
      try { channel.postMessage({ type: "closed" }); } catch { /* The browser may already have closed the channel. */ }
    };
    const resume = (event: PageTransitionEvent) => { if (event.persisted) clearConversation(displayRef.current.scenario); };
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    return () => { window.removeEventListener("pagehide", suspend); window.removeEventListener("pageshow", resume); suspend(); channel.close(); channelRef.current = null; };
  }, []);
  useEffect(() => { try { channelRef.current?.postMessage({ type: "state", state: displayState }); } catch { /* The separate screen will show its disconnected state. */ } }, [displayState]);

  function appendHistory(speaker: "staff" | "deaf", text: string, entrySource?: "original" | "gemini") {
    setHistory(previous => [...previous.slice(-99), { id: createId(), speaker, text, timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), ...(entrySource ? { source: entrySource } : {}) }]);
  }

  function stopAudio() {
    speechVersion.current += 1;
    if (speechTimer.current) clearTimeout(speechTimer.current);
    speechTimer.current = null;
    window.speechSynthesis?.cancel();
  }

  function speakReply(text: string, log = true) {
    if (!text.trim() || text.length > 500) return;
    if (log) appendHistory("deaf", text);
    stopAudio();
    const version = speechVersion.current;
    if (isMuted) { setLastReply({ text, status: "shown" }); return; }
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) { setLastReply({ text, status: "error" }); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u3400-\u9fff]/.test(text) ? "zh-CN" : "en-MY";
    utterance.rate = 0.9;
    const update = (status: ReplyFeedback["status"]) => { if (speechVersion.current === version) setLastReply({ text, status }); };
    setLastReply({ text, status: "queued" });
    utterance.onstart = () => { if (speechVersion.current !== version) return; if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = null; update("speaking"); };
    utterance.onend = () => { if (speechVersion.current !== version) return; if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = null; update("spoken"); };
    utterance.onerror = () => { if (speechVersion.current !== version) return; if (speechTimer.current) clearTimeout(speechTimer.current); speechTimer.current = null; update("error"); };
    speechTimer.current = setTimeout(() => { if (speechVersion.current === version) { update("error"); window.speechSynthesis.cancel(); } }, 8000);
    try { window.speechSynthesis.speak(utterance); } catch { if (speechTimer.current) clearTimeout(speechTimer.current); update("error"); }
  }
  replyHandler.current = text => speakReply(text);
  replayHandler.current = () => { if (lastReply && !isMuted) speakReply(lastReply.text, false); };

  function cancelRequest() {
    requestVersion.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    setIsProcessing(false);
  }

  function clearConversation(nextScenario = selectedScenario) {
    cancelRequest();
    setRevision(createId());
    recognitionRef.current?.abort();
    setIsListening(false);
    stopAudio();
    setSelectedScenario(nextScenario);
    setStaffInput(""); setActiveCard(null); setHistory([]); setLastReply(null);
    setError(""); setVoiceError(""); setSource("original");
    setNotice("New conversation ready. Previous messages have been cleared.");
  }

  async function showMessage() {
    const text = staffInput.trim();
    if (!text || text.length > 5000) return;
    cancelRequest();
    setRevision(createId());
    recognitionRef.current?.abort();
    setIsListening(false);
    const version = requestVersion.current;
    const controller = new AbortController();
    requestRef.current = controller;
    const scenario = selectedScenario;
    setIsProcessing(true); setError(""); setNotice(""); setKeyFeedback(""); setActiveCard(null); setLastReply(null);
    stopAudio();
    const timeout = setTimeout(() => controller.abort(), 22_000);
    let shownCard = createOriginalCard(text);
    let shownSource: "original" | "gemini" = "original";
    let failure = "";
    try {
      const response = await fetch("/api/parse", { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal, body: JSON.stringify({ text, scenario, ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) }) });
      const data = await response.json();
      if (version !== requestVersion.current) return;
      const validated = response.ok && data.source === "gemini" && !data.fallback ? validateGeneratedCard(data.card, text) : null;
      if (validated) { shownCard = validated; shownSource = "gemini"; setVerified(true); setConnectionError(false); }
      else { failure = typeof data.error === "string" ? data.error : "The AI response could not be verified. Your exact message is shown instead."; setVerified(false); }
    } catch {
      if (version !== requestVersion.current) return;
      failure = controller.signal.aborted ? "Processing timed out. Your exact message is shown; you can try again." : "The server could not be reached. Your exact message is shown; check your connection and try again.";
      setVerified(false); setConnectionError(true);
    } finally { clearTimeout(timeout); }
    if (version !== requestVersion.current) return;
    setActiveCard(shownCard); setSource(shownSource); setError(failure);
    appendHistory("staff", text, shownSource);
    setNotice(shownSource === "gemini" ? "Message shown. Gemini organized the original words into readable parts." : "Your complete original message is shown on the customer screen.");
    setIsProcessing(false); requestRef.current = null;
  }

  function toggleListening() {
    setVoiceError(""); setNotice("");
    const recognition = recognitionRef.current;
    if (!recognition) { setVoiceError("Voice input is unavailable in this browser. Type the message instead."); return; }
    if (!window.isSecureContext) { setVoiceError("Voice input needs HTTPS or localhost. You can still type the message."); return; }
    if (isListening) { recognition.stop(); setIsListening(false); return; }
    try { recognition.lang = voiceLanguage; recognition.start(); setIsListening(true); } catch { setIsListening(false); setVoiceError("The microphone could not start. Try again or type the message."); }
  }

  const hasKey = Boolean(apiKey.trim()) || serverConfigured === true;
  const connectionLabel = verified ? "Gemini connected" : apiKey.trim() ? "Session key ready · not verified" : hasKey ? "Gemini key ready · not verified" : connectionError ? "Connection needs checking" : serverConfigured === null ? "Checking connection…" : "Original-text mode";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#staff-input">Skip to message input</a>
      <header className="app-header">
        <div className="brand"><HeartHandshake size={30} strokeWidth={1.7} aria-hidden="true" /><div><span>SignBridge Live</span><small>Clear messages at every counter</small></div></div>
        <div className="header-actions">
          <button className={`connection-button ${verified ? "connected" : ""}`} aria-expanded={showSettings} aria-controls="connection-settings" onClick={() => setShowSettings(value => !value)}><Settings2 size={17} aria-hidden="true" /><span>{connectionLabel}</span></button>
          {sessionId && <a className="button quiet display-link" href={`/display#${sessionId}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden="true" /><span>Open customer screen</span></a>}
          <button className="icon-button" onClick={() => { stopAudio(); setIsMuted(value => !value); if (lastReply) setLastReply({ ...lastReply, status: "shown" }); }} aria-label={isMuted ? "Unmute reply audio" : "Mute reply audio"} aria-pressed={isMuted} title={isMuted ? "Unmute reply audio" : "Mute reply audio"}>{isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
          <button className="button quiet reset-button" onClick={() => clearConversation()}><RotateCcw size={16} aria-hidden="true" /><span>New conversation</span></button>
        </div>
      </header>
      {showSettings && <section className="connection-settings" id="connection-settings" aria-labelledby="connection-title"><div><h2 id="connection-title"><KeyRound size={19} aria-hidden="true" />Connect Gemini</h2><p>{apiKey.trim() ? "A session key is active in this tab." : serverConfigured ? "A server key is configured. You can optionally use a different key for this session." : "Add a Gemini API key to organize messages. Without one, the app displays the complete original text."}</p><p className="privacy-note">Your key stays in memory in this staff tab and is sent only to this app’s server for Gemini requests. It is not saved or shared with the customer display.</p></div><form onSubmit={event => { event.preventDefault(); cancelRequest(); const nextKey = keyDraft.trim(); setApiKey(nextKey); setVerified(false); setConnectionError(false); setError(""); setNotice(""); setKeyFeedback(nextKey ? "Session key applied. Send a message to verify it." : "Session key removed. The app will use a server key if one is configured."); }}><label htmlFor="gemini-key">Gemini API key</label><div className="key-input-row"><input id="gemini-key" type="password" value={keyDraft} onChange={event => { setKeyDraft(event.target.value); setKeyFeedback(""); }} autoComplete="off" spellCheck={false} maxLength={256} placeholder="Paste your API key" /><button className="button primary" type="submit">{keyDraft.trim() ? "Apply key" : "Use server setting"}</button></div><span className="small-note">Applying a key does not verify it. Send a message to confirm the connection.</span>{keyFeedback && <p className="key-feedback" role="status">{keyFeedback}</p>}</form><button className="icon-button close-settings" aria-label="Close connection settings" onClick={() => setShowSettings(false)}><X size={20} /></button></section>}
      <main className="workspace">
        <section className="staff-panel" aria-labelledby="staff-heading">
          <div className="staff-heading"><span className="section-label">Staff view</span><h1 id="staff-heading">Start a conversation</h1><p>Type or speak your message. The customer can read it and reply.</p></div>
          <fieldset className="scenario-field"><legend>Where are you helping?</legend><div className="scenario-options">{settings.map(id => <button type="button" key={id} aria-pressed={selectedScenario === id} onClick={() => { if (id !== selectedScenario) clearConversation(id); }}>{SCENARIOS[id].name}</button>)}</div></fieldset>
          <form className="staff-message-form" onSubmit={event => { event.preventDefault(); void showMessage(); }}>
            <div className="input-label-row"><label htmlFor="staff-input">Your message to the customer</label><span>{staffInput.length.toLocaleString()} / 5,000</span></div>
            <textarea id="staff-input" ref={inputRef} rows={6} value={staffInput} onChange={event => setStaffInput(event.target.value)} maxLength={5000} placeholder="For example: Your total is RM 35.50. Please collect your receipt at Counter 2." aria-describedby="message-help" />
            <p className="small-note" id="message-help">Check names, numbers, and voice transcripts before sharing.</p>
            <div className="voice-input-row"><button type="button" className={`button voice-button ${isListening ? "listening" : ""}`} onClick={toggleListening} disabled={recognitionSupported === false || isProcessing} aria-pressed={isListening}>{isListening ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}{isListening ? "Stop listening" : "Use microphone"}</button><div className="voice-language"><label htmlFor="voice-language">Voice language</label><select id="voice-language" value={voiceLanguage} onChange={event => setVoiceLanguage(event.target.value)} disabled={isListening}>{voiceLanguages.map(language => <option key={language.value} value={language.value}>{language.label}</option>)}</select></div></div>
            {recognitionSupported === false && <p className="small-note">Voice input is not available in this browser. Text input works normally.</p>}
            {isListening && <p className="listening-message" role="status">Listening… Speak clearly, then check the transcript before sending.</p>}
            {voiceError && <p className="inline-error" role="alert">{voiceError}</p>}
            <button type="submit" className="button primary send-message" disabled={isProcessing || isListening || !staffInput.trim()}>{isProcessing ? <><span className="loading-indicator" aria-hidden="true" />Preparing message…</> : <>Show message<ArrowRight size={20} aria-hidden="true" /></>}</button>
          </form>
          <div className="message-feedback" aria-live="polite"><p>{notice}</p></div>
          {error && <div className="processing-warning" role="alert"><strong>Original message shown</strong><p>{error}</p><div><button className="text-button" onClick={() => setShowSettings(true)}>Connection settings</button><button className="text-button" disabled={isProcessing || !staffInput.trim()} onClick={() => void showMessage()}>Try again</button></div></div>}
          {activeCard && <a className="mobile-customer-link" href="#customer-workspace">View customer message and replies <ArrowRight size={16} aria-hidden="true" /></a>}
          {lastReply && <aside className="staff-reply" aria-live="polite"><span>Customer reply</span><p dir="auto">{lastReply.text}</p><small>{replyStatus[lastReply.status]}</small></aside>}
          <details className="sample-messages"><summary>Try an example <ChevronDown size={16} aria-hidden="true" /></summary><p>Sample text only. Choose one, check it, then press “Show message”.</p><div>{currentScenario.staffSamples.map(sample => <button key={sample.label} type="button" onClick={() => { setStaffInput(sample.text); setNotice("Example loaded. Check the message before sharing it."); inputRef.current?.focus(); }}><span>{sample.label}</span><small>{sample.text}</small></button>)}</div></details>
          <details className="exchange-history"><summary>Conversation <span>{history.length} {history.length === 1 ? "message" : "messages"}</span></summary>{history.length ? <div className="history-list" ref={logRef}>{history.map(entry => <div className={`history-entry history-${entry.speaker}`} key={entry.id}><div><strong>{entry.speaker === "staff" ? "Staff" : "Customer"}</strong><time>{entry.timestamp}</time></div><p dir="auto">{entry.text}</p>{entry.source && <small>{entry.source === "gemini" ? "Organized with Gemini" : "Original text · AI not used"}</small>}</div>)}</div> : <p className="small-note">No messages yet. Your conversation starts when you share a message.</p>}<p className="small-note">Up to 100 recent messages, kept only while this page is open. Start a new conversation to clear them.</p></details>
          <p className="session-note"><Check size={15} aria-hidden="true" />No recording or conversation is saved by this app.</p>
        </section>
        <div className="customer-workspace" id="customer-workspace"><CustomerPanel state={displayState} onReply={text => speakReply(text)} onReplay={() => { if (lastReply && !isMuted) speakReply(lastReply.text, false); }} /></div>
      </main>
    </div>
  );
}
