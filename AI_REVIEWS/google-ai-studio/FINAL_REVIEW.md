# Final Independent Review — Ultron Android Automation Synthesis

- **Reviewer:** Google AI Studio (final review round)
- **Date:** 2026-12-27
- **Target document:** `DISCUSSION_REPORT.md` (with context from `AI_REVIEWS/google-ai-studio/REVIEW.md`, `AI_REVIEWS/grok/REVIEW.md`, `GPT_HANDOFF.md`, `TECHNICAL_RESEARCH.md`, `EXPERIMENT_PLAN.md`, `PROJECT_BRIEF.md`, `DECISIONS.md`, and `Problem.md`)
- **Evidence boundary:** Research and primary-source documentation review only. **No physical device, emulator, APK binary, or OpenUltron source repository checkout was executed or inspected.**

Claim labels used throughout:
- **[Documented]** — Supported by linked official Android, Google Play, or Shizuku documentation.
- **[Observed]** — None in this review (zero project-owned device logs or runs exist in this repository yet).
- **[Inference / Hypothesis]** — Plausible technical conclusion or failure mechanism not yet tested on the target setup.
- **[Proposal]** — Recommended decision, architecture rule, or diagnostic step.

---

## 1. Verdict on the synthesis

**`DISCUSSION_REPORT.md` is well-calibrated, honest about its evidence boundary, and ready to serve as the backbone of a final conclusion — with three targeted sharpenings.**

1. **The central explanation is fundamentally right, but slightly wordy.** Saying the failure lives at the "7-stage boundary between AI and Android" is accurate, yet it buries the punchline. A simpler, sharper mental model is **`[Inference / Hypothesis]`**:
   > **An AI model can guess *what* to tap from a picture or text, but Android only lets an app execute reliably when three separate things hold at the same moment: (1) an active, permitted control channel, (2) a fresh, unambiguous view of the screen right when the action fires, and (3) an independent check that the screen actually changed.**

   Break any one of those three legs and a user sees "Ultron can't control my phone," even when the AI model itself is smart.

2. **Two important distinctions are flattened in the synthesis:**
   - **Platform/policy limits vs. implementation defects vs. model defects.** `DISCUSSION_REPORT.md` groups them cleanly in prose, but readers need a stark boundary:
     - *Platform/policy limits* (`[Documented]`) decide what is **legally and technically allowed at all** (consent prompts, `FLAG_SECURE`, `accessibilityDataSensitive`, Play policy, Background Activity Launch rules, Restricted Settings). No better prompt fixes these.
     - *Implementation defects* (`[Inference / Hypothesis]`) decide whether the **bridge actually works** inside allowed boundaries (service lifecycle, missing XML flags, stale node handles, `takeScreenshot()` throttling, missing settle waits, confusing dispatch return values with completion).
     - *Model/planning defects* (`[Inference / Hypothesis]`) decide whether the **right action was chosen** (misreading UI semantics, bad coordinates, getting misled by on-screen text, retrying non-idempotent actions).
   - **What is missing from the report:** It does not mention **Background Activity Launch (BAL) restrictions** (`[Documented]`), **the `UiAutomation` vs. active `AccessibilityService` conflict** (`[Documented]`), or the **prompt-injection / untrusted-screen-text boundary** (`[Inference / Hypothesis]`) — all three of which directly affect testing and safety.

3. **Self-correction on our first review (`REVIEW.md`):** Grok rightly challenged two parts of our first review. First, our `3000 ms` `max_observation_age_ms` and `500 ms` `skew_ms_from_tree` numbers were **starting hypotheses for a fast local controller**, not universal rules — they will falsely reject slower local/cloud LLM turns. Second, for the *initial* feasibility check, **ADB + a known Settings screen is faster than building a custom 2-screen APK** (with one critical caveat on `UiAutomation` interference explained in Section 2).

---

## 2. Corrections to technical claims

Audit of material claims in `DISCUSSION_REPORT.md` (plus related precision errors in `REVIEW.md` and `AI_REVIEWS/grok/REVIEW.md`) against primary documentation:

