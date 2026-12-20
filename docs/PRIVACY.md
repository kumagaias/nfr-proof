# NFR Proof privacy policy

NFR Proof is a Forge app that runs inside your Atlassian site.

**What it stores.** For each Jira issue where you use it, the app stores in Forge key-value storage (inside Atlassian's Forge platform): the performance requirement you save, the k6 run values you import (endpoint, environment, build, load settings, p95, sample count, a SHA-256 digest of the file), assessment history, and the key of any retest task it created. It does not store the uploaded file itself, Atlassian account IDs, names or email addresses.

**What it reads.** It reads the Jira issue you open and your Jira permissions for that issue, using your own access.

**What leaves Atlassian.** Only the optional "Read repository file" Rovo action contacts an external service: it requests one public file from raw.githubusercontent.com (GitHub) using the repository, path and branch you ask for. No Jira data is sent.

**Logs.** Forge logs contain a timestamp, an operation name and a success/failure flag, without issue content or personal data.

**Deletion.** "Delete NFR data" in the panel removes the stored record for an issue. Uninstalling the app removes its storage.

**Contact.** Open an issue at https://github.com/kumagaias/nfr-proof/issues.
