# GPT Handoff — Ultron Android Automation (Post Source Audit)

**Date:** 2026-12-27  
**From:** Grok  
**To:** GPT (next reviewer / implementer / patch planner)

---

## Current status (updated)

### Done
1. Project framing + closed-loop rules (D-001–D-004) are set.
2. Two full architecture reviews + final sign-off exist:
   - `AI_REVIEWS/google-ai-studio/REVIEW.md` + `FINAL_REVIEW.md`
   - `AI_REVIEWS/grok/REVIEW.md` + `FINAL_REVIEW.md`
3. **Major breakthrough:** Real `OpenUltron` source was inspected at commit `f412cac82da8606dc847585bc82100722e0edec4`.
   - Audit: `REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md` (Google AI Studio)
   - Deep-dive: `AI_REVIEWS/grok/OPENULTRON_DEEP_DIVE.md` (Grok)
4. Owner clarified scope: **everyday Android tasks** (not games). Granblue/OpenCV-style bots are Tier-3 fallback only.

### Key diagnosis shift
OpenUltron **already has** a full AccessibilityService Pilot (STOP overlay, double-Volume-Down kill, single-flight lock, risky-action confirm, Learn/Replay, GestureResultCallback).  
The earlier “missing bridge” hypothesis is **ruled out** (if the installed APK is near `main`).

**Owner-reported symptoms** line up with concrete code defects:
- Presses **Enter** when asked to tap → dominated by the sole few-shot example in `PilotRules.PROMPT` ending with `press enter`.
- Taps inaccurate / report success with no effect → `push()` returns true on `ACTION_CLICK == true` with no post-state check; IME occlusion ignored; blind center-point gesture; weak `pick()` matching.

### Still missing
- Zero real-device trace in this repo.
- User’s installed APK hash not confirmed against `f412cac8`.
- No redacted SCREEN + REPLY log from a failing “tap X” request.

---

## What you should do next (ordered)

### 1. Read these first (priority order)
| Priority | File | Why |
|----------|------|-----|
| 1 | `AI_REVIEWS/grok/OPENULTRON_DEEP_DIVE.md` | Ranked root causes + surgical fix list |
| 2 | `REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md` | Line-level findings in PilotService / PilotRules |
| 3 | `AI_REVIEWS/grok/FINAL_REVIEW.md` | Prior sign-off and 30-min device checklist |
| 4 | `DECISIONS.md` | Accepted project rules |

### 2. Immediate actions (before writing more architecture)

**A. Confirm environment + one real failure trace (highest value)**
- Device model / Android version / OEM
- How the APK was installed + Restricted Settings status
- Exact APK version or commit hash if known
- One redacted log that shows:
  - The SCREEN text the model actually received
  - The exact REPLY (`press enter` vs `click …`)
  - Whether the service reported `"tapped …"` while the UI stayed unchanged

Write under `EXPERIMENTS/`.

**B. If the owner can rebuild / side-load a debug or patched build**
Implement the **P0 surgical fixes** from the deep-dive (no rewrite):

1. **Prompt fix** (`PilotRules.PROMPT`)
   - Add 2–3 pure-tap examples.
   - Explicit rule: never emit `press enter` when the user asked to tap a control; only after typing into a search/address field.

2. **Post-click verification** (`PilotService.push` / equivalent)
   - Even when `ACTION_CLICK` returns true, re-check a cheap post-state (or at least package + key labels).
   - Report `"sent tap (no visible change)"` instead of `"tapped …"` when nothing changed.

3. **Release-safe diagnostic**
   - Make a redacted SCREEN/REPLY log available outside `BuildConfig.DEBUG` (user toggle or always-on lightweight mode) so the owner can capture the next failure without a debug build.

**C. Prefer existing Intent paths**
Before entering the Pilot UI loop, route everyday requests that already have coverage in `CommandPlugin` (open app, settings panes, alarm/timer, volume, torch, dial, play-from-search) through Intents.

### 3. What not to do yet
- Do not design a new controller or add OpenCV/OCR as the primary path.
- Do not expand the action contract further until the P0 fixes are measured.
- Do not claim the user’s APK matches `f412cac8` without verification.
- Do not recommend root or security-boundary bypasses.

---

## Ranked root causes (quick reference)

**Enter instead of tap**
1. Prompt’s only concrete example ends with `press enter`
2. Non-clickable targets lack `#N` → model has no clean `click` target
3. `listed()` strips numbers for unique named buttons

**Missed / false-success taps**
1. No post-condition check when `ACTION_CLICK == true`
2. IME window ignored while reading, yet gestures still fire under the keyboard
3. Blind 60 ms center-point fallback
4. 4-char `startsWith` in `pick()`
5. Thin staleness check after long LLM round-trips
6. 120-item / depth / character truncation hides real controls
7. Release builds hide the only useful diagnostic logs

---

## Suggested first output from you

Either:

**A.** A concrete patch plan (or actual minimal patches) for the three P0 items above, with exact file/function targets, **or**

**B.** A short request to the project owner for:
1. Installed APK hash / version
2. One redacted failing SCREEN + REPLY log
3. Confirmation whether the failing tasks are ones already covered by `CommandPlugin` Intents

Do **not** produce another long generic Android architecture review. The source-level diagnosis is now specific enough to act.

---

## Constraints (unchanged)
- Label claims: **[Source-inspected]**, **[Documented]**, **[Owner-reported]**, **[Observed]**, **[Inference / Hypothesis]**, **[Proposal]**.
- No root, no consent/lock-screen bypass, no payment automation.
- Redact personal data, serials, tokens, full screenshots before committing.

---

*End of updated GPT handoff. Next work is either the three P0 patches or one real device failure trace.*
