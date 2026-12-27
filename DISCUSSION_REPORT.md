# Discussion Report — Why Ultron Android Automation Does Not Work Reliably

**Date:** 2026-12-27  
**Purpose:** Consolidate the discussion and the two independent reviews before one final AI Studio review round.  
**Evidence status:** Research synthesis only. No physical-device or emulator test, OpenUltron build inspection, or reproduction trace has been recorded in this repository.

## 1. The actual question

The project is not asking whether an AI model can understand a screenshot or describe a sequence of taps. It is asking why Ultron cannot reliably carry out real actions on an Android device, and what system would make those actions dependable.

The central distinction is:

> Understanding what should happen is not the same as having a reliable, permitted mechanism to make it happen and prove that it happened.

A capable planner cannot compensate for a missing, restricted, unreliable, or poorly integrated Android execution path. Likewise, a powerful input mechanism cannot determine whether it acted on the correct control or achieved the user's goal.

## 2. The likely problem is at the boundary between AI and Android

The failure should be investigated across the full control loop:

1. **Observe:** Obtain a sufficiently complete, current view of the device (accessibility hierarchy, screenshot, app state, or a combination).
2. **Interpret:** Identify the current app, screen, relevant controls, overlays, and uncertainty.
3. **Plan:** Choose one bounded next action rather than issuing a long, fragile sequence.
4. **Authorize:** Check permissions, user consent, target package, and action risk.
5. **Execute:** Dispatch through an Android-supported mechanism that is actually available in the deployment environment.
6. **Verify:** Obtain a new observation and test whether the intended postcondition is true.
7. **Recover or stop:** Re-plan from the new state, request user help, or stop safely when the state is unknown or protected.

A failure at any stage can look like “the AI didn't tap correctly.” That description is too vague to diagnose the cause.

## 3. Main failure classes identified so far

These are **[Inference / Hypothesis]**, not confirmed defects in the installed Ultron build:

- **Missing or disconnected execution bridge:** The model can formulate actions, but no dependable Android-side component receives and executes them.
- **Permission or setup failure:** Accessibility, debugging, screen-capture consent, or another required capability is absent, restricted, revoked, or not active.
- **Insufficient observation:** The agent receives no screen state, incomplete hierarchy, inaccessible content, or a stale screenshot/tree.
- **Brittle targeting:** It relies on coordinates, transient node IDs, text matching, or bounds that change with scrolling, keyboard overlays, localization, display size, Compose/RecyclerView virtualization, or window changes.
- **Timing and lifecycle problems:** It acts before the UI settles, or Android/OEM lifecycle and battery behavior interrupt the service.
- **No verified feedback loop:** A dispatched command or successful API return is mistaken for proof that the intended UI transition occurred.
- **Weak failure handling:** Popups, permission dialogs, network delays, unexpected screens, cancellation, or concurrent tasks cause the plan to drift.
- **Platform/security boundaries:** Some screens or actions are deliberately unavailable to a service, require explicit user consent, or are protected by Android or app security controls.
- **AI/controller contract problems:** The planner and device controller disagree about supported operations, observation freshness, target identity, timeouts, or what “success” means.

## 4. What the Android mechanisms do—and do not—solve

The candidate mechanisms are complementary, not interchangeable:

| Mechanism | Potential role | Important limitation |
|---|---|---|
| AccessibilityService | User-enabled service for accessible UI structure and supported accessibility actions/gestures. | Requires explicit setup; coverage and actions vary by app and protected surface; lifecycle and policy constraints apply. |
| UI Automator | Structured UI inspection and interaction for Android testing. | Primarily a test/instrumentation mechanism; not automatically a general-purpose capability for an ordinary installed app. |
| ADB | Trusted development/debugging control and an independent diagnostic/oracle path. | Requires developer setup and a trusted host; not a silent capability of an ordinary app. |
| Shizuku | Broker for selected privileged APIs after user-started setup. | Not unrestricted control or a way to bypass Android security; adds setup and compatibility costs. |
| MediaProjection / accessibility screenshots | Visual observation where permitted and consented. | Pixels do not inherently provide semantic targets; consent, lifecycle, rate, and secure-window restrictions matter. |
| Intents / deep links / app APIs | Preferable direct routes for known supported tasks. | App-specific and only useful when the target app exposes the required entry point. |
| Root | Expanded control in some personal-device setups. | Major security, compatibility, and maintenance trade-off; not an assumed baseline. |

No one mechanism makes arbitrary Android automation universally reliable. The correct design depends on the target task, Android version, app surfaces, permissions, and intended distribution model.

## 5. Platform and distribution constraints

The reviews identify several important constraints that must be checked against current primary documentation and the exact target Android version:

- Google Play places strict conditions on AccessibilityService use, particularly for general-purpose autonomous action execution. A genuine accessibility use case and required disclosures cannot be replaced by simply declaring the service an accessibility tool.
- Android 13+ Restricted Settings can add user friction when enabling accessibility services for sideloaded apps.
- Android 14+ sensitive accessibility data protections can limit non-accessibility-tool services on marked views.
- FLAG_SECURE and other protected surfaces can prevent normal screenshot/observation paths.
- MediaProjection and foreground-service rules impose consent and lifecycle requirements.
- Background execution limits and OEM battery management can affect service continuity.

