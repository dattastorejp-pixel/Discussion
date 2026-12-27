# Source Audit: `codeWithNitish01/OpenUltron` Android Pilot

- **Inspected repository:** `https://github.com/codeWithNitish01/OpenUltron` (license: `Apache-2.0`)
- **Inspected commit:** `f412cac82da8606dc847585bc82100722e0edec4` (`main`, last pushed `2026-12-26T23:10:01Z`)
- **Inspector:** Google AI Studio (read-only inspection via GitHub API / raw files)
- **Triggering user symptom (`[Owner-reported]`):** *"why Ultron tap are not accurate, not working, why it try to press enter when user tell it to tap"* (and *"We use for everyday task not for game"*).
- **Evidence boundary:** Source code was read directly at the pinned SHA above. **No APK was built, installed, or executed on any device. We have NOT confirmed whether the user's installed APK matches commit `f412cac8`.**

Claim labels:
- **[Source-inspected]** — Directly verified at exact lines in `f412cac82da8606dc847585bc82100722e0edec4`.
- **[Owner-reported]** — Behavior reported by the project owner.
- **[Inference / Hypothesis]** — Likely causal link between inspected code and reported symptom; needs device reproduction.
- **[Proposal]** — Suggested follow-up investigation or surgical fix.

---

## 1. Major correction to earlier repository assumptions

Earlier docs treated OpenUltron's Android internals as completely unknown. **Direct inspection of `main` shows OpenUltron is *already* well past the "missing bridge" hypothesis:**

