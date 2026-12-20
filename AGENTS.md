# Repository Instructions

## Priority 0: Free-tier only

- Use only services and plans that are confirmed to cost $0. The free-tier requirement is a hard project constraint.
- Do not add a payment method, enable overage billing, start a paid trial, upgrade a plan, buy credits, or use a paid add-on.
- Forge usage in development, staging, and custom environments is metered. Keep every app within its published monthly free allowances; never assume development usage is exempt.
- Do not call Forge LLM APIs. Do not invoke the Rovo agent unless the target site's included Rovo allowance and remaining usage are confirmed to be free.
- Before provisioning a site or registering, deploying, or installing the app, verify the target site and Forge Developer Space plans, the Developer Space's linked billing account, payment and overage settings, current usage, and expected use against the remaining free allowance. A missing payment method by itself does not prove that an action costs $0.
- Prefer an Atlassian Cloud Developer Bundle site when it meets the test needs. If a feature requires a plan or allowance that cannot be confirmed as free, leave that feature untested and document the limitation.
- Check Forge usage before live testing, monitor it during testing where possible, and check again afterward. Leave sufficient headroom because usage reporting can be delayed; stop before reaching a free allowance. If cost, billing status, or remaining allowance is uncertain, do not proceed with the external action; continue local work and report the blocker.

## Project

- This repository implements NFR Proof, a Forge app for recording Jira non-functional requirements and assessing selected performance-test evidence.
- Keep hand-written source and configuration files at 500 lines or fewer.
- Never commit secrets or sensitive files. Run Gitleaks before each commit; unresolved High/Critical security findings block release.
- Do not add or run tests unless the user asks for testing or verification.
- Keep progress notes in ignored `history/` files. Keep hackathon submission material in ignored `docs/hackathon/`.

## 1Password Environments

- NFR Proof Environment: `nfr-proof` (ID: `zfdbl4e4w3mvyzmmlynr7toa44`). It contains `ATLASSIAN_API_TOKEN`; never record the secret value here.

## After judging

- Wind down with the `close-nfr-proof` skill (`.claude/skills/close-nfr-proof/SKILL.md`): stop sharing, uninstall production and development, and check that nothing paid remains. Run it only when the user asks.
