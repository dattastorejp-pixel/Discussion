# Technical Research: Android Automation

This document is an investigation map, not a claim that any one method is already integrated into Ultron.

## 1. The architecture boundary

Treat the system as two cooperating parts:

- **AI/orchestration layer:** understands the user's goal, interprets observations, plans the next bounded step, and decides when uncertainty requires a pause.
- **Device-control layer:** obtains device state, exposes permitted actions, executes them, and returns machine-checkable results.

A model that can describe where a button appears does not automatically have permission or a mechanism to press it. A device-control API that can tap coordinates does not understand whether the tap was correct.

The integration contract between these layers is a major research target.

## 2. Android control surfaces to evaluate

| Mechanism | What it can offer | Constraints and questions |
|---|---|---|
| AccessibilityService | UI hierarchy access and accessibility actions for apps that expose accessible nodes; can support user-approved assistive automation. | Requires explicit user enablement; app behavior and node exposure vary; must respect Android and Play policy requirements. Does not guarantee access to every surface. |
| UI Automator | UI-level automation for testing, including inspection and interaction with app UI. | Commonly used in test/instrumentation contexts; determine whether the intended deployment model supports it. |
| ADB / shell input | Device-level test and debugging commands, including input injection in authorized debugging setups. | Requires a trusted debugging connection and developer configuration; not a normal silent capability of an installed app. |
| Shizuku | Allows supported apps to use certain privileged system APIs through a user-started service/ADB or root-backed setup. | Additional setup and compatibility surface; does not grant unrestricted access or bypass Android security. |
| MediaProjection | User-consented screen capture or media projection. | Requires user consent and foreground/service lifecycle handling; screen pixels alone do not provide semantic UI structure. |
| Intents / deep links / app APIs | Direct, often more stable app navigation or task execution where an app exposes supported entry points. | App-specific; may not expose the desired workflow; not a universal control channel. |
| Root | Broader system-level control in some environments. | High security and maintenance cost; changes the threat model and device compatibility. Do not make root a baseline assumption. |

These are candidate mechanisms, not interchangeable solutions. Evaluate them against the actual device, Android release, target apps, distribution model, and user-consent requirements.

## 3. Likely failure classes

These are hypotheses to test, not confirmed Ultron defects:

1. **No execution bridge:** the model can plan actions but has no connected service capable of dispatching them to Android.
2. **Permission/setup gap:** a required service, accessibility permission, debugging connection, or screen-capture consent is missing or revoked.
3. **Observation gap:** the model receives no screen state, stale frames, or insufficient UI hierarchy information.
4. **Targeting gap:** the system confuses similar controls, relies on brittle coordinates, or fails under scrolling, scaling, localization, or layout changes.
5. **Timing gap:** it acts before animations, loading, or navigation have completed.
6. **No closed loop:** it sends a tap and assumes success instead of observing the post-action state.
7. **No recovery policy:** a popup, permission prompt, network delay, or unexpected screen causes the plan to drift.
8. **Tool-contract mismatch:** the AI requests an action the device bridge does not support, or the bridge returns ambiguous status.
9. **Lifecycle/background limits:** Android suspends or restricts the service, or the target app changes focus.
10. **Security boundary:** the requested action is on a protected surface or requires user authentication/consent.

## 4. Proposed closed-loop architecture

Candidate flow:

**User goal → Task planner → Policy/confirmation gate → Device controller**

**Device controller → Observation provider → State interpreter → Task planner**

The controller should expose explicit operations rather than an opaque “do everything” command:

- get device information
- capture screen or retrieve UI hierarchy
- tap a semantic target
- swipe
- press Back
- launch an app through a package or intent
- wait for a condition with a timeout
- verify a condition

This is a conceptual interface. Select the actual API and supported operations only after testing the Android mechanism.

Each action request should include:
- unique action ID;
- observation/version it was based on;
- semantic target where possible, with coordinates only as a fallback;
- timeout and bounded retry policy;
- risk classification;
- expected postcondition.

Each result should include:
- action ID and execution method;
- accepted/rejected/started/completed status;
- timestamps and error details;
- fresh observation or verification result;
- whether user intervention is required.

## 5. Reliability design requirements

- Prefer semantic UI nodes and stable app entry points over fixed screen coordinates.
- If coordinates are unavoidable, bind them to a fresh screenshot and known display dimensions/orientation.
- Re-observe after navigation, scrolling, dialogs, and any action that can change layout.
- Use explicit waits for observable conditions, not arbitrary long sleeps as the only synchronization mechanism.
- Make retries idempotent where possible. Never blindly repeat a payment, send, delete, or submit action.
- Distinguish “command accepted” from “action completed” and “postcondition verified.”
- Keep a concise, redacted event trace for debugging.
- Stop when the screen is unknown, the UI target is ambiguous, or a security/consent boundary appears.

## 6. Questions requiring primary-source research

1. Which Android versions and APIs are relevant to the target device?
2. What can AccessibilityService observe and perform on the target app's screens?
3. What are the current MediaProjection consent and foreground-service requirements?
4. Which deployment model can legitimately use UI Automator or ADB?
5. What capabilities and limitations does Shizuku expose for the proposed use?
6. What Android restrictions apply to background execution and foreground services?
7. What policy requirements apply if this is intended for public distribution?
8. Can a supported app intent or API avoid fragile UI automation for the first task?

Use current official Android documentation and official tool documentation. Record exact source URLs and access dates.

## 7. Initial source starting points

- Android Accessibility services: https://developer.android.com/guide/topics/ui/accessibility/service
- Android UI Automator: https://developer.android.com/training/testing/other-components/ui-automator
- Android MediaProjection: https://developer.android.com/media/grow/media-projection
- Android intents and filters: https://developer.android.com/guide/components/intents-filters
- Android background work: https://developer.android.com/develop/background-work
- Shizuku project/documentation: https://shizuku.rikka.app/

Check these sources for current requirements before implementation; Android behavior and policy requirements evolve.