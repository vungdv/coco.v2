# Voice Commands Design Document

## Overview

Three parts: **speech** (a wrapper around the browser's `SpeechRecognition` with `lang = 'vi-VN'`, restarted when Safari stops on a pause), the **Talk_Bar** element (pointer gestures: hold, slide left to cancel, swipe right to hand the words to walk-in), and the **command tracker** (send, follow status by Realtime + a Status_Check every `POLL_MS`, dismiss). The web never writes orders for a voice command: it inserts a `voice_commands` row, and the Assistant does the rest (spec v3 E2). The pure parts are coco's `lib/voice.ts`, `lib/speech.ts`, `lib/commandTracker.ts` and `lib/resultText.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  bar["&lt;bpb-talk-bar&gt;"] --> speech[shared/speech listen]
  bar -->|release| store[voiceStore]
  bar -->|swipe right| win((window: bpb:walk-in-name))
  typed["&lt;bpb-typed-command&gt;"] --> store
  store --> tracker[commandTracker]
  tracker --> backend[shared/backend voice_commands]
  backend -->|insert / select own / update dismissed / realtime| DB[(Supabase)]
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

- `releaseOutcome(heldMs, slid, transcript) → 'send' | 'cancelled' | 'hint'` (`hint` below `MIN_HOLD_MS` or with no words), `viewOf(tracked, now)` (unclaimed after `UNCLAIMED_MS`, done entries fade after `DONE_VISIBLE_MS`), `applyUpdate(tracked, row, now)` (never backwards: `queued` < `processing` < `done` | `failed`).
- `<bpb-talk-bar>`: `pointerdown` starts `listen(Ctor, events)` from `shared/speech` and a `MAX_HOLD_MS` timer that releases the hold (R1.7), `pointermove` tracks slide left past `SWIPE_PX` and swipe right past `SWIPE_PX` (only on the move that crosses), `pointerup` stops and decides.
- The backend facade gains `voiceCommands` (Supabase table + Realtime). In e2e, a stand-in plays the Assistant through its own RPCs on Supabase Local (`e2e/support/assistant.js`).
- Voice_Enabled = `speechCtor() && config.voice === '1'`.

## Data Models

```typescript
type CommandStatus = 'queued' | 'processing' | 'done' | 'failed' | 'dismissed';
interface VoiceCommand { id: string; transcript: string; delivery_date: string; status: CommandStatus; result: CommandResult | null }
interface CommandResult { op?: 'add'|'reduce'|'set'|'cancel'|'delete'; order_id?: string; customer_name?: string; quantity?: number; delta?: number; error?: string; detail?: string; candidates?: string[] }
```

Statuses map to the requirements' words: `queued` = waiting for the Assistant, `processing` = being worked on, `done`, `failed`, `dismissed` = dropped by the chef.

## Contracts

| Use | Contract |
|---|---|
| Send (R1.4, R2.2) | insert into `voice_commands` `{transcript, delivery_date}` (RLS: insert own) |
| Status_Check (R3.7) | select own `voice_commands` rows by id (RLS: select own) |
| Drop (R3.3) | update `status` to `dismissed` where it is still `queued` (RLS); no row updated → no longer queued |
| Live progress | Realtime `postgres_changes` UPDATE on `voice_commands` |
| Voice_Enabled (R1.1) | `speechCtor() && config.voice === '1'` |
| Order changed (R3.6) | DOM event `bpb:order-changed {orderId}` on `window` |
| Name to walk-in | DOM event `bpb:walk-in-name {heard, date}` on `window` |
| Mic denied (R2.1) | `SpeechRecognition` error `not-allowed` or `service-not-allowed` |

The table and its RLS are unchanged (owned by coco).

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Min_Hold | 400 ms | 1.4, 1.5 | Longer than a tap, shorter than any word (E4); coco | `MIN_HOLD_MS` |
| Swipe_Threshold | 80 px | 1.6 (and walk-in 1.1) | Clearly deliberate on a full-width bar (W16); coco | `SWIPE_PX` |
| Hold_Limit | 15 s | 1.7 | Longer than any command; frees the microphone; coco | `MAX_HOLD_MS` |
| Pickup_Timeout | 30 s | 3.2 | Longer than the Assistant's usual pick-up (E10) | `UNCLAIMED_MS` |
| Success_Time | 5 s | 3.4 | Same as the row result bar | `DONE_VISIBLE_MS` |
| Status_Check interval | 5 s | 3.7 | Catches a missed Realtime change within one breath | `POLL_MS` |
| Screen tick | 500 ms | 3.2, 3.4 | Fine enough that unclaimed and fading show on time; cheap; coco | `TICK_MS` |
| Results shown | 2 | 3.1 | Results stay a strip above the talk bar, not a list; coco | `MAX_RESULTS` |
| Stop timeout | 2 s | 1.4 | Some browsers never end a stopped recognition; keep what was heard | `STOP_TIMEOUT_MS` (in `shared/speech`) |

The others are in `voice-commands/domain/voice`. The 500-character transcript limit is a rule of the data model; its constant is `MAX_TRANSCRIPT`.

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 1.3 | How to send, cancel, type | `voice.releaseToSend` | Release to send · slide left to cancel · swipe right to type the number |
| 1.5 | Hold while speaking | `voice.hintHold` | Hold the button while you speak |
| 2.3 | Speech not recognised | `voice.speechFailed` | Couldn't recognise speech. Try again. |
| 3.1 | Being sent / worked on | `voice.sending`, `voice.processing` | Sending… · Assistant is working… |
| 3.2 | Not picked up | `voice.unclaimed` | Assistant hasn't picked it up |
| 3.4 | Done | `voice.total`, `voice.from`, `voice.cancelled`, `voice.deleted` | {name} = {quantity} portions · was {before} · Cancelled {name}'s order · Deleted {name}'s order |
| 3.5 | Failed reasons | `voice.err.*` | Didn't understand the command · No order found for “{name}” · “{name}” matches {count} customers · No open order to change |
| — | Send failed | `voice.sendFailed` | Couldn't send. Say it again. |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Mic denied | `not-allowed` / `service-not-allowed` | Typed command field |
| Speech failed | Other recognition error | Toast |
| Send failed | Insert fails | ⚠ `voice.sendFailed` |
| Assistant offline | Queued past `UNCLAIMED_MS` | `voice.unclaimed` + Drop |

## Testing Strategy

- **Unit (ported):** releaseOutcome, viewOf, applyUpdate, swipedToName, tracker send/refresh/dismiss, resultText, speech restart and stop timeout with a fake recogniser.
- **E2E (Supabase Local with `voice: "1"`, fake `SpeechRecognition` injected with `page.addInitScript`):** W1 add by voice, W16 release sends and slide cancels, W17 denied → typed field, result bar ✓ and fade.
