# SignBridge Live

SignBridge Live is a two-way counter communication tool for deaf and hard-of-hearing customers. It helps staff share clear instructions and lets customers respond in a way that is visible, readable, and optionally audible.

## 1. Description of the Problem Statement

Many everyday interactions happen at service counters: clinics, banks, food stalls, government offices, and shops. Staff often communicate by speaking quickly, pointing, or repeating the same sentence. For a deaf or hard-of-hearing customer, this can make important information inaccessible or easy to misunderstand.

The details that get lost are often the details that matter most: prices, medicine instructions, waiting times, queue numbers, allergens, locations, and warnings. Asking staff to write everything down can be slow, inconsistent, or difficult to read. The customer also needs a practical way to reply, ask for repetition, or communicate an allergy or other need.

This project addresses the gap between a spoken counter interaction and a clear, two-way written conversation. It matters because a small misunderstanding at a counter can create stress, delay service, or cause a safety problem. The solution is designed for short, real-world interactions where clarity and trust are more important than a polished AI summary.

## 2. Description of the Solution and Key Features

The staff member types a message or uses microphone input. The customer sees the message in a high-contrast customer panel and can choose a quick reply or write a custom reply. Replies remain visible and can also be read aloud by the browser.

When Gemini is connected, the server asks Gemini to organize the staff message into readable parts. The app then validates the response against the original text before showing it. If Gemini changes a number, drops a warning, reorders instructions, invents a detail, times out, or fails, the app shows the complete original wording instead.

### Key Feature 1 — Verified Gemini message organization

Judges should test messages containing prices, dosages, waiting times, counters, negations, questions, and allergens. Gemini can improve readability, but every original word must remain in order. The validation layer rejects unsafe or invented content. The customer view also keeps the original staff message available.

### Key Feature 2 — Two-way accessible counter conversation

Judges should test quick replies, custom replies, mute, replay, and the separate customer screen. Staff can open a synchronized customer window for a second monitor. Messages, replies, mute state, and resets are synchronized in the same browser session. The customer can continue using the app when speech synthesis is unavailable because the reply is always shown as text.

### Technologies

- Next.js and React with TypeScript
- Google Gemini API through the official `@google/genai` SDK
- Google AI Studio for Gemini API key and project setup
- Browser Web Speech APIs for microphone input and optional speech output
- `BroadcastChannel` for the synchronized customer display
- Node.js API route with input validation, timeouts, response validation, and rate limits

## 3. Uniqueness of the Solution

The creative approach is to make AI optional and accountable. Many AI interfaces assume the generated answer is correct. SignBridge Live treats the staff’s original message as authoritative and uses Gemini only to improve its layout. A generated card is accepted only when it can be reconstructed from the original wording. Otherwise, the safe original message is shown immediately.

The interaction is also designed around both sides of the counter. The staff member gets voice and text input; the customer gets a readable message, quick replies, custom replies, and optional audio. This makes the product useful even when the AI, microphone, or speech voice is unavailable.

## 4. Quick Start

Requires Node.js 22+ and npm.

```bash
npm install
npm run dev
```

Open the local URL shown by Next.js.

Gemini is optional. To enable it, either:

1. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`, or
2. Open **Connect Gemini** in the app and enter a key for the current session.

The app works in original-text mode without a key.

## 5. Suggested Judge Demo

1. Choose **Clinic**, **Hawker**, or **Bank**.
2. Enter a message containing a number, price, warning, or waiting time.
3. Select **Show message** and inspect the customer view.
4. Try a quick reply and a custom reply.
5. Open the separate customer screen if a second monitor is available.
6. Turn Gemini off or use an unavailable key to demonstrate the safe original-text fallback.

Useful examples:

```text
Take 3 tablets once daily for 2 days. Do not take another dose today.
```

```text
Please wait 45 minutes at Counter 9. Do not join the queue at Counter 2.
```

```text
This curry mee contains prawns and peanuts. We cannot remove them.
```

## 6. Verification

Run the project checks before submission:

```bash
npm run typecheck
npm test
npm run build
```

The automated suite covers original-word preservation, card safety, API fallback and rate limits, customer display synchronization, speech playback states, and malformed Gemini responses.

## 7. Privacy and Limitations

- Gemini organizes wording; it does not translate sign language or provide medical or financial advice.
- Voice input depends on browser speech-recognition support and microphone permission.
- Audible replies depend on browser and operating-system speech voices.
- Conversations and session keys stay in memory in the staff tab. They are not saved to a database or local storage.
- Do not commit `.env.local` or put an API key in a `NEXT_PUBLIC_` variable.
