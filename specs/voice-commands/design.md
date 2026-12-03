# Voice Commands Design Document

## Overview

Three parts: **speech** (a wrapper around the browser's `SpeechRecognition`, restarted when Safari stops on a pause), the **Talk_Bar** element (pointer gestures: hold, slide left to cancel, swipe right to hand the words to walk-in), and the **command tracker** (send, follow status by Realtime + polling every 5 s, dismiss). The web never writes orders for a voice command: it inserts a `voice_commands` row, and the Assistant does the rest (spec v3 E2). The pure parts are coco's `lib/voice.ts`, `lib/speech.ts`, `lib/commandTracker.ts` and `lib/resultText.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  bar["&lt;bpb-talk-bar&gt;"] --> speech[speech.listen]
  bar -->|release| store[voiceStore]
  bar -->|swipe right| win((window: bpb:walk-in-name))
  typed["&lt;bpb-typed-command&gt;"] --> store
  store --> tracker[commandTracker]
  tracker --> backend[shared/backend voice_commands]
  backend -->|insert / select own / update dismissed / realtime| DB[(Supabase)]
  backend -->|demo| fake[demo Assistant: parseDemo]
  results["&lt;bpb-voice-results&gt;"] --> store
  results -->|bpb:order-changed| win
```

## Components and Interfaces

```typescript
interface VoiceRepo {
  send(transcript: string, date: string): Promise<VoiceCommand>;   // insert into voice_commands
  get(ids: string[]): Promise<VoiceCommand[]>;
  dismiss(id: string): Promise<boolean>;                            // false when no longer queued
  subscribe(onChange: (c: VoiceCommand) => void): () => void;       // Realtime UPDATE on voice_commands
}
```

- `releaseOutcome(heldMs, slid, transcript) → 'send' | 'cancelled' | 'hint'`, `viewOf(tracked, now)`, `applyUpdate(tracked, row, now)` (never backwards).
- `<bpb-talk-bar>`: `pointerdown` starts `listen()`, `pointermove` tracks slide left (80 px) and swipe right (80 px, only on the move that crosses), `pointerup` stops and decides.
- The backend facade gains `voiceCommands` (Supabase table + Realtime; demo: the local stand-in Assistant over the demo DB).
- Voice_Enabled = `speechCtor() && (demo || config.voice === '1')`.

## Data Models

```typescript
type CommandStatus = 'queued' | 'processing' | 'done' | 'failed' | 'dismissed';
interface VoiceCommand { id: string; transcript: string; delivery_date: string; status: CommandStatus; result: CommandResult | null }
interface CommandResult { op?: 'add'|'reduce'|'set'|'cancel'|'delete'; order_id?: string; customer_name?: string; quantity?: number; delta?: number; error?: string; detail?: string; candidates?: string[] }
```

Contract: `voice_commands` table with RLS (insert `transcript`, `delivery_date`; select own; update to `dismissed` while queued). Unchanged.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Mic denied | `not-allowed` / `service-not-allowed` | Typed command field |
| Speech failed | Other recognition error | Toast |
| Send failed | Insert fails | ⚠ "Couldn't send. Say it again." |
| Assistant offline | Queued > 30 s | "Assistant hasn't picked it up" + Drop |

## Testing Strategy

- **Unit (ported):** releaseOutcome, viewOf, applyUpdate, swipedToName, tracker send/refresh/dismiss, resultText, speech restart and stop timeout with a fake recogniser.
- **E2E (demo, fake `SpeechRecognition` injected with `page.addInitScript`):** W1 add by voice, W16 release sends and slide cancels, W17 denied → typed field, result bar ✓ and fade.
