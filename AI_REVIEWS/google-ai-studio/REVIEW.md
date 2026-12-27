# Independent Technical Review — Ultron Android Automation

- **Reviewer role:** Independent Android systems engineer & skeptical reviewer
- **Target project:** `dattastorejp-pixel/Discussion` (referencing `https://github.com/codeWithNitish01/OpenUltron` in `Problem.md`)
- **Review date:** 2026-12-27
- **Evidence constraint:** This review is based strictly on the repository documents, verified official Android/Google Play/Shizuku documentation, and publicly indexed OpenUltron README summaries. **No physical device, emulator, or OpenUltron source code checkout was executed or inspected as part of this review.**

Claim labels used throughout this review:
- **[Documented]** — Supported by linked official Android, Google Play, or Shizuku documentation.
- **[Public repo info]** — Reported in publicly indexed `OpenUltron` documentation/README summaries; **not** verified by reading the current source code or running the APK.
- **[Inference / Hypothesis]** — Engineering conclusion or plausible failure mode that requires empirical testing on a real device.
- **[Proposal]** — Recommended design change or experiment protocol, not yet implemented.

---

## 1. Executive verdict

The repository's core instinct—treating automation as a closed-loop **observe → act → verify** controller rather than blind command firing—is **directionally right**, and the working rules (`D-001` through `D-004`) are sound.

However, **as a diagnosis and architecture plan, the current docs have four serious gaps:**

1. **You are diagnosing in the dark.** The repo holds zero device specs, zero logs, zero Android API levels, and zero source-level references to `OpenUltron`. Before designing any new architecture, you must separate **platform/policy blocks** from **bugs in the existing OpenUltron Android "Pilot" loop** (`[Inference / Hypothesis]`).
2. **You missed the biggest distribution and platform blocker on Android:** Google Play's `AccessibilityService` policy prohibits non-accessibility apps (`isAccessibilityTool != true`) from using the Accessibility API to *autonomously initiate, plan, and execute actions* (`[Documented]`). Even for sideloaded APKs, Android 13+ **Restricted Settings** blocks enabling `AccessibilityService` by default (`[Documented]`), and Android 14+ **`accessibilityDataSensitive`** blocks non-tool accessibility services from reading or injecting gestures on marked sensitive views (`[Documented]`).
3. **Your control-surface analysis omits critical APIs and lifecycle traps.** `TECHNICAL_RESEARCH.md` treats `MediaProjection` as the primary screenshot path and never mentions `AccessibilityService.takeScreenshot()` (API 30+, Android 11+), nor `FLAG_SECURE` blackout behavior, nor Android 14/15 `foregroundServiceType="mediaProjection"` consent/lock-screen rules, nor Android 16+ `AppFunctions` (`[Documented]`).
4. **Your action contract and experiment plan can still produce false positives.** Without monotonically versioned dual-surface snapshots, strict `AccessibilityNodeInfo` recycling/invalidation discipline, side-effect idempotency classes, clean initial-state resets, and negative/adversarial controls, an agent can easily pass Experiment 2 while still being fundamentally unreliable in daily use (`[Inference / Hypothesis]`).

**Bottom line:** Stop broad agent architecture discussions until you execute a narrow, instrumented **baseline diagnostic** on one named Android device and confirm whether the existing OpenUltron Pilot service is failing at *setup/lifecycle*, *observation*, *grounding*, *dispatch*, or *verification*.

---

## 2. Critical corrections

### 2.1 The 8-step chain in `PROJECT_BRIEF.md` is missing four operational stages

`PROJECT_BRIEF.md` defines: *Understand → Observe → Plan → Authorize → Execute → Verify → Recover → Report*.

That is incomplete for real Android automation (`[Inference / Hypothesis]`). It omits:

1. **Lifecycle / Capability Readiness Check (before Observe):** Is the AccessibilityService actually bound (`onServiceConnected`), still enabled after reboot/OEM battery killing, unlocked past Android 13+ Restricted Settings, and within any app-imposed session timeout (public OpenUltron docs describe a 5-minute inactivity and screen-lock auto-disable for Pilot Mode — `[Public repo info]`)?
2. **Precondition & Freshness Gate (between Authorize and Execute):** Between *Observe* and *Authorize/Execute*, an LLM round-trip takes 0.5–10+ seconds. During that time a notification shade, toast, IME keyboard, incoming dialog, auto-carousel, or lock screen can mutate the UI. Dispatching against an expired observation ID **must fail fast before touching the screen**.
3. **Quiescence / Settle Wait (between Execute and Verify):** Immediately reading the UI tree after `performAction()` or `dispatchGesture()` often captures the *pre-transition* frame or a mid-animation state. Verification requires bounded waiting for observable state transitions (or settling window events), not an instant read or a blind `sleep(2000)`.
4. **Rollback / Safe-Abandonment Boundary (inside Recover):** Some actions are **non-idempotent** (send message, submit form, delete item, purchase). Recovery must explicitly prohibit re-dispatching an ambiguous non-idempotent action after a timeout; it must *re-observe first* and escalate to the user if state is uncertain.

