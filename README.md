# SignBridge Live

A two-way counter communication prototype for deaf and hard-of-hearing customers.

## Run locally

Requires Node.js 22 or later and npm.

1. Run `npm install` (install dependencies, rather than copying node_modules from another computer).
2. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`, or enter a key under Connection settings in the app. The model defaults to `gemini-2.5-flash`; `GEMINI_MODEL` can override it.
3. Run `npm run dev` and open the local URL printed by Next.js.
4. Run `npm run typecheck`, `npm test`, and `npm run build` before a demo. Run `npm start` to serve a successful production build.

The app uses system fonts. Builds do not need to download Google Fonts.

## Two core features

- Staff speech or text becomes a readable customer message. With Gemini connected, the message is organized into parts and a key detail can be highlighted. Every original word must be preserved in order. Changed quantities, missing warnings, invented details in the steps, and key values not quoted from the source are rejected.
- The customer chooses a quick reply or writes their own. It is shown in the conversation and read aloud when browser speech synthesis is available and unmuted. Playback status reflects speech events; a failed playback remains visible as text.

AI topic labels and language detection can still be imperfect. The full original wording is always available. This is a communication tool, not a source of medical or financial advice. It does not translate or interpret sign language.

## A real customer window

Choose **Open customer screen**, then move that window to a second monitor. Both windows must stay open in the same browser profile and on the same origin. Messages, replies, mute state, and resets are synchronized in memory through a session-specific BroadcastChannel. No API key is shared with the customer window. This is not cross-device pairing. Browsers without BroadcastChannel can use the combined page.

## Honest offline behavior

Without a key, or when a request times out or fails validation, the complete original message is shown with **AI not used**. The app never substitutes sample dosages, waiting times, prices, or counters. A configured key is labelled **not verified** until a real Gemini request succeeds. Connection setup is not a successful AI test.

Examples populate the input only; they do not create fictional conversation history or send anything automatically. New conversation clears the input, output, reply, and history and cancels pending work. Switching counter settings also starts a fresh conversation.

## Browser features and privacy

Voice input depends on the browser's speech-recognition support, microphone permission, a secure context, and potentially the browser's online speech service. A transcript is editable and is not sent to Gemini until staff choose Show message. Text input remains available. Audible replies depend on browser/OS voices and output settings.

Conversations and a key entered in the UI are kept only in the staff tab's memory, not localStorage or a database. The app does not record or save audio. Submitted text is sent to this app's server and, when a key is configured, to Google's Gemini service. Provider retention and browser speech-service processing are outside this app. Do not put API keys in NEXT_PUBLIC variables or commit .env.local. The server does not log provider errors or message bodies.

POST requests require JSON, have input bounds and an 18-second AI deadline, and are limited to 20 AI requests per client per minute and 100 per instance per minute. These in-memory limits are suitable for a small demo; a public multi-instance deployment needs a shared rate limiter, trustworthy proxy configuration, and appropriate access controls before exposing a paid server key.

## Demo checklist

- Connect a valid Gemini key and send a new, unscripted message. Confirm **Gemini connected** and **Organized with Gemini**.
- Try a price, a different dosage, a negation, an allergy warning, a queue number, and a different waiting time. Check all original words survive.
- Try a quick reply, a custom reply, mute, replay, and the separate customer window.
- Switch settings and clear the conversation during a pending request; old output must not return.
- Check phone width and keyboard navigation. Verify microphone capture and audible replies on the actual demo device.
