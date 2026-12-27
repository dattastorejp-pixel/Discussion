# Reference Case Study: Granblue Automation

**Status:** External reference reviewed; not a validated benchmark for Ultron.  
**Added:** 2026-12-27

## Why this project matters

The user supplied this project as an example of automation that has worked reliably in practice:

- Python/desktop project: https://github.com/steve1316/granblue-automation-pyautogui
- Android implementation: https://github.com/steve1316/granblue-automation-android

The Android implementation is especially relevant to Ultron. Its README describes a Kotlin application with a React Native UI that combines:

1. **MediaProjection** to capture screenshots.
2. **OpenCV** to perform image/template matching.
3. **AccessibilityService** to dispatch taps, swipes, and scrolling gestures.
4. **Google Firebase ML Kit** for text recognition.
5. An overlay control and explicit user start/stop flow.
6. User-defined plans/scripts for deterministic task sequences and an on-screen log/status UI.

The Python version is a desktop automation application. It uses PyAutoGUI for screenshots and mouse control, OpenCV for image/template matching, and EasyOCR for text recognition. Its workflow is calibrated to a known browser window and screen layout. Its wiki describes template matching for navigation and EasyOCR on cropped result regions to parse item quantities.

## Key architectural lesson for Ultron

This is a concrete example of a **hybrid perception + deterministic execution** design, rather than relying on an LLM to infer every target and action from a screenshot.

A useful conceptual pipeline is:

`Capture → Detect/Recognize → Determine UI state → Execute bounded action → Capture again → Verify`

The Android project is particularly valuable because it combines separate Android capabilities for observation and action:

- MediaProjection supplies visual observations.
- OpenCV supplies visual target matching.
- ML Kit supplies text recognition.
- AccessibilityService supplies gesture dispatch.

This supports treating OCR and computer vision as first-class perception components alongside the Android accessibility tree. OCR can identify visible text and bounding boxes; template matching can identify known graphical controls; AccessibilityService can provide semantic node information and the gesture channel. Their outputs should be fused, checked for freshness, and verified after actions.

## What may explain its reliability

The source material suggests several engineering choices worth investigating:

- **Constrained environment:** the desktop version expects a known browser/window size and calibrates the game window before running. The Android README also specifies display and orientation constraints. This reduces layout variability.
- **Known workflows:** the automation targets a specific game and defined screens, rather than arbitrary apps.
- **Deterministic scripts:** users define repeatable sequences, reducing open-ended planning at execution time.
- **Multiple visual methods:** template matching and OCR are used for different recognition jobs.
- **Explicit control and observability:** the Android app has an overlay start/stop control and UI/logging for status.
- **Separation of roles:** visual recognition identifies state/targets, while a dedicated Android service performs gestures.

These are plausible contributors based on the documented design. They are not a proven causal explanation for reliability, and the repository does not provide an independent reliability benchmark.

## Limits and cautions

- The Python project is desktop automation; PyAutoGUI mouse control is not itself an Android control mechanism. Do not transplant that part directly into Ultron.
- The Android project is a game-specific implementation with environmental assumptions. Its success does not establish reliable automation across arbitrary Android apps.
- The Android README documents required permissions, including Overlay and Accessibility Service, and user-initiated start/stop. Preserve explicit user consent and visible control.
- Template matching can fail when assets, scaling, themes, animations, or layouts change. OCR can misread text and does not prove that recognized text is clickable.
- A successful gesture dispatch is not proof that the intended state change occurred. Ultron still needs a fresh post-action observation and an independent postcondition check.
- The README identifies ML Kit text recognition on Android; the Python project identifies EasyOCR. They are related approaches, not the same implementation.
- The project describes an anti-bot CAPTCHA alert. This should be treated as a stop/escalation signal, not a challenge to bypass.
- Do not copy code into Ultron until the relevant repository license and dependency terms have been checked. This note records architectural observations and links; it does not copy source code.

## What Ultron should take from this reference

1. Add an explicit **visual perception layer** with OCR and template matching, in addition to AccessibilityService node inspection.
2. Use OCR for text + bounding boxes, not as a standalone click oracle.
3. Use template matching for stable, known visual assets and screen-state identification.
4. Prefer semantic accessibility actions when a valid node exists; use visual coordinates only with current-frame geometry and bounded confidence checks.
5. Keep workflows deterministic and state-machine-driven after the AI planner has selected a task.
6. Capture a new observation after each meaningful action and verify the expected state transition.
7. Make the supported environment and calibration explicit instead of pretending to support every device/app/layout.
8. Keep user-visible start/stop, cancellation, logs, and safe handling of protected or ambiguous screens.

## Relevance to the current investigation

This reference strengthens the case that Ultron's problem should not be framed as “the AI is not smart enough.” A reliable automation system needs a constrained environment, multiple perception methods, a deterministic controller, explicit control boundaries, and verification.

It also sharpens the OCR discussion: OCR is only one part of perception. The Android reference pairs text recognition with OpenCV template matching and AccessibilityService rather than expecting OCR alone to solve automation.

## Source material reviewed

- Python project README: https://github.com/steve1316/granblue-automation-pyautogui
- Python project wiki (runtime and OCR/template-matching explanation): https://github.com/steve1316/granblue-automation-pyautogui/wiki
- Android project README: https://github.com/steve1316/granblue-automation-android
- Android project README identifies MediaProjection, AccessibilityService, OpenCV 4.5.1, and Firebase ML Kit text recognition.

**Evidence boundary:** This is a source-based architectural review. No build, installation, source-code audit beyond the reviewed README/wiki material, or independent device test was performed as part of adding this reference.
