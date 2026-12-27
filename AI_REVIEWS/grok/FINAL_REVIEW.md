# Grok Final Sign-Off — Ultron Android Automation

- **Reviewer:** Grok (final convergence / tie-breaker)
- **Date:** 2026-12-27
- **Target:** `DISCUSSION_REPORT.md` + `AI_REVIEWS/google-ai-studio/FINAL_REVIEW.md`
- **Evidence boundary:** Still zero device tests, emulator runs, APK inspections, or OpenUltron source checkouts. Do not imply otherwise.

---

## 1. Final verdict (Ready to test? Yes / No + why)

**Yes — ready to stop paper review and run the first real-device diagnostic.**

The synthesis (`DISCUSSION_REPORT.md`) and Google AI Studio’s final audit are sufficiently aligned. Remaining differences are implementation details, not blockers. Further architecture discussion without a device trace has diminishing returns. The project owner should execute the 20–30 minute zero-code checklist in Section 5 and only then lock further decisions in `DECISIONS.md`.

---

## 2. Point-by-point sign-off (Items 1–8)

| # | Topic | Decision | Notes |
|---|-------|----------|-------|
| 1 | Android 13+ Restricted Settings install-method split | **Agree** | Manual browser/file-manager sideloads trigger Restricted Settings; `adb install` / session-based installers with valid provenance typically do not. Classic “works for developer, broken for user” trap. **[Documented]** https://support.google.com/android/answer/12623953 |
| 2 | `UiAutomation` vs active `AccessibilityService` conflict | **Agree + strengthen** | Default `UiAutomation` suppresses accessibility services unless `FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES` is set. Run the ADB baseline **sequentially** (dump → stop → then test live service) or explicitly handle the flag. My earlier <30 min bench must be sequential. **[Documented]** https://developer.android.com/reference/android/app/UiAutomation#FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES |
| 3 | `FLAG_SECURE` vs `accessibilityDataSensitive` | **Agree** | Keep them strictly separate. `FLAG_SECURE` = visual capture blackout. `accessibilityDataSensitive` (API 34+) = node/interaction restriction for non-tool services. A black screenshot does not prove an empty node tree. **[Documented]** |
| 4 | `takeScreenshot()` throttling & BAL limits | **Agree** | Add `ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT` and Background Activity Launch (BAL) restrictions to the permanent constraints list, together with MediaProjection single-use result tokens. **[Documented]** |
| 5 | Observation freshness rule | **Agree (with emphasis)** | Drop fixed 3 s / 10–15 s guesses as universal rules. Use **dispatch-time identity validation** (package, window, rotation/display metrics, target identity) + a **measured** age budget. Clock age alone is insufficient; identity match at dispatch time is the real gate. **[Proposal]** |
| 6 | Compromise minimal contract | **Agree with light trim** | Accept the three additions (`must_appear`/`must_disappear`, `AMBIGUOUS` status, separate `dispatch_accepted` from `VERIFIED`, plus `method` and `risk_class`). Do **not** expand further for the first milestone. Keep the contract small. **[Proposal]** |
| 7 | Sequential PoC order | **Agree** | Settings + ADB baseline **first**. Introduce a custom 2-screen test APK **only** if later fault-injection tests require controlled delays/dialogs that Settings cannot provide. **[Proposal]** |
| 8 | Go/No-Go gate & OpenUltron reality | **Agree** | The final 20–30 min zero-code diagnostic (Environment + `enabled_accessibility_services` / `dumpsys accessibility` → sequential Settings dump + `input tap` → one real Ultron failure trace with redacted `logcat`) is the correct last step before locking further architecture in `DECISIONS.md`. **[Proposal]** |

---

## 3. Remaining disagreements or errors found

- **None material.** Google AI Studio’s final review correctly absorbed the earlier challenges on observation age and the ADB-first diagnostic order.
- Minor residual risk: OEM skins can still make Settings node IDs differ; the diagnostic must record the exact OEM and screen used so results are reproducible.
- Do not treat any public OpenUltron README claim (5-minute timeout, Pilot Mode flags, etc.) as fact until the exact installed APK/source is inspected. **[Inference / Hypothesis]**