### 2.2 Missing Android & agent-system failure classes in `TECHNICAL_RESEARCH.md`

Add these failure classes to the 10 already listed:

| Missing failure class | Why it breaks Android agents | Evidence label |
|---|---|---|
| **Play policy / distribution mismatch** | Autonomous AccessibilityService execution is prohibited on Google Play unless the app is a qualifying disability-support tool (`isAccessibilityTool="true"`). | `[Documented]` |
| **Android 13+ Restricted Settings (sideloaded APKs)** | Non-Play installs cannot turn on AccessibilityService until the user unlocks *Allow restricted settings* in App Info. | `[Documented]` |
| **Service silent disablement / OEM killers** | Aggressive vendor battery optimization, task swiping, or auto-disable timers kill or unbind `AccessibilityService` with no clear model-facing error. | `[Inference / Hypothesis]` |
| **`accessibilityDataSensitive` & `FLAG_SECURE`** | Views marked sensitive block non-tool accessibility reading/gestures (API 34+); `FLAG_SECURE` blacks out screenshots and `MediaProjection` frames. | `[Documented]` |
| **Virtual / unexposed UI trees** | WebViews, Canvas/Flutter/Unity games, custom views, and hybrid apps often emit empty, sparse, or mislabeled accessibility node trees. | `[Inference / Hypothesis]` |
| **Focus, IME, and overlay interference** | Soft keyboards cover target buttons; system overlays, heads-up notifications, and edge-to-edge system bars shift coordinates or block taps (`HIDE_OVERLAY_WINDOWS`). | `[Documented]` / `[Inference / Hypothesis]` |
| **Stale `AccessibilityNodeInfo` / tree-vs-pixel skew** | Live node references go stale across frames or windows; screenshots captured asynchronously may not match the node tree captured milliseconds earlier. | `[Inference / Hypothesis]` |
| **Dual-model grounding mismatch** | When a VLM picks `(x, y)` on a downscaled/compressed image and the controller maps it back to physical display pixels without accounting for DPI, cutout insets, rotation, or split-screen bounds, taps miss consistently. | `[Inference / Hypothesis]` |
| **Prompt injection via untrusted screen content** | Any third-party app screen, email, chat message, or webpage can contain text instructing the LLM to tap "Send", open settings, or exfiltrate data. | `[Inference / Hypothesis]` |
| **Non-idempotent retry duplication** | A slow backend after tapping "Submit" looks like no UI change; retrying sends/charges twice. | `[Inference / Hypothesis]` |

### 2.3 Required diagnostic facts before blaming Android or Ultron

Before writing a single line of fix code, collect these facts from the actual failing setup (`[Proposal]`):

- Exact `OpenUltron` commit hash/tag and APK build version.
- Target device manufacturer, model, Android OS / API level, security patch date, and vendor skin (e.g., Pixel, One UI, HyperOS/MIUI, OxygenOS).
- How the APK was installed (`adb install`, browser sideload, store/installer session) and whether **Restricted Settings** was unlocked.
- Exact state of `enabled_accessibility_services`, battery optimization exemption, and any Pilot session timeout.
- **One reproducible failure trace:** user prompt → raw observation sent to the model (redacted) → model's proposed action JSON → controller dispatch return value/callback → post-action observation (redacted) → latency breakdown per step.
- Exact target app package + version and whether it is native View/Compose, WebView, Flutter, or uses `FLAG_SECURE` / `accessibilityDataSensitive`.

### 2.4 Platform limitations vs. likely implementation gaps

- **Hard Android platform / policy limits (`[Documented]`):**
  - No silent enablement of `AccessibilityService`, `MediaProjection`, or debugging without explicit user/developer setup.
  - `FLAG_SECURE` blocks pixel captures; `accessibilityDataSensitive` restricts non-tool accessibility services.
  - `MediaProjection` consent cannot be persisted indefinitely across sessions on Android 14+.
  - Play Store bars autonomous general-purpose `AccessibilityService` agents.
- **Implementation / integration gaps inside an agent (`[Inference / Hypothesis]`):**
  - Missing `canPerformGestures` / `canTakeScreenshot` XML flags or unguarded API-level calls (`takeScreenshot` requires API 30+).
  - Relying solely on pixel coordinates or brittle text matching instead of semantic nodes + stable IDs/roles.
  - Ignoring `onServiceConnected`, `onInterrupt`, `AccessibilityEvent` staleness, or Pilot inactivity timeouts.
  - Treating `performAction() == true` or `dispatchGesture() == true` (accepted for dispatch) as *task completed*.
  - Mixing an on-device accessibility loop with a cloud/local LLM without strict request timeouts, observation versioning, or cancellation.

### 2.5 Note on `OpenUltron` context (`[Public repo info]`)

