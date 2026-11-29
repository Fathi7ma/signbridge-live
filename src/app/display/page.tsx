"use client";

import { useEffect, useRef, useState } from "react";
import { HeartHandshake } from "lucide-react";
import { CustomerPanel } from "@/components/customer-panel";
import { emptyDisplay, isDisplaySessionId, isStaffDisplayMessage, type CustomerDisplayMessage, type DisplayState } from "@/lib/display";

const HEARTBEAT_INTERVAL = 3000;
const CONNECTION_TIMEOUT = 10_000;
const WAITING_MESSAGE = "Waiting for the staff screen. Keep both windows open in the same browser.";

export default function CustomerDisplay() {
  const [state, setState] = useState<DisplayState>(emptyDisplay);
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState("Connecting to the staff screen…");
  const channelRef = useRef<BroadcastChannel | null>(null);
  const receivedRef = useRef<{ state: DisplayState; receivedAt: number } | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    const clearDisplay = (notice: string) => {
      receivedRef.current = null;
      setState(emptyDisplay);
      setConnected(false);
      setMessage(notice);
    };

    const closeChannel = () => {
      if (interval !== null) clearInterval(interval);
      interval = null;
      const channel = channelRef.current;
      channelRef.current = null;
      if (channel) {
        channel.onmessage = null;
        channel.onmessageerror = null;
        channel.close();
      }
      receivedRef.current = null;
    };

    const ping = () => {
      const channel = channelRef.current;
      if (!channel) return;
      const snapshot = receivedRef.current;
      if (snapshot && Date.now() - snapshot.receivedAt >= CONNECTION_TIMEOUT) clearDisplay(WAITING_MESSAGE);
      try {
        channel.postMessage({ type: "ready" } satisfies CustomerDisplayMessage);
      } catch {
        closeChannel();
        clearDisplay("The customer screen connection could not be opened. Ask staff to reopen it in the same browser.");
      }
    };

    const connect = () => {
      closeChannel();
      clearDisplay("Connecting to the staff screen…");
      const session = window.location.hash.slice(1);
      if (!isDisplaySessionId(session)) {
        clearDisplay("Open this display using “Open customer screen” on the staff page in the same browser.");
        return;
      }
      if (!("BroadcastChannel" in window)) {
        clearDisplay("This browser cannot connect a separate customer screen. Ask staff to use the customer panel on the staff page.");
        return;
      }
      let channel: BroadcastChannel;
      try {
        channel = new BroadcastChannel(`signbridge-${session}`);
      } catch {
        clearDisplay("The customer screen connection is unavailable. Ask staff to use the customer panel on the staff page.");
        return;
      }
      channelRef.current = channel;
      const startedAt = Date.now();
      channel.onmessage = event => {
        if (channelRef.current !== channel || !isStaffDisplayMessage(event.data)) return;
        if (event.data.type === "closed") {
          closeChannel();
          clearDisplay("The staff screen was closed or reloaded. Ask staff to open a new customer screen before continuing.");
          return;
        }
        receivedRef.current = { state: event.data.state, receivedAt: Date.now() };
        setState(event.data.state);
        setConnected(true);
      };
      channel.onmessageerror = () => {
        if (channelRef.current !== channel) return;
        clearDisplay("The connection was interrupted. Waiting for the staff screen to reconnect…");
        ping();
      };
      interval = setInterval(() => {
        if (!receivedRef.current && Date.now() - startedAt >= CONNECTION_TIMEOUT) setMessage(WAITING_MESSAGE);
        ping();
      }, HEARTBEAT_INTERVAL);
      ping();
    };

    const resume = () => { if (!channelRef.current) connect(); else ping(); };
    const checkVisibleConnection = () => { if (document.visibilityState === "visible") ping(); };
    const suspend = () => {
      closeChannel();
      clearDisplay(WAITING_MESSAGE);
    };
    connect();
    window.addEventListener("hashchange", connect);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", ping);
    document.addEventListener("visibilitychange", checkVisibleConnection);
    return () => {
      window.removeEventListener("hashchange", connect);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", ping);
      document.removeEventListener("visibilitychange", checkVisibleConnection);
      closeChannel();
    };
  }, []);

  const send = (type: "reply" | "replay", text?: string) => {
    const snapshot = receivedRef.current;
    const channel = channelRef.current;
    if (!snapshot || !channel || Date.now() - snapshot.receivedAt >= CONNECTION_TIMEOUT) {
      receivedRef.current = null;
      setState(emptyDisplay);
      setConnected(false);
      setMessage(WAITING_MESSAGE);
      return;
    }
    const current = snapshot.state;
    if (!current.card || current.processing || current.revision !== state.revision
      || current.scenario !== state.scenario) return;
    let outgoing: CustomerDisplayMessage;
    if (type === "reply") {
      const reply = text?.trim();
      if (!reply || reply.length > 500) return;
      outgoing = { type, text: reply, scenario: current.scenario, revision: current.revision };
    } else {
      if (!current.lastReply || current.muted) return;
      outgoing = { type, scenario: current.scenario, revision: current.revision };
    }
    try {
      channel.postMessage(outgoing);
    } catch {
      receivedRef.current = null;
      setState(emptyDisplay);
      setConnected(false);
      setMessage(WAITING_MESSAGE);
    }
  };

  return (
    <div className="display-page">
      <a className="skip-link" href="#customer-display">Skip to customer conversation</a>
      <header className="display-header">
        <a href="/" aria-label="SignBridge staff page"><HeartHandshake size={25} aria-hidden="true" />SignBridge Live</a>
        <span>{connected ? "Connected to staff" : "Not connected"}</span>
      </header>
      {!connected && <p className="display-connection" role="status">{message}</p>}
      <main id="customer-display" tabIndex={-1} aria-label="Customer conversation">
        <CustomerPanel key={state.revision} state={state} disconnected={!connected} onReply={text => send("reply", text)} onReplay={() => send("replay")} />
      </main>
    </div>
  );
}
