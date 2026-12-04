# Voice commands: design

## Overview

Three parts: **speech** (a wrapper around the browser's `SpeechRecognition` with `lang = 'vi-VN'`, restarted when Safari stops on a pause), the **Talk_Bar** element (pointer gestures: hold, slide left to cancel, swipe right to hand the words to walk-in), and the **command tracker** (send, follow status by Realtime + a Status_Check every `POLL_MS`, dismiss). The web never writes orders for a voice command: it inserts a `voice_commands` row, and the Assistant does the rest (spec v3 E2). The pure parts are coco's `lib/voice.ts`, `lib/speech.ts`, `lib/commandTracker.ts` and `lib/resultText.ts`, moved unchanged.

## Architecture (C4 component level)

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
- `<bpb-talk-bar>`: `pointerdown` starts `listen(Ctor, events)` from `shared/speech` and a `MAX_HOLD_MS` timer that releases the hold (1.7), `pointermove` tracks slide left past `SWIPE_PX` (1.6) and swipe right past `SWIPE_PX`, only on the move that crosses it: with words shown, it stops listening and sends `bpb:walk-in-name` (5.1); with none, it keeps listening (5.2). `pointerup` stops and decides.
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
| Send (1.4, 2.2) | insert into `voice_commands` `{transcript, delivery_date}` (RLS: insert own) |
| Status_Check (3.7) | select own `voice_commands` rows by id (RLS: select own) |
| Drop (3.3) | update `status` to `dismissed` where it is still `queued` (RLS); no row updated → no longer queued |
| Live progress | Realtime `postgres_changes` UPDATE on `voice_commands` |
| Voice_Enabled (1.1) | `speechCtor() && config.voice === '1'` |
| Order changed (3.6) | DOM event `bpb:order-changed {orderId}` on `window` |
| Name to walk-in (5.1) | DOM event `bpb:walk-in-name {heard, date}` on `window` |
| Mic denied (2.1) | `SpeechRecognition` error `not-allowed` or `service-not-allowed` |

The table and its RLS are unchanged (owned by coco).

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Min_Hold | 400 ms | 1.4, 1.5 | Longer than a tap, shorter than any word (E4); coco | `MIN_HOLD_MS` |
| Swipe_Threshold | 80 px | 1.6, 5.1 | Clearly deliberate on a full-width bar (W16); coco | `SWIPE_PX` |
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

Unit tests are ported from coco. E2E runs on Supabase Local with `voice: "1"`, a fake `SpeechRecognition` injected with `page.addInitScript`, and the stand-in Assistant.

| Level | Given / When / Then | Verifies |
|---|---|---|
| Unit `releaseOutcome` | Given a hold just under and at `MIN_HOLD_MS`, with and without words, or slid left, then hint, send or cancelled | 1.4, 1.5, 1.6 |
| Unit `swipedToName` | Given a move that crosses `SWIPE_PX` to the right, then it counts once; reaching it, going left or resting past it does not | 5.1 (the threshold only) |
| Unit `viewOf` | Queued past `UNCLAIMED_MS` shows unclaimed; done entries fade after `DONE_VISIBLE_MS` | 3.2, 3.4 |
| Unit `applyUpdate` | Late or repeated changes never move progress backwards | 3.8 |
| Unit `commandTracker` | Send, refresh and dismiss | 1.4, 3.3, 3.7 |
| Unit `resultText` | Each result and error has its text | 3.4, 3.5 |
| Unit `speech` | The recogniser restarts after a pause and stops within `STOP_TIMEOUT_MS` | 1.2 |
| Unit `speech` | Given a recognition error other than a refused microphone, then it reports failed | 2.3 (the report, not the Toast) |
| E2E | Hold, say an add command, release: the order changes and ✓ shows, then fades (W1) | 1.4, 3.1, 3.4 |
| E2E | Release sends; slide left cancels (W16) | 1.4, 1.6 |
| E2E | Given a denied microphone, then the typed field replaces the Talk_Bar (W17) | 2.1, 2.2 |
| E2E (walk-in suite) | Say a name and swipe right: walk-in's form opens with that name | 5.1 |
| E2E (walk-in suite) | Swipe right before any words: the bubble stays and no form opens | 5.2 |
| Unit (app-shell `config`) | Voice is off unless the deployment sets `"1"` | 1.1 |

**No test yet:** 1.3, 1.7, 1.8, 3.6; the Toast of 2.3; that 5.1 sends nothing to the Assistant.