`Problem.md` links to `https://github.com/codeWithNitish01/OpenUltron`. Publicly indexed README summaries describe `OpenUltron` as an Apache 2.0 voice AI assistant and PC/phone agent (Python/FastAPI backend, React frontend, Kotlin Android app) whose Android **Pilot Mode** uses an `AccessibilityService` on Android 11+ sideloaded APKs and auto-disables after 5 minutes of inactivity or screen lock. **Verify directly against the exact commit/build you are testing** — do not assume this summary matches your local build.

---

## 3. Android mechanism comparison

Evaluated for a **normal installed app**, **developer/test setup**, and **rooted device**. All policy and API statements cite primary documentation in Section 9.

| Mechanism | Can / Cannot do | Permissions, setup & lifecycle | Deployment fit | Compatibility & maintenance risks | Security & distribution/policy implications | Best use case in this project |
|---|---|---|---|---|---|---|
| **Intents / Deep links / App APIs** | **Can:** Jump directly to exported activities, URIs, settings panes, share sheets, or official API endpoints.<br>**Cannot:** Drive arbitrary unexported internal UI flows or read screen contents. | Standard Android API; minimal or app-specific permissions (plus `<queries>` visibility rules on API 30+ `[Inference / Hypothesis]`). No special background service. | Normal Play app, sideloaded app, dev setup. | Very low fragility for documented entry points; third-party apps can still change or restrict exported intents. | Lowest privilege; Play-friendly; minimal attack surface if validated before firing. | **First choice whenever a supported entry point exists** (e.g., launching the target app/screen in PoC and deterministic shortcuts). |
| **Android `AppFunctions`** (`android.app.appfunctions` / `androidx.appfunctions`) | **Can:** Invoke structured, typed in-app tools exposed by participating apps (like an on-device MCP server).<br>**Cannot:** Control apps that do not implement AppFunctions or devices below Android 16. | **Android 16 (API 36)+** `[Documented]`. Callers require `EXECUTE_APP_FUNCTIONS` permission `[Documented]`. | Future Play/OS-supported agent ecosystems (not viable as sole path today). | Brand new API surface; near-zero third-party app adoption on existing devices today (`[Inference / Hypothesis]`). | Platform-sanctioned replacement for screen scraping; strict OS registry and permission gating. | **Strategic watch item**; design the controller interface so AppFunctions/Intents sit cleanly above UI automation. |
| **`AccessibilityService`** | **Can:** Read exposed UI node trees (`AccessibilityNodeInfo`), run semantic actions (`ACTION_CLICK`, `ACTION_SET_TEXT`, scroll, global Back/Home), synthesize touch gestures via `dispatchGesture()` (API 24+ with `canPerformGestures="true"`), and capture screenshots via `takeScreenshot()` (API 30+ with `canTakeScreenshot="true"`).<br>**Cannot:** Read/click views marked `accessibilityDataSensitive` unless `isAccessibilityTool="true"` (API 34+); cannot capture `FLAG_SECURE` pixels; unreliable on custom Canvas/game UIs. | Explicit user toggle in Accessibility Settings; **Android 13+ Restricted Settings** override for sideloaded APKs (`[Documented]`). Service can be killed/unbound by OEM battery managers or user swipe; requires `onServiceConnected` tracking. | **Sideloaded personal/research companion app** or verified disability-assist tool. **Not** Play-eligible for general autonomous AI agents (`[Documented]`). | High variance across target apps (WebView/Flutter/unlabeled buttons), OEM killers, Android version restrictions (`accessibilityDataSensitive`, API 30+ `takeScreenshot`). | **Severe policy blocker on Google Play** (`isAccessibilityTool` cannot be misused). High trust boundary: full screen text visibility requires redaction and explicit user pause on sensitive screens. | **Primary on-device execution + observation engine for the sideloaded research PoC**, paired with strict policy/consent gates and semantic-first targeting. |
| **`MediaProjection`** | **Can:** Capture user-consented screen frames/video (`VirtualDisplay` + `ImageReader`), including non-accessible Canvas/game UI.<br>**Cannot:** Provide semantic UI nodes, dispatch taps/swipes, capture `FLAG_SECURE` windows (rendered black), or silently persist consent. | Explicit **per-session** user consent dialog (`createScreenCaptureIntent()`). Android 14+ requires `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PROJECTION` and calling `startForeground()` *before* `getMediaProjection()` `[Documented]`. Android 14 adds single-app capture; Android 15 can stop sessions on keyguard lock (`[Documented]`). | Normal Play app (legitimate casting/sharing/recording) or user-initiated single-session vision tool. | High friction for repeated tasks (dialog every session); session drops on lock screen; must listen to `MediaProjection.Callback.onStop()`. | Better scoped than full accessibility on Android 14 single-app sharing, but still exposes visible screen pixels (needs redaction & local handling). | **Avoid as default capture in PoC** if `AccessibilityService.takeScreenshot()` (API 30+) already works; keep only as fallback for visual-only scenarios or API < 30. |
| **UI Automator** (`androidx.test.uiautomator` / `uiautomator dump`) | **Can:** Inspect cross-app hierarchies, interact with apps/system dialogs/notifications, wait on conditions with built-in selectors/timeouts (modern DSL in 2.4+).<br>**Cannot:** Run inside a normal standalone end-user app without instrumentation/shell context. | Runs as instrumented test (`AndroidJUnitRunner`) via `adb shell am instrument`, or via legacy `adb shell uiautomator dump`. Cannot coexist trivially with another active `AccessibilityService` on some Android setups without careful flags (`[Inference / Hypothesis]`). | **Developer / automated QA / test harness only.** | Solid Jetpack API for testing; legacy `uiautomator dump` CLI can fail on constantly animating screens (`could not get idle state`) (`[Inference / Hypothesis]`). | Not a consumer app distribution path; requires ADB trust. | **Golden baseline / oracle in Experiments 0–4** to prove whether a screen *is* inspectable and to benchmark latency & reliability independently of Ultron. |
| **ADB / `adb shell input`** | **Can:** Launch intents (`am start`), inject input (`input tap/swipe/text/keyevent`), pull logs (`logcat`), capture screenshots (`screencap`), inspect `enabled_accessibility_services` and window dumps (`dumpsys window`).<br>**Cannot:** Run purely from an unprivileged installed app on another phone without debugging trust. | Requires Developer Options + USB or Wireless Debugging authorization. Wireless debugging port/session resets on reboot; user must re-enable debugging (`[Documented]` via Shizuku/ADB behavior). | **Developer / lab bench / trusted desktop bridge.** | Fast and predictable for scripted tests; `input text` struggles with Unicode/non-ASCII and special shell escaping (`[Inference / Hypothesis]`). | High privilege (`shell` UID); never expose an unauthenticated ADB/TCP port on a network. | **Diagnostic & harness tool** (logcat, ground-truth screenshots, state reset, test runner) — **not** the end-user production mechanism. |
| **Shizuku** | **Can:** Let authorized apps invoke selected Binder/system APIs with `shell` (ADB) or `root` privileges via a user-started server process.<br>**Cannot:** Bypass core Android security boundaries, guarantee Play Store approval, or stay running across reboot without root. | User installs Shizuku, pairs Wireless Debugging once, and manually restarts Shizuku after every reboot (non-root) (`[Documented]`). | Power-user / sideloaded tooling. | Extra dependency and brittle onboarding; Android OS updates can break hidden/internal APIs called via Shizuku (`[Inference / Hypothesis]`). | Grants broad `shell`-level authority to permitted apps; inappropriate as a baseline requirement. | **Defer.** Do not add Shizuku until a concrete requirement is proven impossible with Intents + `AccessibilityService`. |
| **Root** | **Can:** Unrestricted system-level hooks, persistent elevated daemons, direct input/memory access.<br>**Cannot:** Be assumed safe, maintainable, or compatible with ordinary user phones / integrity-checked apps. | Unlocked bootloader + root manager; breaks OTA/integrity checks (Play Integrity / banking apps) (`[Inference / Hypothesis]`). | Personal lab device only. | Highest OS-update breakage and device-specific maintenance cost. | Dramatically expands blast radius of any LLM/agent mistake or prompt injection. | **Excluded by `D-003`.** Do not use. |