These constraints may explain some failures or restrict product distribution, but none has yet been demonstrated as the cause of the user's specific failure.

## 6. What the two reviews agree on

The Google AI Studio and Grok reviews converge on these points:

1. Keep a closed loop: observe, act, and verify. A dispatched tap is not task success.
2. Separate the AI planner from a deterministic Android-side controller.
3. Do not give the model unrestricted raw input authority; enforce package, action-risk, and safety policy in the controller.
4. Prefer semantic UI actions or supported app entry points over fixed coordinates.
5. Bind actions to observations and reject stale or ambiguous targets.
6. Start with a harmless, reversible task; do not introduce an LLM into the execution loop until the deterministic path is understood.
7. Do not assume root or bypass Android security/consent.
8. Do not claim OpenUltron internals or behavior without inspecting the exact source/build or obtaining a reproducible trace.

## 7. Remaining disagreement or choices to resolve

### A. First diagnostic: ADB bench or custom test app?

- **Grok's position:** Use a known Settings screen plus ADB/UI Automator first. It is the fastest way to establish whether the UI is observable and whether an independent input path works.
- **Earlier AI Studio direction:** A small controlled two-screen test app is useful for deterministic navigation and injected failure cases.
- **Synthesis:** These are not mutually exclusive. ADB + a known Settings screen is a cheap first diagnostic; a custom test app becomes useful later for controlled repeatability and failure injection. The final review should state the purpose and ordering clearly.

### B. How to handle observation freshness?

- A fixed 3-second age limit is likely too strict when a remote or local LLM is in the planning loop.
- A 10–15-second starting value was suggested by Grok, but it is still a proposal, not a measured universal threshold.
- **Synthesis:** Measure end-to-end planner latency and UI volatility. Make freshness configurable and action-sensitive. Always validate that the target still exists and remains appropriate immediately before dispatch; never treat a generous age budget as permission to act on a stale target.

### C. What should the first controller contract contain?

- A large contract may add complexity before the basic path works.
- A tiny contract may omit essential evidence, cancellation, or safety data.
- **Synthesis:** Start with the minimum fields needed to bind an action to a particular observation, identify the operation and target, enforce timeout/risk constraints, and return a verifiable outcome. Expand only when an experiment demonstrates the need.

### D. Is the current problem already diagnosed?

No. The reviews identify plausible failure classes and a sound investigation strategy, but there is no exact Ultron build, source inspection, device environment record, or failure trace. Therefore the project's specific root cause remains **unknown**.

## 8. Current best engineering direction

**[Proposal]** Use a layered architecture:

- **AI/orchestration:** interprets the user's goal, reasons over observations, selects one bounded action, and decides when to ask for help.
- **Policy gate:** enforces package allowlists, risk classes, user authorization, and protected-surface stop rules outside the model.
- **Deterministic Android controller:** owns supported device operations, target validation, timeouts, cancellation, and action dispatch.
- **Observation provider:** returns versioned, timestamped UI/screen evidence with device/display context.
- **Verifier:** independently checks the expected postcondition using a fresh observation or a stronger app/device oracle where available.
- **Recovery logic:** re-observes and re-plans only within bounded limits; otherwise stops and reports uncertainty.

For the first feasibility test, use a low-risk navigation task. Establish what can be observed and controlled with a known test surface before attempting broad third-party app automation. Keep the LLM out of the first deterministic execution test.

## 9. What is still unknown

The following are needed to identify the actual cause in the user's installation, rather than merely describe likely causes:

- Exact OpenUltron repository commit and installed APK version/hash.
- Whether the installed build's source is available and matches the APK.
- Device manufacturer/model, Android version/API level, and OEM software.
- Installation route and current permission/restricted-settings state.
- Which accessibility services are enabled and whether the relevant service remains connected.
- One redacted failure trace: observation received, requested action, controller/API result, and fresh post-action observation.
- The exact task/app/screen where the failure occurs.

No values should be invented. Do not publish credentials, private screenshots, personal data, or unredacted device identifiers in this public repository.

## 10. Evidence boundary and status

- **[Documented]:** Android/API and distribution-policy statements only where supported by current official documentation.
- **[Observed]:** There are currently no project-owned device observations or test results in this repository.
- **[Inference / Hypothesis]:** The failure classes and likely architectural explanations listed above.
- **[Proposal]:** The layered controller and diagnostic sequence.

**Current conclusion:** The most plausible general explanation is not simply that the AI is insufficiently intelligent. Reliable Android automation requires an actual permitted execution bridge, fresh observations, robust target selection, deterministic policy enforcement, and independent post-action verification. Which of these is failing in this particular Ultron installation is not yet established.

---

## References to the existing review material

- [Google AI Studio review](AI_REVIEWS/google-ai-studio/REVIEW.md)
- [Grok adversarial review](AI_REVIEWS/grok/REVIEW.md)
- [Technical research](TECHNICAL_RESEARCH.md)
- [Experiment plan](EXPERIMENT_PLAN.md)
- [Decision log](DECISIONS.md)
