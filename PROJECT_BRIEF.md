# Project Brief: Reliable Android Automation for Ultron

## 1. The problem

Ultron Android is expected to do more than answer questions: it should be able to operate an Android device. The current problem report is that it cannot perform Android automation reliably.

That statement is the starting observation, not yet a diagnosis. We do not yet have a verified failure log, device specification, Android version, Ultron build, or reproducible task trace in this repository. Collect those before deciding what is broken.

## 2. The central question

**What prevents Ultron from consistently completing Android tasks, and what architecture would let it perceive, act, verify, and recover without pretending an action succeeded?**

Investigate the full chain:

1. Understand the request — convert the user's goal into a bounded task.
2. Observe the device — obtain current screen/UI state and relevant context.
3. Plan — select the next action based on the observation.
4. Authorize — check permissions, risk, and whether confirmation is required.
5. Execute — invoke an Android-supported control mechanism.
6. Verify — confirm the expected state change actually occurred.
7. Recover — handle delays, dialogs, changed layouts, failed taps, and unexpected states.
8. Report — provide an evidence-based success, partial-success, or failure result.

A failure at any link can look like “the AI cannot control Android.” Isolate the link instead of guessing.

## 3. Scope

### In scope
- Diagnose current Ultron Android automation failure modes.
- Evaluate Android-supported control interfaces and permission requirements.
- Separate AI reasoning/perception from the Android execution layer.
- Design a closed-loop observe → decide → act → verify controller.
- Build a small proof of concept after the design is reviewed.
- Measure reliability, latency, recovery rate, and false-success rate.
- Define safe handling for sensitive or irreversible actions.

### Out of scope for the first milestone
- Unrestricted control of every app or Android screen.
- Circumventing permission prompts, lock screens, secure surfaces, or app security controls.
- Silent actions involving payments, purchases, messages, account deletion, or other high-impact changes.
- Assuming root access is available or required.
- Building a large general-purpose agent before a narrow end-to-end task works.

## 4. First milestone

Demonstrate one low-risk task end to end on a named test device:

- Open a designated test app.
- Observe and identify a known UI element.
- Perform one harmless navigation action.
- Observe the resulting screen.
- Verify that the expected state was reached.
- If verification fails, stop or recover safely and report failure accurately.

Select the exact app and task once the test environment is documented. Do not use a real account or perform a consequential action for the first proof of concept.

## 5. Definition of reliable

A successful prototype must demonstrate:

- **Grounded perception:** actions are based on current device state, not stale screenshots or assumed coordinates.
- **Action traceability:** every attempted action is logged with its target, method, and result.
- **Postcondition verification:** success is declared only when the expected state is observed.
- **Bounded retries:** retries are limited, state-aware, and do not repeat consequential actions blindly.
- **Safe stopping:** uncertainty, permission denial, or unexpected screens cause a pause.
- **Reproducibility:** another reviewer can follow the test procedure and understand the result.

For repeated runs, report the number of attempts and verified completions. A single successful run is not proof of general reliability.

## 6. Evidence standard

Label every technical claim as one of:

- **Observed:** directly reproduced or measured, with a test record.
- **Documented:** supported by an authoritative Android or tool reference.
- **Hypothesis:** plausible explanation that still needs testing.
- **Proposal:** suggested design, not yet implemented.

## 7. Unknowns to collect

- Exact Ultron app/package name, version, and build.
- Device model and Android version/API level.
- Physical device or emulator.
- Whether ADB, wireless debugging, Shizuku, root, or a companion app is available.
- Permissions Ultron currently has.
- Exact task that fails and what the failure looks like.
- Whether failure occurs during observation, target selection, action dispatch, or verification.
- Redacted logs, screenshots, and timestamps from a reproducible failure.

## 8. Guiding principle

**An instruction being issued is not an action being completed. An action being completed is not a task being verified.**

Ultron should only claim success when it has evidence of the intended postcondition.