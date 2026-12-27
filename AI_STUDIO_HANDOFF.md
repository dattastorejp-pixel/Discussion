# AI Studio Handoff — Independent Technical Review

## Context

We are investigating why **Ultron Android cannot reliably automate an Android device** and what is required to make it dependable.

This repository is the shared research workspace. The current documents are an initial problem definition and architecture hypotheses, not implementation findings. No device test has yet been recorded here.

## Your assignment

Act as an independent Android systems engineer and skeptical reviewer. Do not simply agree with the proposed architecture. Find missing constraints, incorrect assumptions, and a practical path to evidence.

### 1. Diagnose the problem framing

- Is the observe → plan → authorize → execute → verify → recover model complete?
- What important Android or agent-system failure classes are missing?
- What information must we collect from the actual Ultron installation before diagnosing it?
- Which failures are likely Android platform limitations versus missing implementation or integration?

### 2. Compare Android control mechanisms

Evaluate AccessibilityService, UI Automator, ADB, Shizuku, MediaProjection, app intents/deep links, and root.

For each, report:
- What it can and cannot do.
- Required permissions, user setup, and lifecycle constraints.
- Whether it suits a normal installed app, a developer/test setup, or a rooted device.
- Compatibility and maintenance risks.
- Security and distribution/policy implications.
- Best use case in this project.

Use current official documentation as primary evidence. Link sources and distinguish documented facts from inference.

### 3. Challenge the proposed architecture

Review TECHNICAL_RESEARCH.md.

Examine:
- How observations should be represented and timestamped.
- How to avoid stale screenshots and stale UI-node references.
- Semantic target selection versus coordinate fallback.
- The action/result contract between AI and Android.
- Timeouts, waits, retries, idempotency, and cancellation.
- How to prove a postcondition instead of trusting a tool response.
- Handling of permission prompts, secure surfaces, authentication, and consequential actions.
- Whether a local on-device controller, companion service, ADB bridge, or hybrid design is most appropriate.

### 4. Propose the smallest credible proof of concept

Give a concrete plan for a harmless, reversible task on a real Android device.

Include required hardware/software and setup, minimum permissions, components and data flow, step-by-step procedure, expected logs and pass/fail conditions, likely failure modes, and what should be postponed.

### 5. Review the experiment plan

Identify weak measurements, missing controls, and ways a test could falsely appear to pass. Recommend a minimum number of repetitions before drawing conclusions. Distinguish prototype feasibility from production reliability.

## Required response format

Return your review with these headings:

1. **Executive verdict**
2. **Critical corrections**
3. **Android mechanism comparison**
4. **Recommended architecture**
5. **First proof of concept**
6. **Failure modes and safety boundaries**
7. **Revised experiments and metrics**
8. **Open questions for the project owner**
9. **Sources**

For every important claim, provide a source link or label it clearly as an inference/hypothesis. Be direct. If a proposal is flawed, say exactly why and replace it with a better one.

## Constraints

- Do not claim you tested the user's phone or Ultron installation.
- Do not invent device specifications, app internals, APIs, or permissions.
- Do not recommend bypassing Android security, consent, authentication, or protected UI.
- Do not suggest root as a default requirement.
- Do not implement code yet. This stage is independent research and design review.
- Save your response as a proposed review in AI_REVIEWS/google-ai-studio/ if you have repository write access; otherwise return the complete Markdown for the project owner to add.