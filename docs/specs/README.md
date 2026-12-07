# Bếp Phương Bắc: product map

The big picture of Bếp Phương Bắc's kitchen app: why it exists, who uses it, how an order moves through the day, and which capability does what. It is written as [WRITING-RULES.md §2.1](../WRITING-RULES.md) says.

This is the product view. The architecture view (constraints, system context, quality requirements, risks and decisions, in arc42 order) is in [docs/architecture/](../architecture/README.md).

## Vision

For **the chef of Bếp Phương Bắc**, who takes pre-orders on Zalo and orders at the counter while cooking, **the Bếp Phương Bắc app** is **the kitchen's order list on a phone** that **brings every order of the day into one place and lets the staff change and deliver them with one hand**. Unlike following Zalo chats by hand, **an AI assistant reads the pre-orders from Zalo and adds or updates them by itself**, so the chef never stops cooking to type one.

## Goals

| # | Goal | How we know |
|---|---|---|
| 1 | Every pre-order sent on Zalo reaches the day's list without the chef. | The chef types no Zalo pre-order or Zalo note by hand. |
| 2 | An order taken at the counter is on the list as soon as it is taken. | One name and one number of portions, with no wait for the AI assistant. |
| 3 | The chef changes any order in a few seconds, with one hand. | Slide, say or tap, on any screen, with one hand ([Q-UX-1](../architecture/quality/interaction.md)). |
| 4 | Every order is cooked and delivered correctly, and no order is delivered twice. | Every phone shows the same list ([Q-REL-4](../architecture/quality/reliability.md)), and a change sent twice counts once ([Q-REL-2](../architecture/quality/reliability.md)). |

## Actors and channels

| Who or what | Role |
|---|---|
| Customer | Sends pre-orders and notes on Zalo, or orders in person at the counter. |
| Chef | Cooks the day's orders, takes counter orders, and changes orders on screen or by voice. |
| Waiter | Takes orders at the counter, like the chef. |
| Helper | Delivers orders and ticks them off. |
| Owner | Runs the app, checks that it works, and invites staff. |
| Zalo | The chat app where customers send pre-orders and notes. |
| AI assistant | Reads Zalo messages and adds or updates pre-orders with no help from the chef. It also turns the chef's spoken commands into order changes. It runs outside this repo. |

## Product flow

How an order reaches the list, and how it leaves the kitchen. Rounded yellow boxes are people. Grey dashed boxes run outside this repo. Blue boxes are built here, and each names its capability; the dark blue box is the day's order list that every path leads to.

```mermaid
flowchart LR
  customer([Customer])
  counter([Chef or waiter<br/>at the counter])
  chef([Chef])
  helper([Helper])

  subgraph outsideBox ["Outside this repo"]
    zalo["Zalo chat"]
    ai["AI assistant"]
  end

  subgraph hereBox ["The app, built here"]
    walkin["Take a counter order<br/><small>walk-in</small>"]
    voice["Say a command<br/><small>voice-commands</small>"]
    rowcmd["Change an order on screen<br/><small>row-commands</small>"]
    notes["Add a note by voice<br/><small>order-notes</small>"]
    list["<b>Day's order list</b><br/><small>orders</small>"]
  end

  customer -->|pre-order or note| zalo
  zalo -->|read automatically| ai
  ai -->|adds or updates the order| list
  customer -->|orders in person| counter
  counter -->|name and portions| walkin
  walkin --> list
  chef -->|e.g. Lê Hương, 4 suất| voice
  voice -->|command| ai
  chef -->|slide a row| rowcmd
  rowcmd --> list
  chef -->|record a note| notes
  notes --> list
  list -->|what to cook and deliver| helper
  helper -.->|ticks delivered| list

  classDef person fill:#fff4d6,stroke:#c98a00,color:#3d2a00
  classDef here fill:#e3f0ff,stroke:#2f6fcf,color:#0b2a5c
  classDef key fill:#2f6fcf,stroke:#163d7a,stroke-width:3px,color:#ffffff
  classDef outside fill:#f3f3f3,stroke:#888888,stroke-dasharray:5 5,color:#333333
  classDef hereGroup fill:none,stroke:#2f6fcf
  classDef outsideGroup fill:none,stroke:#999999,stroke-dasharray:5 5
  class customer,counter,chef,helper person
  class walkin,voice,rowcmd,notes here
  class list key
  class zalo,ai outside
  class hereBox hereGroup
  class outsideBox outsideGroup

  click list "orders/1.requirements.md"
  click walkin "walk-in/1.requirements.md"
  click voice "voice-commands/1.requirements.md"
  click rowcmd "row-commands/1.requirements.md"
  click notes "order-notes/1.requirements.md"
```

