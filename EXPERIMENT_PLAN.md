# Experiment Plan

## Objective

Find the first point of failure in the chain: observe → interpret → plan → authorize → execute → verify → recover.

Do not start by building a broad autonomous agent. First prove that the device can be observed and controlled through a supported, documented path.

## Experiment 0 — Record the environment

Before testing, record:

- Device manufacturer/model:
- Android version and API level:
- Build number:
- Physical device or emulator:
- Ultron app/package/version:
- Target test app and version:
- Screen resolution, density, and orientation:
- Enabled permissions/services:
- ADB availability and connection type:
- Shizuku/root availability, if any:
- Network conditions:
- Test date/time:

Redact serial numbers, account identifiers, tokens, and personal information before committing records.

## Experiment 1 — Observation only

**Question:** Can Ultron obtain a fresh and useful representation of the current screen?

Procedure:
1. Open a harmless test screen manually.
2. Ask the observation component for a screenshot and, separately if supported, a UI hierarchy.
3. Confirm the capture timestamp and display dimensions.
4. Compare the returned state with the actual device screen.
5. Repeat after rotating the screen or navigating to a second test screen.

Record capture success/failure, latency, freshness, relevant UI nodes/text, and any redacted error or permission prompt.

**Pass condition:** the system can reliably identify the current test screen from fresh observation. This does not prove it can act.

## Experiment 2 — One harmless action

**Question:** Can the control layer perform one bounded, reversible action?

Procedure:
1. Use a dedicated test app or harmless screen.
2. Identify a navigation control from a fresh observation.
3. Dispatch one action through the selected Android mechanism.
4. Obtain a new observation.
5. Verify the expected destination or state change.

**Pass condition:** the intended postcondition is observed. A successful API response alone is insufficient.

## Experiment 3 — Timing and state changes

Repeat the harmless action under slow loading, animation, delayed response, different screen size/orientation, and a harmless unexpected dialog.

**Pass condition:** the controller waits for observable conditions, does not act on stale state, and stops safely when the target is ambiguous.

## Experiment 4 — Recovery and truthful reporting

Induce a safe failure, such as denying a nonessential permission or presenting an unexpected test dialog.

**Pass condition:** Ultron detects that the expected state was not reached, does not report success, stops or requests user intervention, and records which stage failed.

## Metrics

| Metric | Definition |
|---|---|
| Verified completion rate | Verified completed tasks / total attempts |
| False-success rate | Tasks reported successful without verified postcondition / total attempts |
| Observation latency | Time from capture request to usable observation |
| Action latency | Time from dispatch to action result |
| End-to-end latency | Time from task start to verified completion |
| Recovery rate | Recoverable failures safely resolved / recoverable failures |
| Intervention rate | Runs requiring user intervention / total attempts |

Report raw counts alongside percentages. Keep sample size visible; do not overstate results from a small number of runs.

## Experiment record template

Copy this section into a new file under EXPERIMENTS/ for every test.

### Metadata
- ID:
- Date:
- Device / Android:
- Ultron build:
- Control mechanism:
- Target app:
- Operator:

### Hypothesis
What do we expect, and why?

### Setup
List permissions, services, settings, and exact initial state.

### Procedure
Write steps so another person can reproduce the run.

### Expected result
Define the postcondition before running the test.

### Actual result
Record what happened, including errors and unexpected screens.

### Evidence
Add redacted logs/screenshots or links. Do not commit secrets or personal data.

### Outcome
- [ ] Pass
- [ ] Fail
- [ ] Inconclusive

### Interpretation
Separate observed facts from hypotheses.

### Next experiment
What single uncertainty should be tested next?