| Claim / Topic | Status of `DISCUSSION_REPORT.md` | Precise correction & primary source |
|---|---|---|
| **AccessibilityService capabilities, flags & `takeScreenshot()` rate limit** | **Incomplete** (omits capability XML flags and throttling) | `dispatchGesture()` requires API 24+ and `android:canPerformGestures="true"`. Direct `takeScreenshot(int, Executor, TakeScreenshotCallback)` requires API 30+ (Android 11+) and `android:canTakeScreenshot="true"`. Rapid calls fail with `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT` — callers must throttle/debounce and handle `onFailure(errorCode)`. Also `AccessibilityService` does not guarantee uniform node trees across custom/hybrid/WebView surfaces. **[Documented]** ([AccessibilityService API](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService), [Accessibility services guide](https://developer.android.com/guide/topics/ui/accessibility/service)) |
| **Google Play AccessibilityService API policy** | **Accurate, slightly broad** | Play prohibits using the Accessibility API to *autonomously initiate, plan, and execute actions or decisions* unless the app qualifies as a verified disability-support tool (`isAccessibilityTool="true"`). **Important nuance:** deterministic, user-defined rule-based automation (static trigger → action scripts) is distinguished from autonomous execution — and falsely declaring `isAccessibilityTool="true"` violates policy and risks rejection/removal. For a general autonomous AI agent, Play distribution is **not** a viable default path without redesigning around supported OS APIs or qualifying as an accessibility tool. **[Documented]** ([Google Play AccessibilityService API policy](https://support.google.com/googleplay/android-developer/answer/10964491)) |
| **Android 13+ Restricted Settings** | **Accurate, missing install-method nuance** | Restricted Settings blocks high-risk settings (such as Accessibility Services) until the user unlocks **App Info → Allow restricted settings** — **specifically for manual sideloaded APKs** (e.g., browser or file-manager installs). **`adb install` and session-based installers with valid provenance do NOT trigger Restricted Settings.** This explains a classic discrepancy where an app works via `adb install` on a developer's phone yet appears "broken/blocked" when a user installs a downloaded APK. **[Documented]** ([Android Restricted Settings help](https://support.google.com/android/answer/12623953)) |
| **`accessibilityDataSensitive` vs. `FLAG_SECURE`** | **Conflated / overly broad** | Separate these two mechanisms! **`FLAG_SECURE`** is a window-level flag protecting *visual output* (blocks screenshots, `MediaProjection`, recents previews, and non-secure displays — rendering secure content black/omitted). **`accessibilityDataSensitive`** (API 34+, expanded in Android 16) is a *view/accessibility-layer* protection restricting node access and programmatic interactions (`performAction` / injected gestures) from services that are **not** legitimate `isAccessibilityTool="true"` tools. A black screenshot does not prove the node tree is empty, and an unreadable sensitive view is not the same bug as `FLAG_SECURE`. **[Documented]** ([`FLAG_SECURE` reference](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE), [`accessibilityDataSensitive` reference](https://developer.android.com/reference/android/view/View#attr_android:accessibilityDataSensitive)) |
| **UI Automator vs. ADB vs. normal installed app** | **Accurate, missing critical coexistence trap** | UI Automator (`androidx.test.uiautomator`) runs under instrumentation (`AndroidJUnitRunner`) / shell trust, not inside an ordinary consumer app. **Missing trap (affects Grok's ADB diagnostic bench too):** by default, `UiAutomation` **suppresses/tears down active `AccessibilityService` instances** unless `FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES` is passed! Running `uiautomator` simultaneously as an "independent oracle" while measuring a live AccessibilityService can *cause* the service disconnect you are investigating. Run it **sequentially** (baseline dump first, stop, then test the service) or explicitly handle the suppression flag. **[Documented]** ([UI Automator docs](https://developer.android.com/training/testing/other-components/ui-automator), [`UiAutomation` API](https://developer.android.com/reference/android/app/UiAutomation#FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)) |
| **MediaProjection consent & FGS rules** | **Incomplete** | On Android 14 (API 34)+, every capture session requires fresh user consent via `createScreenCaptureIntent()`; the returned result `Intent` is **single-use** (reusing it throws `SecurityException`, as does calling `createVirtualDisplay()` twice on one projection instance). The app must hold `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PROJECTION`, declare `android:foregroundServiceType="mediaProjection"`, and call `startForeground()` **before** `getMediaProjection()`. Android 14 also supports single-app capture; Android 15 can stop sessions on keyguard lock, so apps must handle `MediaProjection.Callback.onStop()`. **[Documented]** ([MediaProjection guide](https://developer.android.com/media/grow/media-projection), [Android 14 FGS types](https://developer.android.com/about/versions/14/changes/fgs-types-required), [Android 15 FGS changes](https://developer.android.com/develop/background-work/services/fgs/changes)) |
| **Background execution, BAL & OEM lifecycle** | **Accurate but omits BAL** | Beyond Doze/App Standby and OEM battery killers, **Background Activity Launch (BAL)** restrictions (Android 10+, hardened in Android 14/15) block background apps from launching arbitrary activities without explicit user/exemption paths. Holding an `AccessibilityService` does not provide blanket exemption for background launches in every scenario; use explicit user-initiated context or supported intents/notifications. **[Documented]** ([BAL restrictions](https://developer.android.com/guide/components/activities/background-starts), [Background work overview](https://developer.android.com/develop/background-work)) |
| **Shizuku privilege boundary** | **Accurate** | Shizuku brokers selected Binder/system APIs under `shell` (ADB) or `root` identity via a user-started server. In non-root mode (Wireless Debugging), the ADB-backed server **stops on every device reboot** and must be manually restarted (pairing typically persists). It does not bypass Android security, Play policy, or OS compatibility breaks on hidden APIs. **[Documented]** ([Shizuku documentation](https://shizuku.rikka.app/)) |
| **Android 16 `AppFunctions` (missing from report)** | **Omission (strategic context only)** | `android.app.appfunctions` / `androidx.appfunctions` (Android 16, API 36+) provides the official OS-mediated tool-calling path (analogous to on-device MCP) gated by `EXECUTE_APP_FUNCTIONS`, replacing screen scraping **only for apps that opt in**. It is irrelevant to fixing today's arbitrary-app PoC, but confirms the long-term architecture should keep Intents/structured actions above UI automation. **[Documented]** ([Android AppFunctions](https://developer.android.com/ai/appfunctions)) |
| **Grok's §2.2 note on OpenUltron** | **Accurate warning** | Any statement from public OpenUltron README summaries (e.g., Android 11+ Pilot Mode, 5-minute inactivity / screen-lock auto-disable) must remain labeled **[Inference / Hypothesis]** (or unverified public info) until the **exact installed commit/APK** is inspected. |

*Note on `GPT_HANDOFF.md` vs. `DISCUSSION_REPORT.md`:* `GPT_HANDOFF.md` adopts Grok's `10–15 s` freshness number and "Settings + ADB first" unconditionally as settled instructions. Treat those strictly as **starting proposals**, not proven facts — the nuanced resolutions below govern.

---

## 3. Resolution of design disagreements

### 3.1 ADB + known Settings screen first, or custom 2-screen test APK first?
**Decision (`[Proposal]`): Sequential — ADB + known Settings screen FIRST, custom 2-screen test APK only if needed for Experiment 3.**
- **Why Settings + ADB wins for Step 1:** Zero build/sign/install overhead. It answers the single most important gating question (*"Is this device's accessibility tree inspectable and tappable at all?"*) in under 30 minutes.
- **Trade-off to manage:** Android Settings varies by OEM skin (Pixel vs. Samsung vs. Xiaomi), contains personal/device identifiers in *About phone* (redact before sharing!), and cannot reliably inject slow loads, custom dialogs, or disabled states on demand.
- **When to introduce a tiny test APK:** Only *after* Step 1 passes, *and* only if you want deterministic fault injection (artificial 3-second load delay, blocking dialog, dynamic counter, `FLAG_SECURE` test screen) without risking accidental changes in real device settings.

### 3.2 What should be tested *before* writing or refactoring an `AccessibilityService`?
**Decision (`[Proposal]`):**
1. **Install provenance & permissions check** (was APK installed via `adb install` or manual sideload? Is Restricted Settings unlocked? Is the service listed in `enabled_accessibility_services` and actually bound — not killed or timed out?).
2. **Sequential ADB baseline** on one harmless Settings pane (e.g., *Display* or *Sound*, avoiding sensitive device serials): confirm whether `uiautomator dump` exposes stable `resource-id` / `content-desc` / `text` and whether `input tap` changes the screen cleanly.
3. **One minimal live check of the existing Ultron build** (if already installed) capturing redacted `logcat` during the *exact* failure moment — before building a replacement controller.

### 3.3 How should observation freshness be measured and enforced when an LLM is involved?
**Decision (`[Proposal]`): Drop fixed universal millisecond guesses. Use two-layer validation.**
1. **Measure first, configure second:** Record real latency distributions (`p50`, `p95`, `max`) for (a) tree/screenshot capture, (b) planner/LLM turn, (c) action dispatch, and (d) UI settle. Any `3 s` or `10–15 s` number is strictly a **starting hypothesis** until measured on your hardware/model.
2. **Enforce *identity* freshness at dispatch time, not just clock age:** Even a 1-second-old observation is stale if a notification shade or dialog popped up; conversely, a 12-second-old observation from a slow local Ollama model is *still safe* on a static Settings screen **if the foreground package, window identity, rotation/display metrics, and target node's semantic identity still match right before dispatch**.
3. **Keep screenshot-vs-tree skew visible, not silently fatal:** Record the monotonic capture timestamp delta between screenshot and node tree (`SystemClock.elapsedRealtime()`) and log when a window event fired in between. Reject automatically **only** if a `TYPE_WINDOW_STATE_CHANGED` / rotation / lock occurred between capture and dispatch (or for coordinate fallback where pixel alignment actually matters).

### 3.4 Minimum useful action/result contract for the first deterministic controller
**Decision (`[Proposal]`): Use Grok's compact structure, *plus three non-negotiable fields* (`risk`, `method`, `verified`).**

Neither the verbose contract from our first review (too much surface area for day one) nor Grok's bare 5-field result (drops *why* it passed and *which* method executed) hits the sweet spot. Use this minimal contract:

```json
// Request (first deterministic milestone)
{
  "action_id": "act-001",
  "observation_id": "obs-001",
  "op": "LAUNCH | CLICK_NODE | BACK | WAIT",
  "target": { "view_id": "...", "text": "...", "content_desc": "..." },
  "risk_class": "READ | NAVIGATION | IRREVERSIBLE",
  "post": { "package": "...", "must_appear": { ... }, "must_disappear": { ... } },
  "timeout_ms": 8000,
  "cancel_token": "tok-001"
}

// Result
{
  "action_id": "act-001",
  "status": "VERIFIED | FAILED | STALE | AMBIGUOUS | BLOCKED | TIMEOUT | CANCELLED",
  "stage": "precheck | dispatch | settle | verify",
  "method": "INTENT | NODE_ACTION | NONE",
  "dispatch_accepted": true,
  "new_observation_id": "obs-002",
  "elapsed_ms": 420,
  "error": null
}
```
*Why these three additions pay for themselves immediately:*
- `must_disappear` prevents false passes when a label already existed on the previous screen.
- `AMBIGUOUS` prevents silently clicking index `0` when two nodes share text/ID.
- `dispatch_accepted` separate from `status: "VERIFIED"` makes it structurally impossible to report "API returned true" as "task succeeded."
- `timeout_ms: 8000` is strictly a **starting hypothesis**; adjust from measured settle latency. Do **not** add retries for `IRREVERSIBLE` actions in the first milestone — fail closed and ask the user.

### 3.5 What should be verified independently, and what evidence proves success?
**Decision (`[Proposal]`):**
- **During experiments (testing reliability):** Always verify **outside** the controller's own code path — either a human watching the screen or a sequential post-run `adb shell screencap` / `dumpsys window` / `uiautomator dump` check. (Remember: avoid colliding `UiAutomation` with a live `AccessibilityService`!)
- **During runtime (in the controller itself):** Require a **fresh post-action observation** matching a **state delta** (`package` matches + `must_appear` present + `must_disappear` absent when defined). For known dynamic lists/counters/localized screens, verify **structural markers** (`view_id_resource_name`, activity/window title class, selected/checked boolean state) rather than brittle raw strings like `"3 items"` or `"Just now"`.
- **Never sufficient on its own:** `performAction() == true`, `dispatchGesture()` submission return value, or LLM self-report ("Done!").

### 3.6 What belongs in the first prototype vs. postponed?
- **Include in first prototype (`[Proposal]`):**
  - Explicit **Intents** (for launching the target app/screen).
  - **`AccessibilityService`** (semantic node retrieval + `performAction` + global Back; `takeScreenshot()` API 30+ optional if visual check needed, throttled against `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT`).
  - Deterministic **package allowlist**, **risk gate**, **single-flight execution** (no overlapping concurrent actions), and **cancellation**.
  - **ADB** strictly as offline setup/diagnostic/logcat harness.
- **Postpone until the deterministic single-task gate passes (`[Proposal]`):**
  - LLM/VLM planning in the execution loop, coordinate-based `dispatchGesture()` fallback, `MediaProjection` (high consent friction), **Shizuku** (reboot/setup fragility), **root** (excluded by `D-003`), **`AppFunctions`** (Android 16 opt-in ecosystem), voice wake-word loops, and multi-app workflows.

---

## 4. Ranked likely failure classes

Ranked by **general likelihood × diagnostic priority** for a typical Android AI automation agent. **Zero of these are confirmed in the user's specific Ultron installation.**

### Tier 1 — Environment & configuration (check FIRST — cheapest to rule out)
1. **Service not enabled, Restricted Settings block (manual sideload), or silently disconnected/killed** (`[Inference / Hypothesis]`): Highest payoff to check in 2 minutes. An `adb install` vs. browser-sideload mismatch or vendor battery killer completely explains "it just does nothing."
2. **Stale/wrong build or missing capability flags** (`[Inference / Hypothesis]`): Missing `canRetrieveWindowContent` / `canPerformGestures` / `canTakeScreenshot`, unguarded API-level calls, or app-side inactivity/lock auto-timeout.

### Tier 2 — Common architectural / implementation defects (most likely root cause if Tier 1 is clean)
3. **No closed-loop postcondition verification** (`[Inference / Hypothesis]`): Confusing `dispatch == true` with task completion produces both false successes and silent drift on step 2+.
4. **Observation-to-action staleness & timing mismatch** (`[Inference / Hypothesis]`): Acting mid-transition, reusing stale `AccessibilityNodeInfo` references, ignoring `TYPE_WINDOW_STATE_CHANGED` / `TYPE_WINDOW_CONTENT_CHANGED` storms, or failing to wait for quiescence.
5. **Brittle targeting (coordinates, un-scoped text, parent/child clickable mismatch)** (`[Inference / Hypothesis]`): On Android, the visible `TextView` often has `clickable=false` while its parent container has `clickable=true`; fixed coordinates break across DPI, rotation, IME, and edge-to-edge insets.
6. **Weak/inconsistent AI ↔ controller contract** (`[Inference / Hypothesis]`): Missing ambiguity checks, missing single-flight locking, un-typed errors, or retrying non-idempotent actions after slow responses.

### Tier 3 — Target-app & Android platform limitations (real ceilings, not bugs you can "prompt away")
7. **Sparse / virtual / inaccessible UI trees** (`[Inference / Hypothesis]`): WebViews, Canvas, games, Flutter/custom widgets exposing poor accessibility nodes.
8. **Protected surfaces (`FLAG_SECURE`, `accessibilityDataSensitive`) & consent gates** (`[Documented]`): Banking, password, auth, and permission screens are deliberately off-limits or opaque to non-tool automation.
9. **Background/OS lifecycle limits (BAL, Doze, MediaProjection single-use FGS rules, `takeScreenshot()` interval throttling)** (`[Documented]`): Real runtime friction across Android 13–16.
10. **Google Play policy restriction on autonomous `AccessibilityService` agents** (`[Documented]`): A *distribution* blocker rather than a single-tap bug — decisive for product direction.

### Tier 4 — Unrankable without the exact build and trace
- **Model/LLM grounding accuracy, local vs. cloud planner latency, and prompt-injection vulnerability** (`[Inference / Hypothesis]`): Cannot be ranked relative to controller bugs until the deterministic path is measured separately and one real failure trace is captured.

---

## 5. Final answer: why Ultron fails and what fixes it

*(Plain-language summary for a technically curious reader.)*

**Why it fails:**
An AI assistant that can look at a phone screen and tell you what button to press is solving the *easy half* of the problem. Operating Android reliably is harder because Android tightly guards screen reading and tapping for security, every app builds its screen differently, and screens change while the AI is still thinking. In plain terms, Ultron Android most likely fails for one or more mundane systems reasons rather than "weak AI": the control service is blocked, turned off, or killed by Android; the app grabs a stale or incomplete picture of the screen; it aims using fragile coordinates or text labels instead of real UI controls; it fires while an animation or popup is in the way; or it assumes a tap worked just because Android accepted the command. Meanwhile, **Play Store rules and Android protections (`Restricted Settings`, `FLAG_SECURE`, `accessibilityDataSensitive`)** deliberately prevent any general-purpose AI app from silently controlling every screen on a normal phone.

**What fixes it:**
1. **Use the least-fragile Android path available:** Direct app Intents/APIs first, semantic `AccessibilityService` actions second, and coordinate taps only as a tightly bounded last resort — **not** root, and **not** bypassing consent screens.
2. **Separate the "brain" from the "hands":** Keep a small, deterministic Android controller that enforces allowlists, risk checks, and cancellation in ordinary code. Let the AI suggest *one* bounded action against a *numbered snapshot* of the screen — never raw, unrestricted taps.
3. **Never trust a tap without checking the result:** Every action must re-read the screen and prove the expected change happened (and the old screen marker disappeared), stopping honestly whenever a screen is protected, ambiguous, or unchanged.
4. **Prove the hands work before testing the brain:** Isolate Android setup and execution using a simple, harmless deterministic test *before* blaming or tuning the AI model.

**What is known vs. likely vs. unproven:**
- **Known (`[Documented]`):** Android's security, policy, consent, Restricted Settings, `FLAG_SECURE`, `accessibilityDataSensitive`, `takeScreenshot` rate-limit, BAL, and `MediaProjection` constraints are real and enforced by the OS and Google Play.
- **Likely (`[Inference / Hypothesis]`):** The specific reliability failures come from lifecycle/permission friction, stale/incomplete observations, brittle targeting, and missing postcondition verification at the controller boundary.
- **Unproven (`[Observed]` = none yet):** Which exact stage is breaking in *your* installed Ultron build on *your* phone — no build info, source check, device spec, or failure trace exists in this repository yet.

---

## 6. What remains unknown

Nothing in this review establishes any of the following (do **not** guess or fill them in):
1. Exact `codeWithNitish01/OpenUltron` commit hash/tag, APK version/hash, and whether the installed APK matches public source.
2. Target device manufacturer, model, Android OS/API level, security patch, and OEM skin.
3. Installation route (`adb install` vs. browser/file-manager sideload) and exact Restricted Settings / battery-optimization / `enabled_accessibility_services` state.
4. Actual Kotlin code inside OpenUltron's AccessibilityService (XML flags, screenshot path, event handling, timeouts, retry logic, error reporting).
5. The exact failing user task, target app/version, and one redacted end-to-end failure trace (pre-observation → requested action → controller return → post-observation + `logcat`).
6. Measured planner latency (local vs. cloud) and whether the target deployment is personal/sideloaded only or Play-intended.

---

## 7. Smallest high-value next test

When moving from research to testing, run **one 20–30 minute, zero-code diagnostic** and save a redacted record under `EXPERIMENTS/`:

1. **Snapshot the setup (5 min):** Record device model, Android version/API, OEM skin, APK version/install method (`adb install` vs. sideload), battery optimization setting for Ultron, and the redacted output of:
   - `adb shell settings get secure enabled_accessibility_services`
   - `adb shell dumpsys accessibility` (check only whether Ultron's service is bound/connected — redact unrelated personal data).
2. **Capture one *real* baseline observation sequentially (10 min):** Open one harmless Android Settings pane (e.g., *Settings → Display*, avoiding device serial numbers in *About phone*), run `adb shell uiautomator dump` + `adb shell screencap -p` (confirming `AccessibilityService` is **not** being collided with during the dump), and inspect whether target items have usable `resource-id` / `content-desc` / `text` and which ancestor node is actually `clickable="true"`.
3. **Attempt one harmless navigation + capture one failure trace (10 min):** Run one tap via `adb shell input tap` (confirming the screen *can* navigate), then reset back to the start screen and trigger the **single simplest failing action in your actual Ultron build** while capturing redacted `logcat` + before/after screenshots.

**Why this single test is the highest leverage:** In under 30 minutes, with zero new code, it cleanly separates **(a) setup/lifecycle/Restricted Settings failure**, **(b) target-screen inaccessibility**, **(c) Ultron controller/dispatch bug**, and **(d) AI/planning failure** — giving GPT and the project owner actual evidence instead of another round of theory.

*(Safety reminder: redact serial numbers, emails, Wi-Fi names, IMEIs, notifications, tokens, and personal screenshots before committing anything to this public repository.)*

---

## 8. Primary sources

All official documentation checked/referenced (accessed `2026-12-27`, direct canonical URLs):

- Android Accessibility services guide: https://developer.android.com/guide/topics/ui/accessibility/service
- `AccessibilityService` API reference (`dispatchGesture`, `takeScreenshot`, `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT`, XML flags): https://developer.android.com/reference/android/accessibilityservice/AccessibilityService
- Google Play `AccessibilityService` API policy (`isAccessibilityTool`, autonomous vs. deterministic rule-based automation): https://support.google.com/googleplay/android-developer/answer/10964491
- Android Restricted Settings (Android 13+ sideloaded APKs): https://support.google.com/android/answer/12623953
- `View` `accessibilityDataSensitive` attribute/protection: https://developer.android.com/reference/android/view/View#attr_android:accessibilityDataSensitive
- `WindowManager.LayoutParams.FLAG_SECURE`: https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE
- `UiAutomation` API (`FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES`): https://developer.android.com/reference/android/app/UiAutomation#FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES
- Android UI Automator testing framework: https://developer.android.com/training/testing/other-components/ui-automator
- Android MediaProjection guide: https://developer.android.com/media/grow/media-projection
- Android 14 Foreground service types required: https://developer.android.com/about/versions/14/changes/fgs-types-required
- Android 15 Foreground service changes: https://developer.android.com/develop/background-work/services/fgs/changes
- Android Background Activity Launch (BAL) restrictions: https://developer.android.com/guide/components/activities/background-starts
- Android Background work overview: https://developer.android.com/develop/background-work
- Android Intents and intent filters: https://developer.android.com/guide/components/intents-filters
- Android AppFunctions (Android 16 / API 36+): https://developer.android.com/ai/appfunctions
- Shizuku official documentation: https://shizuku.rikka.app/
- Referenced OpenUltron repository (from `Problem.md`): https://github.com/codeWithNitish01/OpenUltron
