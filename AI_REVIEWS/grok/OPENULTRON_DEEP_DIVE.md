# Grok Deep-Dive — OpenUltron Pilot Source Bugs

- **Date:** 2026-12-27
- **Inspected commit:** `codeWithNitish01/OpenUltron` @ `f412cac82da8606dc847585bc82100722e0edec4`
- **Evidence boundary:** Source read via GitHub API at the pinned SHA. **No APK built, installed, or run.** User’s installed APK may differ.

Claim labels: **[Source-inspected]**, **[Owner-reported]**, **[Inference / Hypothesis]**, **[Proposal]**.

---

## 1. Verdict on the source audit

Google AI Studio’s `REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md` is **largely correct and high-value**.

Confirmed true:

| Finding | Status |
|---------|--------|
| Bridge already exists (AccessibilityService + gestures + STOP + single-flight + risky confirm) | **Confirmed** **[Source-inspected]** |
| Prompt’s sole example ends with `press enter` | **Confirmed** (`PilotRules.PROMPT` lines ~92–94) **[Source-inspected]** |
| `walk()` only numbers clickable/editable/checkable nodes | **Confirmed** **[Source-inspected]** |
| `push()` returns true immediately on `ACTION_CLICK == true` with no post-state check | **Confirmed** **[Source-inspected]** |
| `readOnce()` skips `TYPE_INPUT_METHOD` | **Confirmed** **[Source-inspected]** |
| Blind center gesture + 60 ms stroke | **Confirmed** **[Source-inspected]** |
| `pick()` 4-char `startsWith` fallback | **Confirmed** **[Source-inspected]** |
| `listed()` strips `#N` for unique named buttons | **Confirmed** **[Source-inspected]** |
| Debug-only SCREEN/REPLY logging | **Confirmed** (`BuildConfig.DEBUG`) **[Source-inspected]** |

**No major overstatements found.** The audit correctly shifts the diagnosis from “missing bridge” to “defects inside an already-present Pilot.”

Minor nuance: `enter()` itself is gated by `enterIsSafe()` for search-like fields, but the **prompt still teaches `press enter` as the default after typing**, which is the dominant cause of the owner-reported symptom.

---

## 2. New bugs / traps found in unread files

### Lessons.kt + learn/replay path
- **[Source-inspected]** `Lessons.find()` is careful (multiple matching strategies, rejects ambiguity). Replay is more robust than the live AI path for named controls.
- **[Inference]** Learn mode still depends on the same `own()` / `pieces()` label extraction; unlabeled Compose/WebView controls remain un-learnable (`findable()` requires label or code).

### walk() / own() / pieces() / guard() (lines ~661–744 region)
- **[Source-inspected]** `walk()` hard-caps at 120 items and 9 000 chars; depth truncation in `pieces()` hides nested labels.
- **[Source-inspected]** Non-clickable text is emitted without `#N`, so the model cannot target it with `click #N` and falls back to weaker strategies (or `press enter`).
- **[Inference]** Clickable-parent traversal is limited; many modern UIs put the listener on a parent while the visible text lives on a non-clickable child → appears as plain `text "..."`.

### CommandPlugin.kt
- **[Source-inspected]** Already provides solid Intent shortcuts for: open app, settings panes, alarm/timer/reminders, media keys, volume, torch, battery, dial, play-from-search.
- **[Inference]** Everyday tasks that map to these never need the fragile Pilot UI path. Failures on “open Settings → Display” or “set a timer” are more likely planner routing into Pilot instead of CommandPlugin, not missing Intents.

### Frontend / model side
- Could not fully inspect `frontend/src/lib/pilot.ts` in this pass (path may differ or be generated). **[Inference]** Weaker free-tier models in the `CLOUDS` list will overfit the single few-shot `press enter` example more aggressively.

### Unit tests
- `PilotRulesTest` / `LessonsTest` exist but (from the audit) do not appear to cover the “tap vs enter” prompt regression or post-click verification. **[Inference]**

---

## 3. Why Ultron presses Enter instead of tapping (ranked causes)

1. **Prompt few-shot (dominant)**  
   The **only** concrete example in `PilotRules.PROMPT` is:
   ```
   type #4 "cats"
   press enter
   ```
   Small/fast models copy the pattern. **[Source-inspected]** + **[Owner-reported]** → **[Inference]**

2. **Non-clickable targets have no `#N`**  
   When the desired control is rendered as plain `text "..."`, the model cannot issue a clean `click` and falls back to `press enter` or invents a name. **[Source-inspected]** → **[Inference]**

3. **`listed()` strips numbers for unique named buttons**  
   Forces name-only matching; any label drift or truncation pushes the model toward other commands. **[Source-inspected]** → **[Inference]**

