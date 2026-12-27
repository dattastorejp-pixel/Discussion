# Ultron Android Automation — Research & Engineering Discussion

This repository investigates one question:

**Why can Ultron Android not reliably carry out real Android actions, and what would make that automation dependable, observable, and safe?**

The goal is not an AI that merely talks about operating a phone. The goal is a system that perceives device state, chooses a bounded action, executes it through an Android-supported mechanism, and verifies that the intended result happened.

## Start here

1. [Project brief](PROJECT_BRIEF.md) — problem definition, scope, and success criteria.
2. [Technical research](TECHNICAL_RESEARCH.md) — Android control surfaces, likely failure classes, and architecture hypotheses.
3. [Experiment plan](EXPERIMENT_PLAN.md) — controlled tests that turn assumptions into evidence.
4. [AI Studio handoff](AI_STUDIO_HANDOFF.md) — independent review tasks and questions.
5. [Decision log](DECISIONS.md) — decisions, evidence, and unresolved questions.
6. [Granblue Automation case study](REFERENCES/GRANBLUE_AUTOMATION_CASE_STUDY.md) — external Python + Android example using screenshots, OpenCV, OCR, and AccessibilityService.

## Working rules

- Separate observed facts, hypotheses, and proposals. Label them.
- Do not claim a capability works until tested on a real device or a clearly identified emulator.
- Record device model, Android version, app version, permissions, connection method, and test conditions.
- Prefer the least-privileged Android interface that can complete the task.
- A tap command being sent is not proof that the action succeeded. Verify the resulting UI or app state.
- Do not bypass Android security boundaries, user consent, authentication, payment confirmation, or protected system prompts.
- Do not store credentials, tokens, private screenshots, or personal data here. Redact test artifacts.
- AI reviewers should challenge assumptions and cite Android documentation or reproducible evidence.

## Current status

**Research phase.** This repository contains research, design proposals, and external reference material. No Android implementation or device-side test has been performed as part of this investigation.
