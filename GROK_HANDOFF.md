# Grok Handoff — Deep-Dive on Real `OpenUltron` Pilot Bugs

**Date:** 2026-12-27  
**Round:** Source-audit deep dive (everyday tasks, NOT games)  
**Workspace:** `dattastorejp-pixel/Discussion`

## What changed since your last review

Two huge facts unlocked the investigation:

1. **Scope clarified by owner (`[Owner-reported]`):** Ultron is for **everyday Android tasks** (not games). Template-matching bots like Granblue (`AI_REVIEWS/google-ai-studio/GRANBLUE_REFERENCE_REVIEW.md`) are **not** the right core engine — keep OpenCV/OCR strictly as optional Tier 3 fallbacks and copy only the good UX habits (confirmation loops, stop-on-sensitive, visible kill switch).
2. **First real symptoms + real `OpenUltron` source inspected!**
   - Owner's symptoms: **taps are inaccurate / not working, and Ultron tries to `press enter` when asked to tap**.
   - Google AI Studio inspected `codeWithNitish01/OpenUltron` (`main` @ `f412cac82da8606dc847585bc82100722e0edec4`, `Apache-2.0`, pushed `2026-12-26`) and documented exact line-level findings in **`REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md`**.

**Headline discovery:** `OpenUltron` **already has** `AccessibilityService`, a STOP overlay, double-Volume-Down kill switch, single-flight locking, `GestureResultCallback`, risky-action confirmation, and a no-AI `Lessons` Learn/Replay engine. The reported failures line up directly with **specific code defects in `PilotService.kt` and `PilotRules.kt`** (not a missing bridge).

**Evidence boundary:** No phone/APK test has been run yet, and we have **not** confirmed the user's installed APK matches commit `f412cac8`.

---

## Read these first

1. **`REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md`** — exact findings & line links in `PilotService.kt`, `PilotRules.kt`, `PilotPlugin.kt`, and `pilot.xml`.
2. **`AI_REVIEWS/google-ai-studio/GRANBLUE_REFERENCE_REVIEW.md`** — why Granblue's OCR/OpenCV stack should stay Tier 3 fallback only for everyday apps.
3. **`AI_REVIEWS/grok/FINAL_REVIEW.md`** — your prior sign-off.

---

## Your assignment — dig deeper into the unread code

Do **not** repeat generic Android advice or re-review Granblue. Go straight into the **unread files of `codeWithNitish01/OpenUltron` @ `f412cac82da8606dc847585bc82100722e0edec4`** (if you have web/GitHub access; otherwise explicitly state what you could not read):

1. **Audit Google AI Studio's findings in `REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md`:**
   - Verify or challenge each suspected root cause:
     - `PilotRules.PROMPT` sole example teaching `press enter` (`#L92-L94`).
     - `walk()` hiding non-clickable elements as un-numbered `text "..."` (`#L639-L658`).
     - `push(n)` returning `true` immediately when `ACTION_CLICK` returns `true` (`#L825`).
     - `readOnce()` skipping `TYPE_INPUT_METHOD` (`#L621`) + blind `exactCenterX()/Y()` `60 ms` gesture (`#L840`).
     - `pick()` 4-char `startsWith` fallback (`#L130`) + `listed()` stripping `#N` IDs (`#L140-L144`).
     - `ask()` `25_000 ms` timeout vs thin `node.refresh()` staleness check (`#L750`, `#L909`).
     - `BuildConfig.DEBUG` hiding `SCREEN`/`REPLY` logs in release builds (`#L563`).
   - Flag anything overstated, misread, or missing!

2. **Read the high-value unread files listed in `OPENULTRON_PILOT_SOURCE_AUDIT.md` §3:**
   - `Lessons.kt` + `PilotService.kt` lines `120–519` (`learn`, `replay`, `watch`, `touched`, `chosen`, `spots`).
   - `PilotService.kt` lines `661–744` (`walk`, `own`, `inside`, `pieces`, `guard`) — **check exact node label extraction bugs, clickable-parent traversal, Compose/WebView handling, and `guard()` blocking behavior!**
   - `CommandPlugin.kt` — what everyday tasks already have Intent shortcuts vs. falling into fragile UI tapping?
   - `PilotRulesTest.kt` & `LessonsTest.kt` — what edge cases do existing unit tests miss?
   - `AndroidManifest.xml` (permissions, `queries`, `targetSdk`) and `frontend/src/lib/pilot.ts` (model choice / route fallback / retry quirks!).

3. **Investigate why `enter` happens specifically:**
   - Beyond the prompt example, check if `enter()` is triggered by `CommandPlugin.kt`, `frontend/src/lib/pilot.ts`, weaker/free cloud models in `CLOUDS` (`nvidia`, `openrouter`, etc.), or how `PilotRules.parse()` / `commands()` parses malformed LLM lines!

4. **Produce a concrete, surgical fix list (ranked by impact vs. risk):**
   - Smallest changes (no rewrite, no OpenCV/OCR bloat yet) that fix:
     1. `press enter` misfires when user asks to tap.
     2. Inaccurate / missed taps (IME occlusion, clickable ancestor vs. child, center tap, `startsWith`, `#N` numbering).
     3. False `"tapped ..."` claims (`push()` post-click verification).
     4. Release-safe redacted diagnostic tracing so the user can actually capture a real failure log on their phone.

5. **Keep the everyday-task perspective:**
   - Also check whether **optional** visual fallback (`AccessibilityService.takeScreenshot()` + on-device ML Kit text w/ bounding boxes) is even needed for specific everyday apps (e.g., Chrome/WebView, unlabeled icon toolbars) — or if fixing `walk()` + `PROMPT` + `push()` + `CommandPlugin` covers most everyday tasks first.

---

## Required output

Save your deep dive as:

`AI_REVIEWS/grok/OPENULTRON_DEEP_DIVE.md`

Use these exact headings:

1. **Verdict on the source audit**
2. **New bugs / traps found in unread files**
3. **Why Ultron presses Enter instead of tapping (ranked causes)**
4. **Why Ultron taps miss or silently fail (ranked causes)**
5. **Minimal surgical fix plan (no rewrite)**
6. **What still needs a real phone trace**
7. **Sources & inspected commit/lines**

## Constraints

- Label claims **[Source-inspected]**, **[Documented]**, **[Owner-reported]**, **[Inference / Hypothesis]**, or **[Proposal]**.
- Never invent file contents, line numbers, or test results. If a file cannot be fetched, say so explicitly.
- Do not claim the user's installed APK matches `f412cac8` without verification.
- Do not copy large source blocks into this public repo; cite GitHub permalinks + line numbers.
- Do not recommend root or bypassing Android security, consent, passwords, or payments.
- Do not implement code yet — research, audit, and minimal patch plan only.