What staff see happen to an order on the list. Blue is open, green is delivered and red is cancelled.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Open: order arrives<br/>from Zalo, the counter<br/>or a voice command
  Open --> Delivered: a helper ticks it
  Delivered --> Open: unticked
  Open --> Cancelled: portions set to 0,<br/>or Huỷ
  Cancelled --> Open: portions added again
  Open --> [*]: Xoá
  Cancelled --> [*]: Xoá

  note right of Cancelled
    Xoá takes the order off the list.
  end note

  classDef active fill:#e3f0ff,stroke:#2f6fcf,color:#0b2a5c
  classDef done fill:#e3f6e8,stroke:#2e8b57,color:#0f3d22
  classDef stopped fill:#fde8e8,stroke:#c0392b,color:#5c1a12
  class Open active
  class Delivered done
  class Cancelled stopped
```

## Story map

Activities run left to right in the order of a working day. Capabilities sit under the activity they serve.

| | Set up the app | Get in | Take orders | Follow the day | Change orders |
|---|---|---|---|---|---|
| **User tasks** | Connect the app to the kitchen's data · choose a language · check that it works · read short messages | Sign in · set a password from an invite · stay signed in for a shift | Get pre-orders and notes from Zalo · take a counter order | Pick a day · read the list and totals · see whether today's portions will be enough · tick delivered · see other phones' changes · work with a weak signal | Change an order on screen · add a note by voice · say a command to the AI assistant |
| **Capabilities** | [app-shell](app-shell/1.requirements.md) | [auth](auth/1.requirements.md) | Zalo pre-orders (outside this repo) · [walk-in](walk-in/1.requirements.md) | [orders](orders/1.requirements.md) · [forecast](forecast/1.requirements.md) | [row-commands](row-commands/1.requirements.md) · [order-notes](order-notes/1.requirements.md) · [voice-commands](voice-commands/1.requirements.md) · voice command handling (outside this repo) |

| Capability | Requirements | Status |
|---|---|---|
| app-shell | 1 Configuration · 2 Language · 4 Health · 5 Toasts (3, 6, 7 and 8 retired, ADR-0010) | Built here, in spikes A and B |
| auth | 1 Session state · 2 Sign in · 3 Set a password · 4 Staying signed in | Built here, in spikes A and B |
| Zalo pre-orders | Read pre-orders and notes from Zalo and add or update orders | Owned by the Zalo integration and the AI assistant, outside this repo. Notes from Zalo: coco spec v3.3 Flow 2 |
| walk-in | 1 Take the name · 2 Find the customer · 3 Forms · 4 Errors | Built here, in spikes A and B. It starts from the talk bar, so it is off while voice is off |
| orders | 1 Choose the day · 2 Order list · 3 Stats · 4 Loading · 5 Mark delivered · 6 Live updates · 7 Offline · 8 Highlight | Built here, in spikes A and B |
| forecast | 1 Show the estimate · 2 Keep it current · 3 Prepared portions · 4 Say what to do · 5 Errors · 6 Review a past day · 7 The day as a chart | Built here, in spikes A and B |
| row-commands | 1 Slide to reveal · 2 Sửa · 3 Confirm · 4 Apply once · 5 Result bar | Built here, in spikes A and B |
| order-notes | 1 Open the sheet · 2 Record · 3 Save | Built here, in spikes A and B |
| voice-commands | 1 Hold to talk · 2 Microphone fallback · 3 Track each command · 5 Hand a name to walk-in (4 retired, ADR-0011) | Built here, in spikes A and B. Off until the deployment turns it on |
| voice command handling | Turn the chef's spoken command into order changes | Owned by the AI assistant, outside this repo |

## Non-goals

- Reading Zalo or turning words into orders on the phone. The AI assistant does that, outside this repo.
- Changing an order after it has been delivered.
- Ticking an order while the phone has no signal. The tick is undone, and the helper ticks it again once the signal is back.
- Typing a note. Notes are spoken.
- Signing up without an invite, or giving someone staff access in the app. An admin does both outside the app.

## IDs

| Kind | Form | Example |
|---|---|---|
| Functional requirement | capability + number | `orders 5`, criterion `orders 5.3` |
| Quality requirement | `Q-<characteristic>-<n>`: SEC, REL, PERF, CMP, UX, MNT | `Q-REL-2` |
| Risk or technical debt | `RISK-<n>` | `RISK-4` |
| Decision | `ADR-<nnnn>` | `ADR-0006` |

IDs are never renumbered or reused. Tests name the IDs they verify.