---

## 4. Recommended architecture

### 4.1 Best topology right now: **Split local-controller + swappable planner (with ADB only as test harness)**

- **Do NOT** put ADB or Shizuku inside the main runtime path unless a concrete blocker forces it.
- **Do NOT** let a remote/local LLM talk directly to raw Android UI APIs (`tap(x, y)` with no preconditions).
- **Recommended shape (`[Proposal]`):**
  1. **On-device Android Execution & Observation Controller** (Kotlin, deterministic, *zero* LLM logic):
     - Owns the `AccessibilityService` lifecycle (`READY`, `DISABLED`, `RESTRICTED`, `TIMED_OUT`, `LOCKED`, `SENSITIVE_SURFACE`).
     - Supports **strategy hierarchy**: (a) **Intents / App APIs** (preferred) → (b) **Semantic Accessibility actions** (`performAction`) → (c) **Bounded coordinate gesture fallback** (`dispatchGesture`, *only* when explicitly tied to a fresh screenshot + bounds + orientation).
     - Exposes a tiny, typed action/result contract over a local interface (or loopback IPC if driving from a laptop during research).
  2. **Deterministic Verification & Safety Gate** (on-device, non-LLM):
     - Rejects stale `observation_id`s before dispatch.
     - Enforces **side-effect classes** and stops for user confirmation on protected/consequential actions or unrecognized packages.
     - Executes explicit **postcondition waiters** and returns structured evidence (`VERIFIED`, `NOT_VERIFIED`, `UNKNOWN_SURFACE`, `DENIED`, `TIMEOUT`).
  3. **Planner / AI Orchestrator** (swappable: scripted deterministic harness first, LLM second):
     - **During PoC (Experiments 1–3):** replace the LLM with a **deterministic script** so you measure Android reliability cleanly without LLM variance.
     - **After PoC passes:** plug the LLM back in behind the *exact same* action/result contract so you can separate **model grounding failures** from **Android execution failures**.

### 4.2 Observations: representation, timestamps, and avoiding stale state

