# OpenUltron Reliability Investigation — Findings and Recommended Fixes

## Purpose

This document summarizes the independent investigation of OpenUltron's Android automation reliability and proposes a prioritized path for improving the existing implementation. It is intended to help the OpenUltron maintainers review the findings and decide what to reproduce, fix, and test.

This is a research handoff, not an official OpenUltron specification or a claim that the proposed defects have all been reproduced on a physical device.

## Executive conclusion

**Fix and validate the existing automation loop before expanding it with computer vision.**

The source reviewed already contains meaningful automation infrastructure, including an AccessibilityService bridge, gesture dispatch, a gesture result callback, a visible stop mechanism, single-flight handling, confirmations for risky actions, and deterministic Learn & Replay functionality.

The investigation therefore does not support an immediate full rewrite or an assumption that the basic Android execution bridge is entirely missing.

The inspected Pilot observation path is primarily based on Accessibility-tree text. That creates a real architectural blind spot for controls that are not exposed well through accessibility, but adding OCR and coordinate tapping before fixing target selection and action verification could simply conceal existing execution bugs.

Recommended order:

1. Reproduce and classify a real failure on the installed APK.
2. Fix the existing prompt, target-selection, dispatch, freshness, and verification weaknesses.
3. Add screenshot-based visual understanding as a complementary fallback for screens or controls the accessibility tree genuinely cannot describe.

---

## 1. What the source audit found

The OpenUltron Pilot source audit examined the public OpenUltron repository at:

- Repository: https://github.com/codeWithNitish01/OpenUltron
- Audited source commit: `f412cac82da8606dc847585bc82100722e0edec4`

The detailed audit is in [REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md](REFERENCES/OPENULTRON_PILOT_SOURCE_AUDIT.md).

### Existing capabilities observed in the inspected source

The reviewed implementation already includes:

- An Android AccessibilityService bridge.
- Accessibility window and node extraction.
- Gesture dispatch through Android accessibility APIs.
- A GestureResultCallback with a bounded wait.
- A visible STOP overlay and a double-Volume-Down kill switch.
- Single-flight protection.
- Confirmation and protection logic for certain risky actions.
- Deterministic Learn & Replay modes.

These are useful foundations and should be preserved where they are working correctly.

### Important perception finding

The inspected **Pilot observation path** uses accessibility-window/node information to construct a text observation. The audit did not find screenshot capture, OCR, or visual perception in that particular Pilot path.

This statement is deliberately limited to the inspected Pilot path. It does **not** establish that no other part of the entire OpenUltron application has screenshot or image-processing functionality.

The tree walker also applies limits and filters, including a maximum item count and observation length, bounded label extraction, and exclusion of input-method and accessibility-overlay windows. Consequently, the model may receive an incomplete representation of what is visibly on screen.

A visible icon, custom-rendered control, or control with poor accessibility metadata may not be represented as a usable target.

---

## 2. Suspected reliability issues to investigate and fix

The source audit identified the following concrete areas. They should be treated as source-level findings and testable hypotheses until confirmed against the exact installed APK and a real-device trace.

### A. Prompt examples may bias the model toward pressing Enter

The inspected Pilot rules include an example that types text and then presses Enter. If examples dominate the model's interpretation, it may choose Enter when the intended action is to tap a visible button.

**Recommended fix**
- Review and diversify action examples.
- Make the distinction between typing, submitting with Enter, and tapping a visible control explicit.
- Prefer an identified target action when a visible button is the requested control.
- Add tests where the correct action is tapping a button rather than pressing Enter.

### B. `push()` may report success without proving the UI action worked

The audited implementation can return success when `ACTION_CLICK` returns true. That return value indicates that the accessibility action was accepted, not necessarily that the intended application state changed.

**Recommended fix**
- Treat dispatch acceptance and task success as separate outcomes.
- Capture a fresh post-action observation.
- Check an expected postcondition, such as navigation to the requested screen, a switch changing state, or a dialog appearing/disappearing.
- Return a distinct failure or uncertain result when the expected state cannot be verified.
- Do not blindly repeat potentially non-idempotent actions.

### C. Soft-keyboard (IME) occlusion

The Pilot observation path excludes input-method windows. A target can therefore appear in the observation even when the on-screen keyboard covers it or changes the usable screen area.

