# Independent Reference Review — Granblue Automation (`android` + `pyautogui`)

- **Reviewer:** Google AI Studio
- **Date:** 2026-12-27
- **Target assignment:** `AI_STUDIO_HANDOFF.md` (Granblue Automation Reference Review)
- **Inspected commits (exact pinned SHAs):**
  - `steve1316/granblue-automation-android` @ `a14a14604bc95d9c4e766c3adba4cb46907ea3e9` (last pushed `2023-03-12`; **no `LICENSE` file detected**)
  - `steve1316/android-cv-automation-library` @ `3db74099fcaca3bae3cee0d5e5709c2f59309b00` (tag `1.1.15`, pinned by the Android app; **`GPL-3.0`**; note the library repo itself remains active upstream as of `2026-12-21`)
  - `steve1316/granblue-automation-pyautogui` @ `83113de0944bec606a640503751667879887cc4f` (last pushed `2023-10-14`; **no `LICENSE` file detected**)
- **Evidence boundary:** Source code was read directly via GitHub API / raw files at the pinned SHAs above. **Neither app was built, installed, or executed on any device/PC, and no comparison run was performed against Ultron.** No source code is copied into this repository.

Claim labels used throughout:
- **[Documented]** — Official Android/library documentation or explicit repo metadata.
- **[Source-inspected]** — Directly verified in the pinned GitHub commits above (with file path, line numbers, and permalink).
- **[Owner-reported]** — User's reported practical experience (`AI_STUDIO_HANDOFF.md` / `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md`); not independently benchmarked.
- **[Inference / Hypothesis]** — Engineering interpretation or likely explanation requiring empirical testing.
- **[Proposal]** — Recommended architectural or experimental decision for Ultron.

---

## 1. Verdict: what this reference teaches us

**Does Granblue Automation overturn our previous Ultron conclusion? No — it strongly reinforces it, *and* it corrects an over-reading in `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md`.**

Two headline findings from reading the actual Kotlin/Python code instead of just the README:

1. **This project does *not* validate OCR or OpenCV as general-purpose UI perception engines.** In both repos, OCR is used *only* to read numeric reward quantities inside a hardcoded tiny crop box beside an already-matched item icon (`35×50` px in Android, cropped PNG in Python) — **never** to navigate menus or locate buttons. Its Android OCR implementation even sleeps blindly for 3 seconds waiting on an async ML Kit callback (`[Source-inspected]`).
2. **What *actually* makes this reference dependable in practice is not "better vision" — it is extreme problem constraint + deterministic state loops + explicit human start/stop control.** It targets *one* known game with curated button templates (including flat/faded/bouncing variants), fixed resolution/scale buckets, explicit screen-confirmation loops (`confirmLocation`), a hard stop on CAPTCHA detection, and a visible floating Play/Stop overlay (`[Source-inspected]`, `[Inference / Hypothesis]`).

**Key takeaway for Ultron:** Do **not** rush OpenCV, ML Kit OCR, and `MediaProjection` into the first prototype. Do **steal** three architectural patterns immediately: (1) **explicit screen-state confirmation loops** after clicks, (2) **visible user-controlled Start/Stop overlay + notification cancel**, and (3) **explicitly constraining supported screens/resolutions** instead of promising universal control.

---

## 2. What I verified in the source