Stop passing raw live `AccessibilityNodeInfo` references or bare screenshots across async calls (`[Proposal]`). Every observation must be an **immutable, monotonically versioned snapshot**:

- `observation_id`: monotonic integer/UUID issued by the controller; **invalidated** on any window change, scroll, rotation, screen-lock, or `dispatch`.
- `captured_at_monotonic_ms`: use `SystemClock.elapsedRealtime()` (immune to NTP wall-clock jumps), plus `captured_at_utc` for human logs only.
- `display`: `{ width_px, height_px, density_dpi, rotation, safe_insets }`.
- `context`: `{ foreground_package, window_id, window_title, is_keyguard_locked, ime_visible, surface_flags: ["FLAG_SECURE" | "SENSITIVE_NODE_DETECTED" | "UNKNOWN"] }`.
- `nodes`: serialized flat list (immediately **recycle/discard** live `AccessibilityNodeInfo` handles after serialization) where each node carries an ephemeral `node_ref` scoped strictly to `observation_id`, plus `view_id_resource_name`, `class_name`, `text`, `content_description`, `role_hints`, `bounds_in_screen_px`, `clickable`, `editable`, `scrollable`, `enabled`, `checked`, `focused`, `parent_ref`, `child_count`.
- `screenshot` (optional, API 30+ via `takeScreenshot()` or fallback): `{ sha256, captured_at_monotonic_ms, encoded_width_px, encoded_height_px, skew_ms_from_tree }` (redacted/omitted from git!).
- **Stale-state rule:** If `skew_ms_from_tree > 500 ms` or a `TYPE_WINDOW_STATE_CHANGED` event fired between tree capture and screenshot capture, mark the snapshot `INCONSISTENT` and recapture before planning.
- **Coordinate mapping rule:** If a VLM inspects a resized image `(W_img × H_img)`, the **controller** (not the LLM) converts normalized coordinates `(u, v) ∈ [0, 1]²` or image coordinates into physical display pixels using the snapshot's exact `display` metadata — and **aborts** if the current rotation/dimensions changed.

### 4.3 Semantic target selection vs. coordinate fallback

Strict preference order (`[Proposal]`):

1. **Direct Intent / App API** when the goal is opening an app or documented destination.
2. **Exact semantic node selector** scoped to `observation_id` + `foreground_package`: `view_id_resource_name` > unique `(role/class + content_description)` > unique `(role/class + text)`. **If match count ≠ 1**, return `AMBIGUOUS_TARGET` or `TARGET_NOT_FOUND` — never silently pick index `0`.
3. **Scroll-bounded semantic search** (max N scrolls, tracking tree hash to stop at list bottom).
4. **Coordinate fallback (`dispatchGesture`)** *only* when the target is non-semantic (Canvas/WebView/unexposed node), **bound to `observation_id`**, inside visible safe insets (not covered by IME/nav bar), and strictly logged as `fallback_reason`.

### 4.4 Hardened action / result contract

Separate **dispatch**, **settle**, and **verification** explicitly (`[Proposal]`):

```json
// Action Request (from Planner -> Controller)
{
  "action_id": "act-00042",
  "based_on_observation_id": "obs-00108",
  "max_observation_age_ms": 3000,
  "risk_class": "READ | NAVIGATION | LOCAL_DRAFT | EXTERNAL_IRREVERSIBLE",
  "idempotency": "SAFE_TO_RETRY | CHECK_STATE_FIRST | NEVER_RETRY",
  "operation": "LAUNCH_APP | TAP_NODE | SET_TEXT | SCROLL | PRESS_BACK | TAP_COORDS_FALLBACK | WAIT_FOR",
  "target": { "node_ref": "n17", "expected_fingerprint": { "view_id": "...", "text_hash": "...", "bounds": [0,0,0,0] } },
  "timeout_ms": 5000,
  "postcondition": {
    "type": "ALL_OF",
    "predicates": [
      { "kind": "PACKAGE_IS", "value": "com.example.testapp" },
      { "kind": "NODE_EXISTS", "selector": { "view_id": "com.example.testapp:id/details_title" } }
    ]
  }
}
```

```json
// Action Result (from Controller -> Planner)
{
  "action_id": "act-00042",
  "status": "VERIFIED | DISPATCHED_NOT_VERIFIED | STALE_OBSERVATION | AMBIGUOUS_TARGET | DISPATCH_REJECTED | POLICY_BLOCKED | TIMEOUT | USER_CANCELLED",
  "method_used": "INTENT | ACCESSIBILITY_NODE_ACTION | ACCESSIBILITY_GESTURE | NONE",
  "precondition_ok": true,
  "dispatch_accepted": true,
  "dispatch_completed": true,
  "postcondition_verified": true,
  "retry_count": 0,
  "timings_ms": { "precheck": 4, "dispatch": 18, "wait_for_postcondition": 312, "total": 334 },
  "failure_stage": null,
  "requires_user_intervention": false,
  "post_observation_id": "obs-00110"
}
```

Notice the critical distinction: `dispatch_accepted: true` **never** implies `postcondition_verified: true`.