| Capability | Already present in `OpenUltron` (`f412cac8`)? | Evidence |
|---|---|---|
| `AccessibilityService` bridge | **Yes** (Tauri plugin + Kotlin service) | `PilotPlugin.kt`, `PilotService.kt`, `pilot.xml` **[Source-inspected]** |
| `canRetrieveWindowContent`, `canPerformGestures`, `flagRetrieveInteractiveWindows`, `flagReportViewIds`, `flagRequestFilterKeyEvents` | **Yes** | [`pilot.xml#L2-L10`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/res/xml/pilot.xml#L2-L10) **[Source-inspected]** |
| Real `GestureResultCallback` | **Yes** (waits up to 2 s via `poll`) | [`PilotService.kt#L851-L858`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L851-L858) **[Source-inspected]** |
| Visible STOP overlay + double-Volume-Down kill switch | **Yes** (`TYPE_ACCESSIBILITY_OVERLAY`, `KEYCODE_VOLUME_DOWN` ×2 in 700 ms) | [`PilotService.kt#L84-L99`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L84-L99), [`#L943-L995`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L943-L995) **[Source-inspected]** |
| Single-flight locking (`claim()`) | **Yes** (`"I'm already driving. Press STOP first."`) | [`PilotService.kt#L104-L116`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L104-L116) **[Source-inspected]** |
| Risky-action confirmation prompt + password/card blocks | **Yes** (regex `RISKY` / `TRIAL`, `isPassword`, `typable()`) | [`PilotRules.kt#L170-L180`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotRules.kt#L170-L180), [`PilotService.kt#L790-L817`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L790-L817) **[Source-inspected]** |
| Deterministic no-AI Learn & Replay mode | **Yes** (`Lessons.kt`, `learn()`, `replay()`) | [`PilotPlugin.kt#L64-L84`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotPlugin.kt#L64-L84), [`PilotService.kt#L520-L534`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L520-L534) **[Source-inspected]** |
| Screenshots / OCR / Visual perception | **No** (100% accessibility-tree text only) | [`PilotService.kt#L614-L660`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L614-L660) **[Source-inspected]** |
| Cloud LLM allowlist (`CLOUDS`) | Only 6 HTTPS `/chat/completions` hosts | [`PilotPlugin.kt#L58`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotPlugin.kt#L58), [`#L108`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotPlugin.kt#L108) **[Source-inspected]** |

**Crucial diagnostic implication:** This rules out the naive "Ultron has no Android bridge" hypothesis (if the installed APK is anywhere close to `main`). The real failure is **specific defects and blind spots inside `PilotService.kt` and `PilotRules.kt`**.

---

## 2. Root-cause candidates for the reported symptoms

### A. Why it tries to **press Enter** when told to tap
1. **The system prompt's *only* example ends with `press enter`** (`[Source-inspected]`, [`PilotRules.kt#L92-L94`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotRules.kt#L92-L94)):
   - Line 92–94 literally shows: *"Request: search for cats. Screen: #4 field "Search". Your reply: `type #4 "cats"` / `press enter`."* Small/fast cloud models strongly mimic the sole few-shot example and reach for `press enter` instead of finding/tapping a submit/target button. **[Inference / Hypothesis]**
2. **Non-clickable targets become un-tappable `text "..."` lines** (`[Source-inspected]`, [`PilotService.kt#L639-L658`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L639-L658)):
   - `walk()` only assigns `#N` and `button`/`field`/`switch` when `n.isClickable || n.isEditable || n.isCheckable` (or `isScrollable`). Controls wired only via touch listeners, WebView DOM handlers, or clickable ancestors beyond depth 4 render as plain `text "..."` with **no `#N`**, leaving the model unable to issue `click` cleanly and nudging it toward `press enter`. **[Inference / Hypothesis]**
3. **`enter()` silently fails on many Android fields** (`[Source-inspected]`, [`PilotService.kt#L811-L818`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L811-L818)):
   - `enter()` calls `findFocus(AccessibilityNodeInfo.FOCUS_INPUT)` and `performAction(ACTION_IME_ENTER.id)`, returning `"no field is selected"` or `"Enter didn't work"` when focus isn't inside an input or the app ignores `ACTION_IME_ENTER`.

### B. Why taps **don't work** (or report `"tapped ..."` with no effect)
1. **No post-action check when `ACTION_CLICK` returns `true`** (`[Source-inspected]`, [`PilotService.kt#L821-L830`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L821-L830)):
   - `push(n)` immediately returns `true` on line `825` if `press(n)` (`n.isClickable && n.performAction(ACTION_CLICK)`) returns `true`. It only compares `openedPage` / `state(n)` when `ACTION_CLICK` returned `false` (lines `828–829`). Result: `act()` prints `"tapped \"...\""` even if nothing changed on screen.
2. **Soft keyboard (`IME`) is explicitly ignored during reading** (`[Source-inspected]`, [`PilotService.kt#L621`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L621)):
   - `readOnce()` skips `AccessibilityWindowInfo.TYPE_INPUT_METHOD` and `TYPE_ACCESSIBILITY_OVERLAY`. If the keyboard covers the bottom half of the screen, `tap(n)` still dispatches a blind gesture to the covered node's coordinates. **[Inference / Hypothesis]**
3. **Hard truncation & depth caps hide real UI** (`[Source-inspected]`):
   - Max **120 items** (`PilotService.kt#L636`)
   - Max **9,000 characters** (`PilotService.kt#L632`)
   - Child label aggregation `pieces()` stops at **`depth > 4`** (`PilotService.kt#L726`), and `joined()` cuts at **`160` chars** (`#L723`).
4. **Zero visual awareness** (`[Source-inspected]`):
   - No screenshot, no `takeScreenshot()`, no OCR. Unlabeled icons (`""` label + generic `codeName`), WebViews, Compose semantics gaps, and Canvas elements are blind spots.
5. **`unproved()` only checks numbers** (`[Source-inspected]`, [`PilotRules.kt#L58-L62`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotRules.kt#L58-L62)):
   - It only verifies a numeric result after `=`, `is`, `equals`, or `show(s)` (e.g., Calculator). It does **not** verify navigation, toggles, or screen transitions before letting the AI say `done`.

### C. Why taps are **inaccurate / hit the wrong control**
1. **Blind `exactCenterX(), exactCenterY()` gesture fallback** (`[Source-inspected]`, [`PilotService.kt#L836-L841`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L836-L841)):
   - When `ACTION_CLICK` fails (or `!n.isClickable`), `tap(n)` sends a single **`60 ms`** point stroke to `r.exactCenterX(), r.exactCenterY()` with no occlusion check (IME, overlays, system bars) and no awareness of nested clickable sub-regions inside a wide row container.
2. **4-character `startsWith` fallback in `pick()`** (`[Source-inspected]`, [`PilotRules.kt#L122-L137`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotRules.kt#L122-L137)):
   - Line `130`: if exact match misses, it matches `names[it].trim().lowercase().startsWith(want)` whenever `want.length >= 4`. Two buttons starting with `"Open "` / `"Send "` / `"Turn "` / `"Sett"` can collide or mismatch.
3. **Number stripping by `listed()`** (`[Source-inspected]`, [`PilotRules.kt#L140-L144`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotRules.kt#L140-L144)):
   - Unique `button`/`switch` rows lose their `#N` IDs so the AI is forced to quote the exact label verbatim; truncated/mangled labels fail lookup or trigger the `startsWith` fallback.
4. **LLM latency vs. thin staleness guard** (`[Source-inspected]`, [`PilotService.kt#L909`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L909), [`#L750`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L750)):
   - `ask()` allows up to **`25_000 ms` `readTimeout`**, yet `act()` only checks `item.node.refresh() && item.node.isVisibleToUser` (except the risky-confirmation branch which checks `item.near`). No check confirms the screen package/label/bounds still match what the LLM saw.
5. **Debug-only visibility of screen/reply traces** (`[Source-inspected]`, [`PilotService.kt#L563`](https://github.com/codeWithNitish01/OpenUltron/blob/f412cac82da8606dc847585bc82100722e0edec4/android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt#L563)):
   - `Log.d("UltronPilot", "SCREEN\n...\nREPLY\n...")` is gated behind `BuildConfig.DEBUG` — meaning release APK users cannot see whether the bug was **bad screen text**, **bad AI command (`press enter` vs `click`)**, or **failed dispatch**.

---

## 3. Files NOT yet inspected (for Grok / GPT to dig deeper)

These remain unread and are high-value targets for the next pass:
- `android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/Lessons.kt` (how recorded spots/selectors find controls in replay mode!)
- `android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt` lines `120–519` (service connection, `learn()`, `replay()`, `watch()`, `touched()`, `chosen()`, `spots()`)
- `android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/PilotService.kt` lines `661–744` (`walk()` recursion, `own()`, `inside()`, `pieces()`, `guard()`)
- `android/src-tauri/gen/android/app/src/main/java/com/ultron/phone/CommandPlugin.kt` (Intent shortcuts vs Pilot fallback)
- `android/src-tauri/gen/android/app/src/test/java/com/ultron/phone/PilotRulesTest.kt` & `LessonsTest.kt`
- `src/ultron/server/pilot_mode.py` and `frontend/src/lib/pilot.ts` (whether desktop/frontend prompt/behavior differs from Android)
- `android/src-tauri/gen/android/app/src/main/AndroidManifest.xml` (exact permissions, `queries`, targetSdk)
- Which **exact commit/APK** the project owner actually has installed on their phone.

---

## 4. Candidate surgical fixes to evaluate (`[Proposal]` — do NOT implement yet)

1. **Test `BuildConfig.DEBUG` trace first** on one real failing "tap X" prompt to prove whether the AI actually emitted `press enter`, `click "wrong name"`, or `click` that silently returned `true`.
2. **Audit & diversify `PilotRules.PROMPT` examples:** add explicit tap/button examples, warn the model never to substitute `press enter` when asked to tap a control, and inspect whether `click "Name"` vs `#N` hurts weaker models.
3. **Check `walk()` clickability & `IME` occlusion:** compute `TYPE_INPUT_METHOD` screen bounds (even while excluding its keys from AI text!) so `tap(n)` detects covered targets instead of blindly tapping under the keyboard; consider exposing clickable-parent/bounds metadata and raising or reporting the `120` item / `depth 4` cutoffs.
4. **Fix `push(n)` post-click verification:** compare `screen` before/after even when `ACTION_CLICK` returns `true` (or report `"sent tap (no visible change)"` rather than `"tapped \"...\""`).
5. **Tighten `pick()`:** require exact match or surface `AMBIGUOUS` instead of blind `startsWith` on 4+ chars; validate `bounds`/label match after the `ask()` round-trip (especially after slow LLM replies).
