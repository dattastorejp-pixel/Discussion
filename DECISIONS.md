# Decision Log

This file records decisions and the evidence behind them. A proposal is not a decision until it is explicitly accepted.

## Accepted project rules

### D-001 — Use a closed-loop controller
**Decision:** The system must observe the device, act, and verify the resulting state. Sending an input command is not sufficient evidence of task completion.

**Reason:** A command can be accepted while the target app ignores it, the wrong control is activated, or the UI remains in an unexpected state.

**Status:** Accepted as a project requirement.

### D-002 — Start with a narrow, harmless proof of concept
**Decision:** The first milestone will be one low-risk, reversible navigation task on a documented test environment.

**Reason:** A small test isolates the Android control path and verification logic before broad autonomy is attempted.

**Status:** Accepted as a project requirement.

### D-003 — Do not assume root
**Decision:** Root is not a baseline requirement. Evaluate supported Android mechanisms first.

**Reason:** Root increases setup, security, compatibility, and maintenance costs.

**Status:** Accepted as a project requirement.

### D-004 — No bypass of security or consent boundaries
**Decision:** The system must stop or request user intervention for protected screens, authentication, permission grants, and consequential actions.

**Reason:** Reliability does not justify bypassing platform or user security boundaries.

**Status:** Accepted as a project requirement.

## Initial hypotheses — not confirmed

- H-001: Ultron may have a reasoning/planning layer without a dependable Android execution bridge.
- H-002: The current failure may be caused by missing or revoked permissions/services.
- H-003: The system may lack fresh screen/UI observation or may use stale observations.
- H-004: It may dispatch actions without verifying postconditions.
- H-005: It may rely on coordinates or timing assumptions that break across layouts and app states.

These hypotheses must be tested against a reproducible failure trace.

## Open decisions

- Which exact Ultron app/build and Android device are under test?
- Is the intended deployment a normal Play-distributed app, a sideloaded companion app, a developer-controlled ADB setup, or a rooted personal device?
- Which Android control mechanism should power the first proof of concept?
- Should the first controller run entirely on-device, on a trusted local computer, or as a hybrid?
- What observation format should be the stable AI/controller interface?

## Decision record template

### D-XXX — Title
- **Decision:**
- **Status:** Proposed / Accepted / Rejected / Superseded
- **Evidence:**
- **Alternatives considered:**
- **Consequences:**
- **Date:**