### 2.1 Android repo structure & dependency split
- `granblue-automation-android` is a React Native + Kotlin app that delegates core screenshot, template-matching, gesture, and overlay logic to **`com.github.steve1316:android-cv-automation-library:1.1.15`** ([`android/app/build.gradle#L308`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/build.gradle#L308)). **[Source-inspected]**
- **Correction to README / case study wording:** The README mentions "Firebase ML Kit," while the actual Gradle dependency is **`com.google.android.gms:play-services-mlkit-text-recognition:18.0.2`** (Play Services on-device ML Kit Text Recognition) with `<meta-data android:name="com.google.mlkit.vision.DEPENDENCIES" android:value="ocr" />` ([`android/app/build.gradle#L313`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/build.gradle#L313), [`AndroidManifest.xml#L33-L35`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/AndroidManifest.xml#L33-L35)). **[Source-inspected]**
- **What could NOT be inspected:** Compiled native OpenCV `.so` internals, runtime device behavior, exact shipped image assets under `assets/`, and any changes made in newer post-`1.1.15` releases of `android-cv-automation-library`.

### 2.2 Screenshot capture (`MediaProjectionService.kt`)
- Captures via `MediaProjection` → `VirtualDisplay` → `ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)` and reads via `imageReader.acquireLatestImage()` ([`MediaProjectionService.kt#L89-L154`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MediaProjectionService.kt#L89-L154)). Handles row padding (`rowStride - pixelStride * displayWidth`) when copying into an `ARGB_8888` `Bitmap`. **[Source-inspected]**
- **Significant static-screen workaround:** In `ImageUtils.kt` (around lines `501-505` and `556-565`), when `MediaProjectionService.takeScreenshotNow()` returns `null` (common on Android when no new frame has been rendered), the library **injects a back-and-forth swipe gesture** via `MyAccessibilityService.getInstance().swipe(...)` solely to force Android to emit a new frame! In `CustomImageUtils.kt#L27`, the Granblue app configures that swipe as `(500, 500) → (500, 400)` for `250 ms` ([`ImageUtils.kt#L501-L565`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L501-L565), [`CustomImageUtils.kt#L27`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt#L27)). **[Source-inspected]**
- **Android 14/15 incompatibility in pinned `1.1.15`:**
  - `AndroidManifest.xml` declares `android:foregroundServiceType="mediaProjection"` on both `MyAccessibilityService` and `MediaProjectionService`, yet omits `<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />` ([`AndroidManifest.xml#L7-L68`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/AndroidManifest.xml#L7-L68)). **[Source-inspected]**
  - `onStartCommand()` calls `startForeground(notificationID, notification)` without passing the explicit `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` type ([`MediaProjectionService.kt#L273`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MediaProjectionService.kt#L273)). **[Source-inspected]**
  - On orientation change, `OrientationChangeCallback` releases and calls `createVirtualDisplay()` again on the **same** `MediaProjection` instance ([`MediaProjectionService.kt#L303-L314`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MediaProjectionService.kt#L303-L314)). On Android 14+, reusing a single `MediaProjection` for a second `createVirtualDisplay()` throws `SecurityException` **[Documented]**. (Note: newer upstream versions of `android-cv-automation-library` may have changed this; only pinned `1.1.15` was inspected.)

### 2.3 OpenCV template matching (`ImageUtils.kt` + `CustomImageUtils.kt`)
- Converts both source and template bitmaps to **grayscale** and runs `Imgproc.matchTemplate(sourceMat, templateMat, resultMat, matchMethod)` using default **`Imgproc.TM_CCOEFF_NORMED`**, accepting the best single match from `Core.minMaxLoc()` when `maxVal >= setConfidence` (or `minVal <= 1 - setConfidence` for `SQDIFF` modes) ([`ImageUtils.kt#L36`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L36), [`#L201-L232`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L201-L232), [`#L328-L329`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L328-L329)). **[Source-inspected]**
- **Heavy calibration & scale assumptions:** Hardcodes resolution buckets (`is1080p`, `is720p`, Galaxy Tab S7 `1600×2560` portrait/landscape) with explicit scale lists (`0.60–0.70`, `0.70–0.99`, `0.70–0.75`, `0.55–0.60`) and a manual `customScale` override ([`ImageUtils.kt#L64-L78`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L64-L78), [`#L280-L299`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L280-L299)). **[Source-inspected]**
- Centers tap coordinates on the matched template (`+ cols/2`, `+ rows/2`). Note a visible quirk/bug in region-offset readjustment at [`ImageUtils.kt#L250-L253`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L250-L253) (subtracts from `sourceBitmap.width/height` instead of adding `region[0]`/`region[1]`) and `SharedPreferences` default `0.8f / 100.0` at [`#L90-L91`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt#L90-L91) (expects a 0–100 UI percentage preference). **[Source-inspected]**
- Handles animation/state variants by pairing multiple template names per logical button — e.g., `coop_start_flat` / `coop_start_faded` and `event_special_quest_flat` / `event_special_quest_bouncing` ([`Game.kt#L200-L216`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt#L200-L216)). **[Source-inspected]**

### 2.4 OCR usage (Android ML Kit & Python EasyOCR)
- **Android (`CustomImageUtils.kt`):** Instantiates `TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)` ([`#L23`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt#L23)). Used **solely** in `findFarmedItems(templateName)` (Tesseract code above it is commented out): first template-matches an item icon via `findAll()`, crops a hardcoded `35×50` px rectangle at `(itemLocation.x + 50, itemLocation.y - 10)`, runs async `textRecognizer.process(inputImage)`, ignores bounding boxes entirely, sums integer parses (defaulting failures to `1`, and overwriting `totalItemAmount = 1` when `textBlocks.size == 0`!), and then sleeps blindly via `game.wait(3.0)` instead of awaiting the ML Kit task ([`CustomImageUtils.kt#L498-L544`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt#L498-L544)). **[Source-inspected]**
- **Python (`granblue-automation-pyautogui`):** Now a **Tauri + React + Python** desktop app (`src-tauri/backend/`). `image_utils.py` uses `cv2.matchTemplate` for all navigation (`find_button`, `confirm_location`, `find_summon`, `find_all`) and initializes `easyocr.Reader(["en"], gpu=True)` solely for `readtext("temp/test.png", detail=0)` (notice `detail=0` drops bounding boxes completely!) to read cropped numeric item quantities ([`image_utils.py#L751-L816`](https://github.com/steve1316/granblue-automation-pyautogui/blob/83113de0944bec606a640503751667879887cc4f/src-tauri/backend/utils/image_utils.py#L751-L816)). **[Source-inspected]**

### 2.5 Gesture dispatch & AccessibilityService (`MyAccessibilityService.kt`)
- Config XML sets `canPerformGestures="true"` and `canRetrieveWindowContent="true"` (`accessibility_service_config.xml#L9-L10`), **but** does **not** use `rootInActiveWindow` to inspect UI nodes or execute semantic `ACTION_CLICK`! `onAccessibilityEvent()` is only used as a helper to inject `ACTION_SET_TEXT` (or clipboard paste pre-API 26) into an `EditText` when `enableTextToPaste` is armed ([`MyAccessibilityService.kt#L87-L125`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MyAccessibilityService.kt#L87-L125)). **[Source-inspected]**
- `tap()` randomizes coordinates inside 25%–75% of the template asset dimensions, builds a 1 ms `Path` stroke (1000 ms for long press), calls **`dispatchGesture(gesture, null, null)`** — **passing `null` for both callback and handler** — sleeps `0.25s` via `runBlocking { delay(...) }`, and returns the submission boolean `dispatchResult` ([`MyAccessibilityService.kt#L155-L253`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MyAccessibilityService.kt#L155-L253)). (Note: `randomizeTapLocation()` line `197` also uses `||` instead of `&&`.) **[Source-inspected]**
- `scroll()` contains hardcoded width branches for `1600` and `2650` px; `CustomImageUtils.kt` hardcodes swipe `(500f, 1000f) → (500f, 400f)` ([`MyAccessibilityService.kt#L272-L288`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MyAccessibilityService.kt#L272-L288), [`CustomImageUtils.kt#L369`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt#L369)). **[Source-inspected]**
- Service-status check uses deprecated `ActivityManager.getRunningServices(Int.MAX_VALUE)` ([`MyAccessibilityService.kt#L67-L75`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MyAccessibilityService.kt#L67-L75)). **[Source-inspected]**

### 2.6 Sequencing, verification, start/stop, cancellation & safety stops
- **Per-click verification vs. screen-state loops:** `Game.findAndClickButton()` returns `gestureUtils.tap(...)` directly — **no per-click postcondition check** ([`Game.kt#L297-L307`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt#L297-L307)). Reliability instead comes from **explicit game-loop state checks** that keep polling/retrying until a target screen header template appears (e.g., `while (!imageUtils.confirmLocation("loot_collected", ...))` at [`Game.kt#L718`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt#L718) and `while (!imageUtils.confirmLocation("select_a_summon", ...))` at [`Game.kt#L863`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt#L863)). **[Source-inspected]**
- **Stop-on-CAPTCHA:** `Game.checkForCAPTCHA()` matches a `captcha` template and **throws an exception to halt immediately** — a clean safety stop pattern (not bypass) ([`Game.kt#L313-L318`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt#L313-L318)). **[Source-inspected]**
- **Start/stop & cancellation:** `BotService` renders a draggable floating overlay Play/Stop button (`SYSTEM_ALERT_WINDOW` / `TYPE_APPLICATION_OVERLAY`), launches work on a background `Thread` via `EventBus` sticky `StartEvent`, and cancels via `thread.interrupt()` + `performCleanUp()`, alongside a notification action via `StopServiceReceiver` ([`BotService.kt#L52-L144`](https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/BotService.kt#L52-L144)). **[Source-inspected]**
- **Per-screen tuning knobs:** `CustomImageUtils.determineAdjustment()` exposes user-configurable retry adjustments for ~14 named game screens (`calibration`, `pending_battles`, `captcha`, `loot_collected`, etc.) ([`CustomImageUtils.kt#L39-L104`](https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt#L39-L104)). **[Source-inspected]**
- **Licensing warning:** `android-cv-automation-library` is **`GPL-3.0`**, and neither `granblue-automation-android` nor `granblue-automation-pyautogui` ships a `LICENSE` file in its root. Do **not** copy code from these repos into an Apache 2.0 project like `OpenUltron` without legal review. **[Documented]** / **[Source-inspected]**

---

## 3. Why this design may be more reliable

The owner reports this automation works reliably in practice **[Owner-reported]**. Separating what is demonstrably present in code from inference:

| Factor | Present in source? | Role in reliability |
|---|---|---|
| **Single-game narrow scope** (known screens, assets, workflows) | **Yes** **[Source-inspected]** | Eliminates open-ended layout/app ambiguity that breaks general-purpose agents. **[Inference / Hypothesis]** |
| **Deterministic state-machine scripts** (no LLM in the action loop) | **Yes** **[Source-inspected]** | Eliminates model latency, hallucinations, and prompt-injection drift. **[Inference / Hypothesis]** |
| **Explicit screen-state confirmation loops** (`confirmLocation`) | **Yes** **[Source-inspected]** | Even without per-click callbacks, game loops keep checking until the expected destination header actually renders. **[Inference / Hypothesis]** |
| **Curated asset variants & resolution calibration** | **Yes** **[Source-inspected]** | Handles animations (`flat`/`bouncing`/`faded`) and known DPIs via manual scale tuning. **[Inference / Hypothesis]** |
| **Stop-on-unexpected/CAPTCHA** + **user Play/Stop overlay** | **Yes** **[Source-inspected]** | Prevents silent runaway loops and gives humans instant kill-switch visibility. **[Inference / Hypothesis]** |
| **Fixed `wait()` + retry tuning per screen** | **Yes** **[Source-inspected]** | Absorbs game network lag without failing prematurely — at the cost of slower runs and hard-coded sleeps. **[Inference / Hypothesis]** |
| **OCR (`ML Kit` / `EasyOCR`)** | **Yes, but *only* for cropped reward numbers** **[Source-inspected]** | **Does NOT explain navigation reliability.** **[Inference / Hypothesis]** |
| **General cross-app robustness** | **No** | Untested; code assumptions (hardcoded crops, swipe-to-refresh, resolution buckets, no semantic tree) actively hurt general apps. **[Inference / Hypothesis]** |

**What would establish actual reliability:** Repeated runs with recorded raw counts (`k / N`), false-tap rate, recovery rate, OS/device matrix (especially Android 14–16), and comparison against Ultron on the *same* phone and task — none of which exist in the reference repos.

---

## 4. Transferable versus game-specific components

| Reference feature / design | Evidence in source | Transferable to Ultron? | Necessary adaptation | Risk or limitation |
|---|---|---|---|---|
| **Explicit Start/Stop floating overlay + notification cancel** | `BotService.kt#L52-L144`, `StopServiceReceiver` **[Source-inspected]** | **Yes** | Replace `thread.interrupt()` with cooperative cancellation tokens; check `SYSTEM_ALERT_WINDOW` consent UX and `HIDE_OVERLAY_WINDOWS` screens. | Overlay can cover target UI if not draggable/minimized; requires extra user permission. |
| **Screen-state confirmation loops (`confirmLocation`)** | `Game.kt#L718`, `#L863` **[Source-inspected]** | **Yes** | Verify via **semantic node predicates** (`must_appear` / `must_disappear`) first; reserve template matching for Canvas/non-semantic screens. | Needs bounded timeouts so loops cannot spin forever. |
| **Stop-and-alert on CAPTCHA / protected screens** | `Game.kt#L313-L318` **[Source-inspected]** | **Yes** | Generalize to CAPTCHA, login/PIN, payment, `FLAG_SECURE`, `accessibilityDataSensitive`, and permission dialogs → `PAUSED_FOR_USER`. | Visual template detection alone misses unknown dialogs; pair with package/window checks. |
| **Separating perception module from gesture/action service** | `ImageUtils` / `CustomImageUtils` vs. `MyAccessibilityService` **[Source-inspected]** | **Yes** | Add an explicit **Policy Gate** + **versioned observation snapshot** between them; pass a real `GestureResultCallback` (do *not* pass `null`). | Over-fragmenting services adds IPC/lifecycle complexity if not kept clean. |
| **Configurable per-screen wait/retry budgets & debug-image saving** | `CustomImageUtils.kt#L39-L104`, `MediaProjectionService.kt#L134-L140` **[Source-inspected]** | **Partly** | Replace blind `runBlocking { delay(...) }` with event-driven waits + bounded polling; save debug artifacts locally with **strict PII redaction** (never auto-commit). | Saving full PNGs adds ~500–600 ms overhead (per source comment) and leaks private data if unredacted. |
| **OpenCV grayscale template matching (`TM_CCOEFF_NORMED`)** | `ImageUtils.kt#L36`, `#L201-L299` **[Source-inspected]** | **Partly** (fallback only) | Use **only** for stable known graphic icons/states on non-accessible surfaces (games/Canvas/custom web controls) after semantic nodes fail. | Breaks across dark/light themes, font/DPI changes, localization, OS skins, and animations without per-app/per-variant assets. |
| **ML Kit / EasyOCR on cropped regions** | `CustomImageUtils.kt#L509-L544`, `image_utils.py#L751-L816` **[Source-inspected]** | **Partly** (fallback only) | Use ML Kit **Text Recognition with bounding boxes** + proper `await()` (never a blind 3 s sleep) **only** when `AccessibilityNodeInfo` lacks text — never as a standalone click oracle. | OCR misreads stylized fonts, ignores clickability/disabled state, and cannot prove which ancestor container is tappable. |
| **`MediaProjection` continuous capture** | `MediaProjectionService.kt#L89-L154` **[Source-inspected]** | **Partly** (fallback only) | Modernize for Android 14/15+ (`FOREGROUND_SERVICE_MEDIA_PROJECTION`, `startForeground()` before `getMediaProjection()`, single-use token, no `createVirtualDisplay()` reuse on rotation, handle `onStop()`). Prefer `AccessibilityService.takeScreenshot()` (API 30+) first when sufficient. | High consent friction (dialog every session) and still blacked out by `FLAG_SECURE` **[Documented]**. |
| **Swipe-to-force-redraw on `null` screenshot** | `ImageUtils.kt#L504-L505`, `#L564-L565` **[Source-inspected]** | **No** | Never synthesize unsolicited swipes just to refresh an image buffer on arbitrary apps. Use `AccessibilityService.takeScreenshot()` or event-driven redraw waits. | Could scroll lists, dismiss cards, pull-to-refresh, or trigger unintended navigation. |
| **Randomized tap jitter (25%–75% of asset)** | `MyAccessibilityService.kt#L155-L203` **[Source-inspected]** | **No** | Target semantic `ACTION_CLICK` or exact center inside verified clickable bounds (avoiding game anti-bot mimicry). | Risky near small icons or adjacent list rows; irrelevant to legitimate user-consented automation. |
| **Hardcoded game-asset crops, `1600`/`2650` px scroll widths, resolution scale lists** | `ImageUtils.kt#L64-L78`, `CustomImageUtils.kt#L511`, `MyAccessibilityService.kt#L272-L288` **[Source-inspected]** | **No** | Compute geometry dynamically from the live observation's display metrics, rotation, and safe insets. | Completely non-portable across arbitrary Android devices and apps. |
| **Passing `null` `GestureResultCallback` & `getRunningServices()` status check** | `MyAccessibilityService.kt#L67-L75`, `#L240` **[Source-inspected]** | **No** | Use `GestureResultCallback` (`onCompleted`/`onCancelled`) and track real service binding via `onServiceConnected`/`onDestroy`/`onUnbind`. | Masks cancelled/dropped gestures and relies on deprecated APIs. |

---

## 5. Recommended Ultron architecture

Keep the **layered, deterministic-controller architecture** agreed in `DISCUSSION_REPORT.md` and `FINAL_REVIEW.md`, with **one targeted refinement inspired by Granblue**: add a **pluggable visual-fallback tier** behind semantic observation — **not** inside the first prototype.

1. **Tier 1 — Direct Entry (preferred):** Explicit Intents, deep links, or supported app APIs (`AppFunctions` on Android 16+ long-term). **[Proposal]**
2. **Tier 2 — Semantic Accessibility (primary general Android path):** `AccessibilityService` node tree (`rootInActiveWindow` + `performAction(ACTION_CLICK / ACTION_SET_TEXT)`) with real `onServiceConnected` tracking and event-driven settle waits. **[Proposal]**
3. **Tier 3 — Optional Visual Fallback (only for non-accessible / Canvas / WebView gaps):**
   - **Capture:** `AccessibilityService.takeScreenshot()` (API 30+, throttled against `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT`) first; modernized `MediaProjection` only if streaming/API < 30 is genuinely required.
   - **Perception fusion:** Represent *every* candidate target in a unified observation snapshot with `{ source: "NODE" | "OCR" | "TEMPLATE", bounds_px, label_or_id, confidence, clickable_known: boolean, observation_id, capture_monotonic_ms }`.
   - **Fusion rule:** Semantic `NODE` always beats `OCR`/`TEMPLATE` when they disagree on target identity; `OCR`/`TEMPLATE` may *supplement* a missing label on a known clickable node (point-in-box overlap) or drive a **gated** `dispatchGesture()` fallback (with a real `GestureResultCallback`, **never** `null`).
   - **Refuse-to-tap rules:** Refuse when confidence is below a measured threshold, ≥ 2 candidates tie (`AMBIGUOUS`), target overlaps IME/system bars, observation window/rotation changed since capture, or screen is `FLAG_SECURE` / `accessibilityDataSensitive` / un-allowlisted.
4. **Control & UX layer (borrowed directly from Granblue's best idea):**
   - Visible **Start / Stop control** (foreground notification action always; optional draggable floating overlay once basic PoC passes), cooperative cancellation token, and concise local redacted run log.
5. **Planner layer (LLM):** Chooses *one* bounded step against the current versioned snapshot — or selects a **deterministic workflow template** once a repeatable task is known. Never directly invokes raw gestures or skips the Policy Gate.

**First prototype priority:** Implement **only Tier 1 + Tier 2 + Stop control + independent verification** first. Do **not** add OpenCV, ML Kit OCR, or `MediaProjection` until a real diagnostic dump shows the target app lacks usable semantic nodes.

---

## 6. What previous reviews missed or should change

Explicit reconciliation against `DISCUSSION_REPORT.md`, `AI_REVIEWS/google-ai-studio/FINAL_REVIEW.md`, `AI_REVIEWS/grok/FINAL_REVIEW.md`, and `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md`:

- **Does Granblue change the central explanation of Ultron's failures?** **No.** It *confirms* it: reliable automation requires constrained scope, deterministic state transitions, separate perception/execution, explicit stop controls, and verification of resulting screen state — not a smarter LLM.
- **Does it strengthen or weaken `AccessibilityService` as the primary path?** **Strengthens it** — and reveals why Granblue itself *didn't* use `rootInActiveWindow` (`Granblue Fantasy` is a web-rendered/canvas-style game where visual templates fit better than Android View hierarchies). For standard Android apps, `AccessibilityService` semantic nodes remain vastly more portable across themes, DPIs, and languages than hardcoded grayscale image templates.
- **Does it justify making OCR and OpenCV *first-class* modules right now?** **No — push back on `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md` lines 39 & 67.** Source inspection proves Granblue uses OCR *solely* for tiny cropped loot counts, not general UI navigation. Design the observation schema so visual adapters *can* plug in later (for Canvas/WebView apps), **without** bloating the first deterministic prototype with OpenCV + ML Kit + `MediaProjection`.
- **Does it change the recommended first proof-of-concept?** **No.** Still run the sequential 20–30 minute ADB + Settings diagnostic first (`AI_REVIEWS/grok/FINAL_REVIEW.md` §5).
- **What previous reviews *did* overlook (good catches from Granblue):**
  1. **User-visible Start/Stop UX & persistent kill switch** (floating overlay + notification action) — our earlier reviews mentioned cancellation tokens abstractly, not a concrete visible kill switch.
  2. **The `ImageReader.acquireLatestImage()` returns `null` trap** on static screens — a real Android capture footgun (and why Granblue resorted to an unsafe swipe workaround).
  3. **Asset-state variants** (`flat` / `faded` / `bouncing`) — a concrete lesson that dynamic animations break single-frame visual matching.
  4. **Explicit `GestureResultCallback` requirement** — noting real Android code commonly passes `null` and silently drops cancelled gestures.
  5. **Third-party code licensing hygiene** — `android-cv-automation-library` is `GPL-3.0` and the two Granblue app repos have no `LICENSE` file.

---

## 7. Final conclusion

**What Granblue Automation does differently that Ultron should learn from:**
- It **aggressively narrows scope** (one game, known screen layouts, curated templates, explicit scale buckets) instead of claiming universal control.
- It executes **deterministic state loops** that wait for concrete destination screens (`confirmLocation`) and **halt immediately on CAPTCHA**.
- It gives users **visible Start/Stop control**, per-screen retry tuning, and debug artifact logging.

**What Ultron should build differently:**
- **Do NOT** copy Granblue's `MediaProjection` + swipe-to-redraw hack, `dispatchGesture(..., null, null)`, blind `wait(3.0)` around async OCR, hardcoded `35×50` px crops, resolution-bucket templates, or `thread.interrupt()` cancellation.
- **Do** use **Intent-first + semantic `AccessibilityService` + deterministic Policy Gate + state-delta postcondition verification + visible Stop control**, adding ML Kit OCR / OpenCV template matching **later** strictly as optional, confidence-gated fallback adapters when a target screen's accessibility tree is genuinely missing or sparse.

**Strict separation of evidence:**
- **Documented facts:** Android `MediaProjection` Android 14/15 FGS & single-use rules, `AccessibilityService.takeScreenshot()` API 30+ / throttling, `FLAG_SECURE` vs. `accessibilityDataSensitive`, Play policy, and repo license metadata (`GPL-3.0` / unlicensed). **[Documented]**
- **Owner-reported reliability:** Granblue Automation works reliably in the owner's practical experience. **[Owner-reported]**
- **Source-inspected findings:** Exact behaviors in `granblue-automation-android` (`a14a146...`), `android-cv-automation-library` (`3db7409...`, tag `1.1.15`), and `granblue-automation-pyautogui` (`83113de...`) cited above. **[Source-inspected]**
- **Engineering recommendations:** Layered Tier 1/2/3 architecture with optional visual fallback adapters, unified observation schema, real `GestureResultCallback`, and visible kill switch. **[Proposal]**
- **Unknowns requiring real tests:** Whether Ultron's *own* failing target screens expose usable accessibility nodes or actually require visual perception — and what specifically fails in the user's installed OpenUltron build.

*This reference does **not** prove general-purpose Android automation is solved.*

---

## 8. Unknowns and validation needed

1. **Ultron's real failing target app(s):** Are they native Android View/Compose apps (Tier 2 semantic nodes likely win) or WebView/Canvas/game-style UIs (where Tier 3 visual fallback becomes necessary)?
2. **Real device diagnostic still missing:** Device model, Android version/API, OEM skin, install method, Restricted Settings state, `dumpsys accessibility`, sequential `uiautomator dump` baseline, and one redacted Ultron `logcat` trace.
3. **Actual `OpenUltron` Android source inspection:** We still have not audited the exact OpenUltron APK/commit running on the user's phone.
4. **Upstream `android-cv-automation-library` post-`1.1.15` fixes:** Since the library repo has commits through `2026-12-21`, Android 14/15 `MediaProjection` compatibility may differ in newer versions (still under `GPL-3.0`).
5. **Empirical benchmark for OCR/template matching on non-game apps:** If Tier 3 is ever needed, measure false-match rate across light/dark theme, 1.0× vs. 1.3× font scale, and two OEM skins before promoting it.

---

## 9. Sources

### Inspected reference repositories (exact pinned commits)
- `granblue-automation-android` (`a14a14604bc95d9c4e766c3adba4cb46907ea3e9`):
  - `android/app/build.gradle`: https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/build.gradle
  - `android/app/src/main/AndroidManifest.xml`: https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/AndroidManifest.xml
  - `CustomImageUtils.kt`: https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/utils/CustomImageUtils.kt
  - `Game.kt`: https://github.com/steve1316/granblue-automation-android/blob/a14a14604bc95d9c4e766c3adba4cb46907ea3e9/android/app/src/main/java/com/steve1316/granblue_automation_android/bot/Game.kt
- `android-cv-automation-library` tag `1.1.15` (`3db74099fcaca3bae3cee0d5e5709c2f59309b00`, `GPL-3.0`):
  - `MediaProjectionService.kt`: https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MediaProjectionService.kt
  - `MyAccessibilityService.kt`: https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/MyAccessibilityService.kt
  - `ImageUtils.kt`: https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/ImageUtils.kt
  - `BotService.kt`: https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/java/com/steve1316/automation_library/utils/BotService.kt
  - `accessibility_service_config.xml`: https://github.com/steve1316/android-cv-automation-library/blob/3db74099fcaca3bae3cee0d5e5709c2f59309b00/app/src/main/res/xml/accessibility_service_config.xml
- `granblue-automation-pyautogui` (`83113de0944bec606a640503751667879887cc4f`):
  - `src-tauri/backend/utils/image_utils.py`: https://github.com/steve1316/granblue-automation-pyautogui/blob/83113de0944bec606a640503751667879887cc4f/src-tauri/backend/utils/image_utils.py

### Official Android & Google Play documentation
- `AccessibilityService` API reference (`dispatchGesture`, `GestureResultCallback`, `takeScreenshot`, `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT`): https://developer.android.com/reference/android/accessibilityservice/AccessibilityService
- Android MediaProjection guide: https://developer.android.com/media/grow/media-projection
- Android 14 Foreground service types required: https://developer.android.com/about/versions/14/changes/fgs-types-required
- Android 15 Foreground service changes: https://developer.android.com/develop/background-work/services/fgs/changes
- `WindowManager.LayoutParams.FLAG_SECURE`: https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE
- `View` `accessibilityDataSensitive`: https://developer.android.com/reference/android/view/View#attr_android:accessibilityDataSensitive
- Google Play `AccessibilityService` API policy: https://support.google.com/googleplay/android-developer/answer/10964491
- Android Restricted Settings (Android 13+): https://support.google.com/android/answer/12623953
