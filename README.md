# SignBridge Live

SignBridge Live is a two-way counter communication tool for deaf and hard-of-hearing customers.

It gives staff a clear way to share instructions and gives customers quick, visible ways to respond.

## What to evaluate

### 1. Clear staff messages

Staff can type a message or use the microphone. With Gemini connected, the app organizes the message into readable steps and can highlight one important detail.

The app verifies the AI response against the original message. It rejects changed numbers, missing warnings, reordered instructions, and invented details.

If Gemini is unavailable, the customer still sees the complete original message. The app never invents a price, dosage, waiting time, or counter number.

### 2. Customer replies

The customer can:

- Choose a quick reply.
- Write a custom reply.
- Hear the reply read aloud when browser speech is available.
- Mute or replay the audio.

Reply text remains visible even when audio is unavailable.

### 3. Separate customer screen

Select **Open customer screen** to open a second display window. Keep both windows in the same browser profile and on the same computer. Messages, replies, mute state, and resets stay synchronized.

## Quick start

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

## Suggested demo

1. Choose **Clinic**, **Hawker**, or **Bank**.
2. Enter a message containing a number, price, warning, or waiting time.
3. Select **Show message** and read the customer view.
4. Try a quick reply and a custom reply.
5. Open the separate customer screen if a second monitor is available.
6. Turn Gemini off or use an unavailable key to show the safe original-text fallback.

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

## Verification

Run the project checks before submission:

```bash
npm run typecheck
npm test
npm run build
```

The automated suite covers card safety, original-word preservation, API fallback and rate limits, customer display synchronization, speech playback states, and malformed Gemini responses.

## Important notes

- Gemini organizes wording; it does not translate sign language or provide medical or financial advice.
- Voice input depends on browser speech-recognition support and microphone permission.
- Audible replies depend on browser and operating-system speech voices.
- Conversations and session keys stay in memory in the staff tab. They are not saved to a database or local storage.
- Do not commit `.env.local` or put an API key in a `NEXT_PUBLIC_` variable.