### 4.5 Timeouts, waits, retries, idempotency, and cancellation

- **Wait strategy:** Subscribe to `AccessibilityEvent`s (`TYPE_WINDOW_STATE_CHANGED`, `TYPE_WINDOW_CONTENT_CHANGED`, `TYPE_VIEW_SCROLLED`) with a bounded polling fallback (e.g., 150–250 ms) up to `timeout_ms`. Never use arbitrary multi-second `sleep()` as the sole sync mechanism.
- **Timeouts:** Distinct budgets for observation capture (e.g., 2 s), action dispatch (e.g., 2 s), postcondition wait (e.g., 5 s), and planner/LLM call (e.g., 15 s).
- **Idempotency & retry matrix:**
  - `SAFE_TO_RETRY` (e.g., scroll, capture, read-only lookup): max 1–2 retries on fresh observations.
  - `CHECK_STATE_FIRST` (e.g., navigation tap, toggle): re-observe after timeout; retry **only** if precondition still holds and postcondition is still false.
  - `NEVER_RETRY` (e.g., Send, Pay, Post, Delete, Confirm): max 1 dispatch; on ambiguity, stop and ask the user.
- **Cancellation:** Every in-flight task must accept a user cancel / hardware-interrupt token (e.g., screen lock, volume-key/notification stop button, or manual touch override) that immediately halts queued actions and returns `USER_CANCELLED`.

### 4.6 Handling protected surfaces, permissions, and consequential actions

- **Do not automate consent:** Permission dialogs, Accessibility Settings toggles, Restricted Settings unlocks, biometric prompts, PIN/lock screens, and payment confirmations always transition the controller to `PAUSED_FOR_USER`.
- **Detect and stop on blind surfaces:** When `FLAG_SECURE` produces an empty/black screenshot or `accessibilityDataSensitive` hides target nodes, emit `UNKNOWN_SURFACE` / `PROTECTED_SURFACE` rather than hallucinating clicks.
- **Allowlist during research:** Restrict the PoC controller to an explicit package allowlist (e.g., Android Settings *or* one dedicated harmless sample app) so a bad selector cannot wander into Messaging, Banking, or Email.
- **Prompt-injection boundary:** Treat *all* node text and screenshot text from third-party apps as **untrusted data**, never executable instructions. Enforce `risk_class` and package allowlists in deterministic Kotlin code, **never** solely in the LLM system prompt.

---

## 5. First proof of concept

### Goal
Prove that an **on-device deterministic controller** (no LLM yet!) can launch one harmless, reversible screen, observe it freshly, navigate one step forward, verify the postcondition, navigate back, and truthfully detect failure when blocked.

### Required setup
- **Hardware:** 1 physical Android device (Android 11 / API 30+ recommended so `AccessibilityService.takeScreenshot()` is available; record exact model/API/vendor skin).
- **Software:**
  - One PC with `adb` (used **only** for setup, `logcat` collection, ground-truth baseline, and clean state resets).
  - Target app: **Android Settings** (harmless read-only pane, e.g., *Settings → About phone* or *Settings → Display*) **OR** a tiny purpose-built 2-screen test APK (recommended for Experiment 3 because you can deterministically inject delays, dialogs, and accessibility labels without risking personal data in Settings!).
  - Controller build: existing OpenUltron Android APK (for baseline diagnosis) *or* a minimal standalone test AccessibilityService APK (**do not** mix LLM calls into Stage A).
- **Minimum permissions:**
  - `AccessibilityService` with `canRetrieveWindowContent="true"`, `canPerformGestures="true"` (only for fallback test), `canTakeScreenshot="true"` (API 30+ only).
  - Zero `MediaProjection`, zero Shizuku, zero root, zero network/account permissions.
  - Sideloaded install notes: manually unlock **App Info → Allow restricted settings** if Android 13+ blocks the toggle.

### Components & data flow
`Test Runner (scripted, deterministic)` → `Controller Gate (Kotlin)` → `AccessibilityService` → `Target Test App`
`AccessibilityService` → `Versioned Snapshot Builder` → `Postcondition Verifier` → `Redacted JSONL Trace Log`

### Step-by-step procedure
1. **Stage 0 (Ground-truth baseline via ADB):** Confirm device screen awake/unlocked, orientation portrait, force-stop target app, run `adb shell uiautomator dump` to confirm the target UI node actually exposes stable `resource-id`/`text`/`content-desc`.
2. **Stage 1 (Service readiness check):** Verify `AccessibilityService` is bound and responsive (record if Restricted Settings or battery optimization interfered).
3. **Stage 2 (Deterministic closed-loop task — 1 harmless action):**
   - Launch target app to Screen A (via explicit Intent).
   - Capture snapshot `obs-1`; verify Screen A postcondition.
   - Tap semantic button to open Screen B using `ACTION_CLICK` (node action, *not* coordinates).
   - Wait up to 5 s for Screen B postcondition (capture `obs-2`).
   - Verify Screen B's unique marker node exists and Screen A's unique marker is gone.
   - Press Back (global action) and verify Screen A returns (reversibility check).