No further bureaucracy or additional review rounds are warranted before the device test.

---

## 4. Recommended updates to `DECISIONS.md`

Add (or mark Accepted) after the first successful diagnostic:

- **D-005 — Sequential diagnostic order**  
  ADB + known Settings screen baseline runs before any custom test APK or controller rewrite.

- **D-006 — Observation freshness rule**  
  Prefer dispatch-time identity validation over fixed millisecond age limits. Age budgets are measured, not assumed.

- **D-007 — Minimal first contract**  
  Use the compact contract with `must_appear`/`must_disappear`, `AMBIGUOUS`, and explicit `dispatch_accepted` vs `VERIFIED` separation. Expand only when experiments prove the need.

- **D-008 — UiAutomation coexistence**  
  Never run live `AccessibilityService` measurement concurrently with default `UiAutomation` without `FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES`.

Leave D-001–D-004 unchanged.

---

## 5. Exact checklist for the first 30-minute device test

Execute in order. Record everything under `EXPERIMENTS/` (redact serials, accounts, personal data).

1. **Environment sheet (5 min)**  
   Device model, Android version/API, OEM skin, OpenUltron APK version/hash, install method (`adb install` vs browser/file sideload), Restricted Settings status, current `enabled_accessibility_services`.

2. **Service state (2 min)**  
   ```bash
   adb shell settings get secure enabled_accessibility_services
   adb shell dumpsys accessibility
   ```
   Note whether the Ultron/Pilot service is listed and bound.

3. **Sequential ADB baseline on Settings (10 min)**  
   Open *Settings → Display* or *Sound* (avoid About phone serials).  
   ```bash
   adb shell uiautomator dump /sdcard/window_dump.xml
   adb pull /sdcard/window_dump.xml
   adb shell screencap -p /sdcard/screen.png
   adb pull /sdcard/screen.png
   ```
   Confirm stable `resource-id` / content-desc presence.  
   Perform one `adb shell input tap x y` (or uiautomator click) and re-dump.  
   **Do not leave UiAutomation running while later testing a live AccessibilityService.**

4. **One real Ultron failure capture (10 min)**  
   Reproduce the exact failing task once. Capture redacted `logcat` from observation → action request → dispatch result → post-observation.  
   Stop. Do not iterate or “fix” yet.

5. **Go / No-Go**  
   - If the Settings baseline itself fails → problem is device/UI accessibility or policy, not the planner.  
   - If baseline succeeds but Ultron fails → the failure trace now exists; proceed to minimal controller work.  
   - If Restricted Settings or service not bound → fix environment before any code changes.

---

## 6. Primary sources

- Accessibility services guide: https://developer.android.com/guide/topics/ui/accessibility/service
- `AccessibilityService` API (`dispatchGesture`, `takeScreenshot`, error codes, flags): https://developer.android.com/reference/android/accessibilityservice/AccessibilityService
- Google Play AccessibilityService policy: https://support.google.com/googleplay/android-developer/answer/10964491
- Restricted Settings (Android 13+): https://support.google.com/android/answer/12623953
- `accessibilityDataSensitive`: https://developer.android.com/reference/android/view/View#attr_android:accessibilityDataSensitive
- `FLAG_SECURE`: https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE
- `UiAutomation` + `FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES`: https://developer.android.com/reference/android/app/UiAutomation#FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES
- UI Automator: https://developer.android.com/training/testing/other-components/ui-automator
- MediaProjection: https://developer.android.com/media/grow/media-projection
- Android 14 FGS types: https://developer.android.com/about/versions/14/changes/fgs-types-required
- Background Activity Launch restrictions: https://developer.android.com/guide/components/activities/background-starts
- Intents: https://developer.android.com/guide/components/intents-filters
- AppFunctions (Android 16): https://developer.android.com/ai/appfunctions
- Shizuku: https://shizuku.rikka.app/
- OpenUltron (reference only): https://github.com/codeWithNitish01/OpenUltron

---

*End of Grok final sign-off. Paper-review phase can close. Proceed to the device checklist.*