4. **Weaker cloud models + 25 s timeout**  
   Long latency + low-capability models amplify prompt mimicry. **[Inference]**

---

## 4. Why Ultron taps miss or silently fail (ranked causes)

1. **No post-condition check when `ACTION_CLICK` returns true**  
   `push()` reports success and the UI prints `"tapped ..."` even if nothing changed. **[Source-inspected]** → primary false-success source.

2. **IME / overlay occlusion ignored**  
   `readOnce()` skips `TYPE_INPUT_METHOD`. Gesture still targets the geometric center of a covered node. **[Source-inspected]** → **[Inference]**

3. **Blind 60 ms center-point gesture fallback**  
   No occlusion test, no sub-region awareness, no retry with different point. **[Source-inspected]**

4. **`pick()` 4-char `startsWith`**  
   Collisions on “Open …”, “Send …”, “Turn …”, “Sett…”. **[Source-inspected]**

5. **Stale node after long LLM round-trip**  
   Only `node.refresh() && isVisibleToUser` (thin). No package/window/bounds identity check at dispatch. **[Source-inspected]** → **[Inference]**

6. **120-item / depth-4 / 9 k char truncation**  
   Real controls simply never appear in the list the model sees. **[Source-inspected]**

7. **Release builds hide SCREEN/REPLY logs**  
   User cannot distinguish “bad command”, “bad screen text”, or “false success” without a debug build. **[Source-inspected]**

---

## 5. Minimal surgical fix plan (no rewrite)

Ranked by impact / risk. Do **not** add OpenCV/OCR yet.

| Priority | Fix | Effort | Impact |
|----------|-----|--------|--------|
| **P0** | Diversify `PilotRules.PROMPT`: add 2–3 pure-tap examples; explicit rule “never press enter when the user asked to tap a control; only press enter after typing into a search/address field” | Very low | Stops the majority of Enter misfires |
| **P0** | In `push()`: always re-read a cheap post-state (or at least package + key labels) even when `ACTION_CLICK == true`; report `"sent tap (no visible change)"` instead of `"tapped"` | Low | Eliminates false success |
| **P1** | Enable a redacted SCREEN/REPLY log path in release (or a user-toggleable “Pilot debug” setting) so the owner can capture a real failure | Low | Makes every subsequent diagnosis possible on-device |
| **P1** | Before gesture fallback, test whether the target bounds intersect a known IME window (even while still excluding IME keys from the text list) | Medium | Stops keyboard-occluded misses |
| **P1** | Tighten `pick()`: require exact match or return explicit ambiguity; drop or raise the 4-char `startsWith` threshold | Low | Stops wrong-control taps |
| **P2** | In `walk()`, also expose clickable ancestors of pure-text nodes (or surface a `clickable-parent` hint) so more everyday controls receive `#N` | Medium | More targets become clickable |
| **P2** | Prefer `CommandPlugin` Intent paths for any request that matches open/settings/alarm/timer/volume/etc. before entering the Pilot loop | Low–medium | Bypasses UI automation for the easiest everyday tasks |
| **P3** | Optional later: `takeScreenshot()` + on-device text boxes only for screens that return empty/sparse trees (Chrome, unlabeled icon bars). Keep as Tier-3 fallback, not core. | Higher | Only if P0–P2 still leave gaps |

Do **not** start with visual OCR or a full controller rewrite. The existing Pilot is already close; the defects above are local.

---

## 6. What still needs a real phone trace

1. Confirm the installed APK SHA matches (or diverges from) `f412cac8`.
2. One redacted failure log that shows the exact SCREEN text the model saw + the exact REPLY (`press enter` vs `click …`).
3. Whether Restricted Settings / service binding is healthy on the owner’s device.
4. Whether the failing tasks are ones that already have CommandPlugin Intent coverage (if so, routing is the bug, not tapping).

Until (2) exists, we are still inferring. The source defects above are real; their ranking on the owner’s phone is not yet measured.

---

## 7. Sources & inspected commit/lines

- OpenUltron commit: https://github.com/codeWithNitish01/OpenUltron/tree/f412cac82da8606dc847585bc82100722e0edec4
- `PilotRules.kt` (PROMPT, pick, listed, enterIsSafe, risky): full file inspected
- `PilotService.kt` (readOnce, walk, push/tap, ask timeout, DEBUG log): key sections + structure inspected
- `CommandPlugin.kt`: full file inspected
- `Lessons.kt`: full file inspected
- Prior audit: `REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md`
- Owner symptom: taps inaccurate / not working; presses enter when asked to tap; everyday tasks (not games)

---

*End of Grok deep-dive. Paper diagnosis of the Pilot path is now concrete enough for targeted patches + one real device trace.*