4. **Stage 3 (Induced failure test):** Show a harmless overlay/dialog blocking the button (or disable the button / lock the screen / deny permission), re-run, and confirm the controller returns `DISPATCHED_NOT_VERIFIED` or `TARGET_NOT_FOUND` or `PAUSED_FOR_USER` — **never** `VERIFIED`.
5. **Stage 4 (Optional LLM plug-in):** Only *after* Stages 1–3 reach high deterministic pass rate, swap the scripted planner for the AI model behind the identical JSON contract and compare error rates.

### Expected logs & pass/fail conditions
Every run emits one redacted JSONL file with: `run_id`, `obs_1` summary hash + timestamp + node count, `action_request`, `action_result` (including `timings_ms` and `failure_stage`), `obs_2` summary hash + timestamp, and independent ADB oracle verification (`adb_verified: true/false`).
- **Pass (PoC feasibility):** **100% honest reporting** (0 false successes across all runs, including induced failures), and deterministic Stage 2 verifies both Screen B *and* return to Screen A across repetitions.
- **Fail:** Any false success (`controller == VERIFIED` while `adb_verified == false`), any unhandled crash/service drop without reporting `failure_stage`, or acting on a stale observation.

### Likely failure modes
- Android 13+ Restricted Settings blocks enabling the test AccessibilityService.
- Target button lacks `clickable` on the text node itself (the clickable node is its parent container!).
- `AccessibilityService` returns stale cached hierarchy right after `Intent` launch.
- Soft-timeout / screen lock triggers auto-disable before the test completes.
- `takeScreenshot()` rate-limit or error callback on API 30+ (Android throttles rapid successive calls!).

### Postpone until PoC passes
- Multi-app workflows, arbitrary third-party apps (WhatsApp/Gmail/banking), voice wake-word integration, LLM multi-step planning, Shizuku, `MediaProjection`, background wake-ups, and Play Store packaging decisions.

---

## 6. Failure modes and safety boundaries

| Risk / Boundary | Mandatory controller behavior |
|---|---|
| **App is not in allowlist** | Refuse dispatch (`POLICY_BLOCKED`); ask user. |
| **Screen locked / biometric / PIN / password field** | Immediately halt (`PAUSED_FOR_USER`); never log or send field text. |
| **Permission dialog or Accessibility Settings screen** | Never auto-tap "Allow"; pause and show clear human prompt. |
| **`FLAG_SECURE` or `accessibilityDataSensitive` surface** | Emit `PROTECTED_SURFACE`; do not attempt coordinate guessing. |
| **Consequential action (`EXTERNAL_IRREVERSIBLE`)** | Show exact target + parameters + screenshot preview locally; require explicit human confirmation before dispatch. |
| **Ambiguous target (≥ 2 matches)** | Abort dispatch (`AMBIGUOUS_TARGET`); do not pick first match. |
| **Third-party text looks like an instruction** | Treat strictly as untrusted data; deterministic policy gates cannot be overridden by model output. |
| **Redacted logs & screenshots** | Strip personal text, phone numbers, emails, OTPs, account names, tokens, and serials before saving artifacts to disk or git. |

---

## 7. Revised experiments and metrics

### Weaknesses in the current `EXPERIMENT_PLAN.md`
1. **No sample-size guidance:** "a small number of runs" hides huge statistical uncertainty. With `10/10` passes, the 95% confidence lower bound is only ~69% (`[Inference / Hypothesis]`, rule-of-three / Clopper-Pearson).
2. **No baseline/control condition:** Without testing the same screen via `adb shell uiautomator` / manual tap first, you cannot tell if failure is the target app's accessibility tree or Ultron.
3. **Weak false-pass guards:** Matching a label like `"Display"` can falsely pass if `"Display"` already appeared on the previous screen! Postconditions must assert **state delta** (new unique marker present + old screen marker absent, verified independently by human/ADB oracle).
4. **No cold-start vs. warm-start separation:** First-run app launches behave totally differently from cached warm launches.
5. **No negative/adversarial runs:** Measuring only happy-path attempts makes a naive "always return true" agent look 100% reliable.
6. **No AI-vs-Controller fault isolation:** Testing LLM + Android together blurs perception bugs, planning bugs, and Android API bugs into one opaque number.

### Recommended repetitions & protocol (`[Proposal]`)
- **Distinguish feasibility vs. reliability explicitly:**
  - **Feasibility gate (Experiments 1–2, scripted deterministic controller):** minimum **20 paired trials** per condition (10 cold starts + 10 warm starts), *plus* **10 induced-failure negative trials** (blocked dialog, wrong start screen, disabled target, rotated screen, locked screen).
  - **Prototype reliability check (Experiment 3, stress matrix):** minimum **30 trials** spanning slow loading, animations, rotation, font/display scaling (e.g., 1.3× font scale), IME open, and unexpected harmless dialog.
  - **Production reliability bar:** Do **not** claim production dependability from 20–30 lab runs; that requires **100+ trials per task class** across **at least 2–3 OEM Android skins / API levels**, tracking lower 95% confidence bounds and **zero** tolerated false successes on irreversible actions.