**Recommended fix**
- Detect keyboard visibility and relevant window/display bounds.
- Check whether the target's bounds overlap the keyboard or other obstructing system UI.
- Re-observe after dismissing the keyboard when appropriate.
- Refuse or re-plan an obscured tap instead of dispatching it blindly.

### D. Loose prefix matching in `pick()`

The audit identified prefix matching for labels of four or more characters. Similar labels can collide, allowing an ambiguous request to resolve to the wrong node.

**Recommended fix**
- Prefer stable target IDs from the current observation.
- Use exact normalized matches before any fallback.
- If multiple candidates match, return an explicit AMBIGUOUS result and ask the planner to disambiguate.
- Never silently choose the first approximate match.
- Add collision and near-match regression tests.

### E. Stale observations after slow LLM responses

The model may take a significant amount of time to respond. A freshness check based only on whether a node can still be refreshed and remains visible may not establish that the same screen, window, package, orientation, or target context is still current.

**Recommended fix**
- Associate each observation with an ID/version and capture time.
- Before dispatch, validate the current package/window, display geometry/orientation, target identity, visibility, and relevant bounds against the observation.
- Invalidate the plan when the UI has materially changed.
- Re-observe and re-plan rather than acting on stale coordinates or node references.
- Add tests simulating delayed model responses and intervening screen changes.

### F. Target selection and click fallback need stronger safeguards

The audit also identified possible weaknesses around center-point gesture fallback and target resolution. A node's center may be covered, outside the usable region, or unsuitable for a gesture even when the node exists.

**Recommended fix**
- Validate bounds, visibility, display area, and obstruction before gesture fallback.
- Prefer semantic accessibility actions when they are reliable.
- Use coordinate gestures only for a validated target from a current observation.
- Verify the resulting state independently.

### G. Observation truncation and missing controls

The Pilot tree walker has caps on the number and size of extracted items, plus bounded label aggregation. This can omit useful context or leave controls represented only as plain text.

**Recommended fix**
- Make truncation explicit in the observation metadata.
- Preserve important interactive nodes and their stable identifiers.
- Avoid presenting incomplete observations as if they were a complete screen description.
- Add diagnostics showing which windows/nodes were skipped and why, with sensitive content redacted.

---

## 3. Required real-device confirmation

A physical-device trace is the missing evidence needed to determine which suspected issue actually explains the reported failure.

Before changing behavior, confirm:

1. The installed APK's version/build identity and, if possible, source commit.
2. Whether that APK corresponds to the audited public source revision.
3. One reproducible failing task and the exact screen where it fails.

Capture one end-to-end trace containing, with sensitive text redacted:

- App/build identity and Android version.
- Observation ID, timestamp, package/window identity, and screen geometry.
- Accessibility observation supplied to the model.
- Exact model action/response.
- Resolved target ID, label, bounds, and matching method.
- Whether semantic `ACTION_CLICK` or gesture fallback was used.
- Dispatch result and gesture callback result, if applicable.
- Fresh post-action observation and whether the expected postcondition was met.

Classify the failure as one or more of:

- The model chose the wrong action (for example, Enter instead of tap).
- The observation omitted or misrepresented the intended target.
- Target matching selected the wrong node.
- The target was stale or obstructed.
- The action was dispatched but the UI did not respond.
- The UI changed, but the controller failed to verify the result.

**Do not claim a real-device root cause until this trace exists.** The installed APK has not been confirmed to match the audited commit, and this investigation has not independently run the APK on the user's phone.

---

## 4. Vision: add it only where accessibility is insufficient

Once the existing controller has reliable freshness checks, safe target resolution, and independent post-action verification, visual perception can address genuine accessibility blind spots.

### Proposed complementary design

On supported Android versions (Android 11 / API 30 and later), investigate using `AccessibilityService.takeScreenshot()` to capture the current display.

Provide a vision-capable model with:
- The screenshot.
- A structured accessibility-tree observation.
- Numbered boxes/overlays for eligible accessibility targets.
- Stable target IDs and bounds.
- Observation ID, capture time, display size, and orientation.

The model should identify the intended visual control and, whenever possible, associate it with one of the numbered accessibility targets. The controller should then execute the corresponding semantic accessibility action.

