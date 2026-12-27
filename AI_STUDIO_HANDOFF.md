# AI Studio Handoff — Granblue Automation Reference Review

**Date:** 2026-12-27  
**Round:** Additional independent review — new working reference  
**Workspace:** `dattastorejp-pixel/Discussion`

## Why this round exists

We have already completed multiple reviews of why Ultron Android automation is unreliable. The latest synthesis and final reviews are in this repository.

We have now added a concrete external reference supplied by the project owner:

- Python/desktop: https://github.com/steve1316/granblue-automation-pyautogui
- Android: https://github.com/steve1316/granblue-automation-android
- Our source-based case study: `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md`

The Android project README documents a Kotlin + React Native application using:

- MediaProjection for screen capture.
- OpenCV for image/template matching.
- Firebase ML Kit for text recognition.
- AccessibilityService for gestures.
- An overlay start/stop control and user-defined workflows.

The Python project uses PyAutoGUI, OpenCV template matching, and EasyOCR in a constrained desktop/browser environment.

The owner says this automation example works reliably in practice and wants us to understand what Ultron can learn from it. Treat that as the owner's reported experience, not an independently established benchmark. We have not run either project or tested it against Ultron.

## Your assignment

Conduct a focused technical review of this new reference and compare it directly with our existing Ultron analysis. Do not repeat a generic Android automation survey. We need to know whether this example changes our conclusion or architecture.

### 1. Inspect the reference projects

Where possible, inspect the actual source code, not just README descriptions. Start with the Android implementation because Ultron is an Android automation problem. Inspect the Python implementation only where it clarifies the design.

Identify concrete implementation details for:

- How screenshots are captured and delivered to the recognition pipeline.
- How OpenCV template matching is configured and how matches are accepted/rejected.
- How OCR is used, what text/geometry it returns, and how results influence decisions.
- How AccessibilityService gestures are dispatched.
- How the app sequences actions, waits for transitions, detects screen state, and handles errors.
- How start/stop, cancellation, overlays, logs, and user settings work.
- Whether the system verifies postconditions or merely assumes that dispatched actions succeeded.
- What environmental constraints and calibration assumptions are built into the implementation.

If source inspection is unavailable, state exactly what you could and could not inspect. Never invent implementation details.

### 2. Explain why it may be more reliable than Ultron

Separate evidence from inference. Consider:

- Narrow, game-specific scope versus arbitrary-app automation.
- Known screen layouts, display resolution, orientation, and browser constraints.
- Template matching versus coordinate guessing or semantic node lookup.
- OCR versus AccessibilityService text/node information.
- Deterministic user-defined scripts versus LLM-generated action sequences.
- Timing, waits, state transitions, and recovery.
- Human start/stop and visible runtime status.
- Dedicated capture and gesture channels.

Which of these are demonstrably present in the code? Which are plausible explanations only? What evidence would establish actual reliability?

### 3. Evaluate the architecture for Ultron

Give a practical recommendation for a hybrid perception and control system. Explicitly assess the roles and limits of:

- AccessibilityService UI tree and semantic actions.
- OCR (ML Kit, EasyOCR, or another Android-compatible option).
- OpenCV template matching / visual feature detection.
- MediaProjection screenshot capture.
- AccessibilityService gesture dispatch.
- Intents or app-provided APIs where available.
- A deterministic state machine/controller.
- The LLM planner.

Should OCR and computer vision be first-class perception modules? How should their outputs be fused with accessibility nodes? How should confidence, ambiguity, screen identity, and observation freshness be represented? When should the controller refuse to tap?

Do not assume every mechanism belongs in the first prototype. Prioritize the smallest useful design.

### 4. Distinguish transferable ideas from game-specific engineering

Make a table with:
- Reference feature/design.
- Evidence in source.
- Transferable to Ultron? (yes / partly / no).
- Necessary adaptation.
- Risk or limitation.

Pay special attention to whether template matching and OCR can generalize beyond a fixed game UI, and what happens when layouts, scaling, language, animations, or themes change.

### 5. Reconcile this reference with our previous reviews

Read at least:
- `DISCUSSION_REPORT.md`
- `AI_REVIEWS/google-ai-studio/FINAL_REVIEW.md`
- `AI_REVIEWS/grok/FINAL_REVIEW.md`
- `REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md`

Tell us explicitly:
- Does this reference materially change the central explanation of Ultron's failures?
- Does it correct or strengthen the previous recommendation to use AccessibilityService as the semantic control path?
- Does it justify making OCR and visual matching first-class components?
- Does it change the recommended first proof-of-concept?
- What did the previous reviews overlook?

### 6. Give a clear conclusion

Answer directly:

**What does Granblue Automation do differently that Ultron should learn from, and what should we actually build differently?**

Separate:
- Documented facts from the reference.
- Owner-reported reliability.
- Your own source-based findings.
- Engineering recommendations.
- Unknowns requiring real tests.

Do not claim the reference proves general-purpose Android automation is solved.

## Required output

Save your review as:

`AI_REVIEWS/google-ai-studio/GRANBLUE_REFERENCE_REVIEW.md`

Use these headings:

1. **Verdict: what this reference teaches us**
2. **What I verified in the source**
3. **Why this design may be more reliable**
4. **Transferable versus game-specific components**
5. **Recommended Ultron architecture**
6. **What previous reviews missed or should change**
7. **Final conclusion**
8. **Unknowns and validation needed**
9. **Sources**

Be decisive and technically specific. Include source paths, relevant symbols/classes/functions, and line references or GitHub permalinks wherever possible. Cite official Android documentation for platform behavior and the project source for implementation claims.

## Evidence, scope, and safety rules

- Label claims **[Documented]**, **[Source-inspected]**, **[Owner-reported]**, **[Inference / Hypothesis]**, or **[Proposal]**.
- Do not say you ran either project, reproduced its reliability, or tested Ultron unless you actually did.
- Do not treat stars, commits, README claims, or owner experience as a reliability benchmark.
- Do not invent source details. If you cannot inspect a file, say so.
- Do not copy source code into our repository. This is an architectural review; check license terms before proposing reuse.
- Do not recommend bypassing Android security, user consent, CAPTCHA, authentication, or protected UI.
- Do not assume root or unrestricted background control.
- This repository is public. Do not add credentials, tokens, private screenshots, or personal data.

## What happens after this round

GPT will compare this review against the existing reports and decide whether the architecture or conclusion needs revision. We may do another review if this new evidence reveals a material gap. Do not frame this as a forced final round; the goal is to reach a technically defensible conclusion, not to stop reviewing prematurely.
