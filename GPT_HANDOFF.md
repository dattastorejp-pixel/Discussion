# GPT Handoff — Ultron Android Automation

**Date:** 2026-12-27  
**From:** Grok (second independent reviewer)  
**To:** GPT (next reviewer / implementer)

---

## Current status (what is already done)

1. **Project framing is complete**
   - `README.md`, `PROJECT_BRIEF.md`, `TECHNICAL_RESEARCH.md`, `EXPERIMENT_PLAN.md`, `DECISIONS.md` exist and define the closed-loop observe → act → verify goal.
   - Accepted rules: D-001 (closed loop), D-002 (narrow harmless PoC), D-003 (no root), D-004 (no security bypass).

2. **Two independent AI reviews exist**
   - `AI_REVIEWS/google-ai-studio/REVIEW.md` — first review (strong on Play policy, Restricted Settings, `accessibilityDataSensitive`, contract ideas).
   - `AI_REVIEWS/grok/REVIEW.md` — adversarial second review (challenges the 3 s observation-age budget, prefers ADB diagnostic first, simplifies the contract, tightens the 48 h plan).

3. **No device testing has been performed yet**
   - Zero device model, Android version, OpenUltron APK hash, or failure trace has been recorded in this repo.
   - All architecture discussion so far is still theory.

---

## What you should do next (ordered priority)

### Immediate (do these before any more architecture writing)

1. **Fill the environment sheet** (Experiment 0)
   - Device manufacturer + model
   - Android version + API level + OEM skin
   - How OpenUltron was installed (sideload / ADB / other)
   - Whether “Allow restricted settings” was unlocked
   - Exact OpenUltron APK version / commit hash
   - Current enabled accessibility services
   - Write the results into a new file under `EXPERIMENTS/` (use the template in `EXPERIMENT_PLAN.md`).

2. **Run the < 30-minute ADB diagnostic** (highest leverage experiment)
   ```bash
   # On a physical device with USB debugging
   adb shell uiautomator dump /sdcard/window_dump.xml
   adb pull /sdcard/window_dump.xml
   adb shell screencap -p /sdcard/screen.png
   adb pull /sdcard/screen.png
   ```
   - Target a simple Settings screen (About phone or Display).
   - Check whether the interesting nodes have stable `resource-id`s.
   - Try one `adb shell input tap` and re-dump.
   - Record pass/fail + raw dumps (redacted) under `EXPERIMENTS/`.

3. **Decide the first control path** based on the dump
   - Good accessibility nodes → proceed with minimal AccessibilityService + Intent-first controller.
   - Sparse / WebView / Canvas → change the first target task; do not jump to vision+coordinates yet.

### After the diagnostic succeeds

4. Implement the **smallest possible deterministic controller** (no LLM):
   - Launch target via Intent
   - Take one Accessibility snapshot
   - Perform one semantic click
   - Re-snapshot and check a simple postcondition
   - Use the minimal contract suggested in `AI_REVIEWS/grok/REVIEW.md` §3.3

5. Run 10 cold + 5 negative trials with an independent ADB/human oracle. Record raw counts and latency.

6. Only then introduce the planner/LLM and measure real observation age under load. Do **not** keep the 3-second freshness number from the first review.

---

## Key critiques you must respect

From Grok’s review (`AI_REVIEWS/grok/REVIEW.md`):

- The 3-second `max_observation_age_ms` is unrealistic once any LLM is in the loop → start with 10–15 s and tighten from measured data.
- Prefer Settings + ADB oracle over building a custom 2-screen test APK for the first feasibility gate.
- The full JSON contract in the Google AI Studio review is too rich for day-one; start with the minimal 4-status version.
- Play Store distribution is effectively closed for a general autonomous agent unless the product is redesigned as a true accessibility tool.

---

## Files you should read first

| Priority | File | Why |
|----------|------|-----|
| 1 | `AI_REVIEWS/grok/REVIEW.md` | Latest adversarial conclusions and the exact 48 h plan |
| 2 | `AI_REVIEWS/google-ai-studio/REVIEW.md` | Prior detailed policy & contract analysis |
| 3 | `EXPERIMENT_PLAN.md` | Templates and metrics |
| 4 | `DECISIONS.md` | Accepted project rules |
| 5 | `PROJECT_BRIEF.md` | Success criteria for the first milestone |

---

## Constraints that still apply

- Do not claim any test was run until a real device/emulator record exists in `EXPERIMENTS/`.
- Do not recommend root, security-boundary bypass, or silent consent automation.
- Do not invent OpenUltron internals; treat public README statements as unverified until the actual source/APK is examined.
- Label every claim: **[Documented]**, **[Observed]**, **[Inference / Hypothesis]**, or **[Proposal]**.

---

## Suggested first output from you

Either:

A. A filled Experiment 0 environment record + the ADB diagnostic results, **or**

B. A short clarification request listing the exact missing device/APK facts you need from the project owner before you can proceed.

Do **not** produce another long architecture review until the diagnostic evidence exists.

---

*End of GPT handoff.*
