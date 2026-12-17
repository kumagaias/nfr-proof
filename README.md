# NFR Proof

NFR Proof is a Forge Jira issue panel for checking whether a performance run covers the conditions in a non-functional requirement. It compares a selected k6 run with the requirement and explains missing or mismatched conditions before it evaluates p95 latency.

## Local preview

The local preview uses clearly labeled sample data. Jira storage, permissions, Rovo, and Jira issue creation are available only inside an installed Forge app.

```sh
mise install
npm install
npm run dev
```

Open the local URL printed by Vite. Select an example run to see insufficient conditions, a threshold failure, or a pass within the selected test scope.

## Build the Custom UI

```sh
npm run build
```

The build output goes to `static/issue-panel/build`, which the Forge manifest serves as the Jira issue panel resource.

## Forge development

The Forge CLI is not bundled with this repository. After installing an approved CLI version and signing in to the intended Atlassian developer account, register the app, set the generated app ID in `manifest.yml`, then run `forge lint`, `forge deploy`, and `forge install` against a Jira development site. The app needs Jira read/write access and Forge app storage. Every server-side operation checks the current user's access to the issue before it reads or changes stored evidence.

Do not deploy to a production site for the demo. The Codegeist entry needs a working installation link, the registered Forge app ID, and testing instructions for the judge environment.

## Evidence format

See [docs/k6-format.md](docs/k6-format.md) for the JSON envelope accepted by the importer. Imported conditions are marked as user-declared. The SHA-256 digest detects later changes to the uploaded JSON; it does not prove who ran the test or where it ran.

## Product limits

The evaluator supports one selected constant-VU run and `http_req_duration` p95 in milliseconds. PASS means the selected evidence matches the saved conditions and its p95 is within the threshold. It is not release approval, proof of load achieved, or evidence that user-declared metadata is authentic.
