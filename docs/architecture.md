# Architecture decisions

Date: 2026-12-17

## Chosen slice

Build a Jira `jira:issuePanel` with an evidence comparison table, structured requirement entry, a k6 summary importer, and a user-confirmed retest issue action. A read-only Rovo action uses the same evaluator. Confluence extraction and arbitrary load generation remain out of scope.

## Data and access

- The Forge Key-Value Store keeps one record per Jira issue key, scoped to the app installation.
- Each resolver and Rovo read first requests the Jira issue as the current user. The app never uses `asApp` to bypass issue permissions.
- Requirement and evidence edits require the current user to be able to edit the source issue. Creating a retest issue requires Jira's create issue permission.
- Imported JSON is parsed, size-limited, reduced to the fields used by the evaluator, and hashed on the Forge function. Raw JSON is not stored.
- Evidence condition metadata is labelled user-declared. The hash detects edits to the uploaded JSON but does not establish test provenance.

## Evaluation

The pure evaluator compares the metric, endpoint, environment, build, load mode, configured VUs, declared steady duration, and sample count before it compares p95 with the threshold. It returns `UNVERIFIED`, `INSUFFICIENT`, `FAIL`, or `PASS`. `PASS` is always described as passing within the selected test scope.

## Local preview

The Vite preview is for interface review and uses sample data in memory. It does not emulate Forge permissions, storage, Rovo, or Jira issue creation. These boundaries are shown in the UI and README.

## Deployment boundary

The workspace has no Forge CLI or registered app ID. Registration, deployment, installation, and a live Jira/Rovo check remain pending; the source does not claim those steps succeeded.
