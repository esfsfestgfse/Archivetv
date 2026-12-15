# Built-in RealSignal Casting Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Cast to the hosted custom screen directly from Signal without the ZIP helper.

**Architecture:** Extend the existing sender utility with a Web Sender transport. Both inline sender blocks use it for the primary Cast action; the registered receiver and screen remain shared with the optional companion.

**Tech Stack:** Plain JavaScript, Google Cast Web Sender/Receiver SDK, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-15-built-in-cast.md`

## Global Constraints

- Preserve both HTML layouts, their catalog and Signal ownership of selection.
- Keep the existing helper as an optional advanced connection.
- Do not add an open media proxy or make untested source/browser promises.

## Review Focus

- Receiver startup or send failure retains/restores local playback.
- Old launch/program reports cannot advance the new program.
- Touch guide and Next select through Signal, including the last guide row.
- Hidden/returning browser tabs and duplicate SDK session events preserve one connection.
- Ending a cast restores the exact confirmed program position.

## Task 1: Browser transport

- [x] Add failing behavior tests in `scripts/test-browser-cast-sender.cjs` for HELLO, ready gating, launch isolation, playback packets, duplicates, timeout, send rejection and teardown.
- [x] Extend `assets/nest-cast-sender.js`: export `createBrowser(host, callbacks)` returning `connect(session)`, `send(packet)`, `disconnect(message)`, `ended(message)`, and getters `active`/`connected`. Emit the same `onState({connected,active,message,bridgeState,normal})` shape as the helper; bridgeState carries channel, program identity and playback. Emit nested packets through `onPacket` only after a matching ready report.
- [x] Run transport tests and review implementation.

## Task 2: App integration and media routing

- [x] Add failing runtime tests executing both real inline sender blocks with the SDK session fixture: default device chooser, selected program handoff, touch commands, guide, stale reports, Next and confirmed-position resume.
- [x] Integrate transport mobile first, then desktop. Make direct Cast primary, expose optional helper in connection settings, preserve legacy custom-receiver override, and remove obsolete default LAN transcoder fallback from the built-in path.
- [x] Check public media and existing relay behavior; add only necessary scoped handling. Run relevant sender, receiver, screen, guide and syntax checks.

## Task 3: Verify and publish

- [x] Add transport tests to existing CI/Pages gates; update connection guidance and app build stamps.
- [x] Review the complete diff, run applicable regression checks and test a real registered receiver without helper transport/media.
- [ ] Commit and publish through the repository's existing deployment route; verify exact commit deployment and report any browser or hardware limitation accurately.

## Verification notes

- Browser transport RED: 11 expected missing-export failures; GREEN: 11 transport tests. Both real inline blocks also have passing startup, guide, Next, stale report and exact-position resume tests.
- Review found and fixed an early-send bypass during startup. A new test failed before the gate change and passes afterward on both layouts.
- Old SDK ending events now require the current session identity; the new test failed before the fix and passes afterward.
- Ruling: preserve local interaction for Live TV/Radio directory tuning. An already selected transferable stream may be handed off; opening a directory while casting ends the cast so its station picker stays usable.
- Native Chrome preview loaded the new build and current program, but its automated Cast request failed. Windows Computer Use subsequently stopped because it could not establish the browser URL for policy enforcement. Further browser automation stopped; the device-picker acceptance check remains manual.

- Broad local CI runner: 66 commands passed. Focused integration gate: 139 tests passed after final changes. HTML syntax/build stamps, Cast contract and IA parity passed.
- Real Hub protocol test: registered hosted receiver and screen played the selected Archive source directly over HTTPS in two fresh media loads. Decoded 854×480 frames advanced, muted=false, autoplayBlocked=false; pause/PLAY and position recovery passed. No local media proxy used. This proves the receiver delivery path; the Chrome chooser remains a manual check.
- Review also found a custom-receiver transition could retain the previous SDK session ID; a RED/GREEN transition regression now covers both layouts.