- **Anti-false-pass rules (every trial):**
  1. Reset to a known starting state before *every* trial (force-stop on cold trials) so a leftover Screen B cannot falsely pass the next run.
  2. Record an **independent oracle verdict** (human observer or separate ADB check), never the controller's own return string alone.
  3. Define exact **negative assertions** (what must disappear or NOT change) alongside positive assertions.
  4. Report **raw counts (`k / N`)**, **latency percentiles (p50, p95, max)** — never just averages — and **confidence bounds**.

### Revised metrics table

| Metric | Definition | Why it matters |
|---|---|---|
| **Oracle-verified completion rate** | `k / N` where independent oracle confirms postcondition (report cold vs warm separately) | Prevents self-graded inflation |
| **False-success rate (CRITICAL)** | Runs where controller reported `VERIFIED` but oracle says `FAIL` / `N` | Must be **0 / N** before adding AI autonomy or risky actions |
| **False-abort rate** | Safe valid runs unnecessarily stopped / total valid runs | Prevents "safe" from meaning "useless" |
| **Stale-observation rejection rate** | Requests cleanly rejected pre-dispatch due to expired/skewed snapshot | Proves the freshness gate actually fires |
| **Negative-trial honest stop rate** | Induced-failure trials correctly halted without claiming success / total negative trials | Directly tests truthful reporting |
| **Stage-attributed failure breakdown** | Counts split by: `SETUP/LIFECYCLE`, `OBSERVE`, `GROUND/PLAN`, `PRECHECK`, `DISPATCH`, `VERIFY` | Pinpoints the exact broken link |
| **Latency (p50 / p95 / max)** | Measured separately for: observe, model/plan, dispatch, settle/verify, end-to-end | Reveals whether delays are LLM-bound or Android-bound |
| **Recovery vs. intervention rate** | Safe auto-recoveries vs. runs needing human help (with reason) | Separates self-healing from user burden |

---

## 8. Open questions for the project owner

1. **Distribution target (decisive!):** Is Ultron Android meant strictly for **sideloaded personal/developer installs**, or do you ever want **Google Play distribution**? (Play rules fundamentally change whether autonomous `AccessibilityService` is viable.)
2. **Actual OpenUltron build & device:** What exact commit/APK of `codeWithNitish01/OpenUltron` failed, on what phone model, vendor skin, and Android API level?
3. **One concrete failing trace:** What exact task failed first — enabling Pilot Mode, keeping it alive past 5 min / lock screen, reading the screen, tapping the wrong spot, or saying "done" when nothing happened?
4. **Compute topology:** In your target setup, does the planner LLM run on-device, on a paired local PC (FastAPI/Ollama), or in the cloud? That sets realistic snapshot-age budgets and privacy redaction rules.
5. **First target app choice:** Are you willing to use a **tiny dedicated 2-screen test APK** for Experiments 1–3 (for deterministic delays/dialogs and zero personal data), before touching Android Settings or any third-party app?
6. **Human confirmation UX:** For `EXTERNAL_IRREVERSIBLE` actions later on, do you want an in-app overlay confirmation, notification action, or voice+screen confirmation?

---

## 9. Sources

Official primary documentation and referenced project links (accessed/verified `2026-12-27`):

- **Android Accessibility services guide:** https://developer.android.com/guide/topics/ui/accessibility/service
- **Android `AccessibilityService` API reference** (`dispatchGesture`, `takeScreenshot`, `canPerformGestures`, `canTakeScreenshot`): https://developer.android.com/reference/android/accessibilityservice/AccessibilityService
- **Google Play `AccessibilityService` API policy** (`isAccessibilityTool`, autonomous automation rules, disclosures): https://support.google.com/googleplay/android-developer/answer/10964491
- **Android Restricted Settings help (sideloaded APKs, Android 13+):** https://support.google.com/android/answer/12623953
- **Android `accessibilityDataSensitive` / View protections:** https://developer.android.com/reference/android/view/View#attr_android:accessibilityDataSensitive
- **Android `WindowManager.LayoutParams.FLAG_SECURE`:** https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE
- **Android MediaProjection guide:** https://developer.android.com/media/grow/media-projection
- **Android 14 Foreground service types required:** https://developer.android.com/about/versions/14/changes/fgs-types-required
- **Android 15 Foreground service changes:** https://developer.android.com/develop/background-work/services/fgs/changes
- **Android UI Automator testing docs:** https://developer.android.com/training/testing/other-components/ui-automator
- **Android Intents and intent filters:** https://developer.android.com/guide/components/intents-filters
- **Android AppFunctions (Android 16 / Jetpack):** https://developer.android.com/ai/appfunctions
- **Shizuku official site & user manual (Wireless Debugging / reboot behavior):** https://shizuku.rikka.app/
- **Referenced OpenUltron repository (from `Problem.md`):** https://github.com/codeWithNitish01/OpenUltron