### Fallback hierarchy

1. **Accessibility semantic target/action** when the tree provides a clear, current, usable target.
2. **Screenshot + visual understanding** to interpret the screen and associate a control with a tree target.
3. **OCR** to recover text and locations when the tree does not expose useful labels.
4. **Raw coordinate gesture** only as a guarded fallback when the target cannot be operated semantically and its location has been validated against a fresh screenshot.

OCR alone is not general visual understanding: it reads text but does not inherently establish the meaning or clickability of icons and graphical controls.

### Vision safeguards

- Tie every screenshot and target to the same observation ID.
- Account for rotation, scaling, insets, system bars, and coordinate transforms.
- Reject stale screenshots and stale model responses.
- Check keyboard/system-window occlusion.
- Require adequate confidence and reject ambiguous targets.
- Keep user-visible Stop/cancellation behavior.
- Verify the expected postcondition after every action.
- Do not use visual fallback to bypass protected screens, permission boundaries, or user confirmations.

The screenshot API has platform/version and service constraints; confirm its behavior on supported devices before making it a required dependency.

---

## 5. Implementation and regression-test order

Recommended order for maintainers:

| Priority | Work | Acceptance evidence |
|---|---|---|
| P0 | Identify installed build and capture a real failing trace | Build identity and complete redacted trace |
| P1 | Fix prompt Enter bias | Test chooses tap for a visible button |
| P1 | Fix `push()` success semantics | Dispatch acceptance alone never means task success |
| P1 | Add IME/occlusion checks | Covered targets are rejected or safely re-planned |
| P1 | Tighten `pick()` matching | Ambiguous prefix matches never silently select a target |
| P1 | Add observation freshness validation | Delayed response cannot act on changed screen context |
| P1 | Add postcondition verification | Navigation/toggle/action result is independently checked |
| P2 | Improve tree diagnostics and truncation reporting | Missing/omitted targets are observable in logs |
| P2 | Prototype screenshot + numbered tree targets | Vision can associate a visible control with a valid tree target |
| P2 | Add OCR/coordinate fallback for inaccessible controls | Fallback is gated, current, and independently verified |

The P0 trace should guide the exact repair order if it reveals a more fundamental issue.

---

## 6. Lessons from independent reviews and Granblue reference

Google AI Studio and Grok broadly support a constrained, deterministic controller with clear separation between perception, planning, execution, and verification.

The Granblue Automation Android project is a useful reference for deterministic workflows, explicit user controls, visual matching in a known game interface, and screen-state checks. It is not proof that OpenUltron should adopt the same visual stack for general Android applications.

The reviews caution against adding OpenCV, ML Kit OCR, or MediaProjection to the first repair pass without evidence that the target interfaces lack usable accessibility information. They also highlight implementation details worth examining, such as screenshot lifecycle behavior, gesture callbacks, cancellation, asset variants, and licensing.

These are independent source reviews, not physical-device validation.

---

## 7. Scope and evidence boundaries

This investigation has:
- Reviewed the cited public OpenUltron source revision.
- Identified concrete implementation areas for further validation.
- Collected independent AI reviews.
- Compared the approach with a separate Android automation project.
- Developed a prioritized repair and vision-fallback proposal.

This investigation has **not**:
- Confirmed that the user's installed APK matches the audited source commit.
- Captured or analyzed a real failing trace from the user's phone.
- Built, installed, or executed a modified OpenUltron APK.
- Confirmed that every suspected issue occurs in real use.
- Implemented or benchmarked the proposed fixes or vision pipeline.

Please treat source findings, hypotheses, recommendations, and device-confirmed results as separate evidence categories.

---

## Final recommendation

Do not replace the existing automation system with vision-first coordinate tapping yet.

First establish what the installed build actually does, capture a real failure, and fix the controller's target selection, freshness, occlusion, dispatch semantics, and postcondition verification. Then add screenshot-based visual understanding as a complementary capability for controls the Accessibility tree genuinely cannot describe or operate.

**The goal is reliable automation, not merely more sophisticated perception: Ultron must understand the requested task, identify the correct current target, execute the action safely, verify the actual result, recover when necessary, and report honestly.**

**Fix what is broken. Prove it works on a real device. Add vision where it is needed. Never confuse an attempted action with a successful one.**
