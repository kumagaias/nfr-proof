import { createHash, randomUUID } from "node:crypto";
import { asUser, route } from "@forge/api";
import { kvs } from "@forge/kvs";
import ResolverImport from "@forge/resolver";
import { exampleRecord } from "./core/examples.js";
import { evaluate, normalizeRequirement, statusLabel, STATUS } from "./core/evaluate.js";
import { parseEvidenceJson } from "./core/evidence.js";
import { readRepositoryFile } from "./core/repoFile.js";

// Forge bundles this ESM package with CJS interop; unwrap a namespace-shaped default import.
const Resolver = ResolverImport.default ?? ResolverImport;
const resolver = new Resolver();
const issueKeyPattern = /^[A-Z][A-Z0-9_]*-\d+$/;
const MAX_ASSESSMENT_SNAPSHOTS = 250;
const recordKey = (issueKey) => `nfr-proof:issue:${issueKey}`;

function assertIssueKey(value) {
  if (typeof value !== "string" || !issueKeyPattern.test(value)) {
    throw new Error("Enter a valid Jira issue key.");
  }
  return value;
}

function logOutcome(stage, outcome, error) {
  const item = {
    timestamp: new Date().toISOString(),
    correlationId: randomUUID(),
    stage,
    outcome,
  };
  if (error) item.errorName = error.name || "Error";
  const line = JSON.stringify(item);
  if (outcome === "failure") console.error(line);
  else console.info(line);
}

async function traced(stage, operation) {
  try {
    const result = await operation();
    logOutcome(stage, "success");
    return result;
  } catch (error) {
    logOutcome(stage, "failure", error);
    throw error;
  }
}

async function getIssueForCurrentUser(issueKey) {
  const response = await asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=key,project,summary`,
  );
  if (!response.ok) throw new Error("This Jira issue is unavailable to your account.");
  return response.json();
}

async function requirePermission(issueKey, permission) {
  const response = await asUser().requestJira(
    route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=${permission}`,
  );
  if (!response.ok) throw new Error("Jira could not confirm the permission for this action.");
  const body = await response.json();
  if (body?.permissions?.[permission]?.havePermission !== true) {
    throw new Error(permission === "CREATE_ISSUES"
      ? "You need Create issues permission in this Jira project."
      : "You need Edit issues permission to change NFR evidence for this issue.");
  }
}

async function loadAuthorized(issueKey) {
  assertIssueKey(issueKey);
  const issue = await getIssueForCurrentUser(issueKey);
  return { issue, record: normalizeRecord(issueKey, await kvs.get(recordKey(issueKey))) };
}

function emptyRecord(issueKey) {
  return {
    issueKey,
    requirement: null,
    requirementHistory: [],
    runs: [],
    activeRunId: null,
    assessmentHistory: [],
    updatedAt: null,
  };
}

function normalizeRecord(issueKey, stored) {
  if (!stored) return emptyRecord(issueKey);
  return {
    ...emptyRecord(issueKey),
    ...stored,
    runs: Array.isArray(stored.runs) ? stored.runs : [],
    requirementHistory: Array.isArray(stored.requirementHistory) ? stored.requirementHistory : [],
    assessmentHistory: Array.isArray(stored.assessmentHistory) ? stored.assessmentHistory : [],
  };
}

function currentState(record) {
  const run = record.runs.find((item) => item.runId === record.activeRunId) ?? null;
  return {
    record,
    selectedRun: run,
    assessment: evaluate(record.requirement, run),
  };
}

async function saveRecord(issueKey, record) {
  if (record.assessmentHistory.length >= MAX_ASSESSMENT_SNAPSHOTS) {
    throw new Error("Assessment history is full. Remove this issue's stored NFR data before making more changes.");
  }
  const result = currentState(record);
  record.assessmentHistory.push({
    assessmentId: randomUUID(),
    requirementRevision: record.requirement?.revision ?? null,
    runId: result.selectedRun?.runId ?? null,
    evidenceSha256: result.selectedRun?.sha256 ?? null,
    status: result.assessment.status,
    reason: result.assessment.reason,
    checks: result.assessment.checks,
    evaluatedAt: new Date().toISOString(),
  });
  record.updatedAt = new Date().toISOString();
  await kvs.set(recordKey(issueKey), record);
  return currentState(record);
}

resolver.define("loadIssue", ({ payload }) => traced("load-issue", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  const { record } = await loadAuthorized(issueKey);
  return currentState(record);
}));

resolver.define("saveRequirement", ({ payload }) => traced("save-requirement", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  await getIssueForCurrentUser(issueKey);
  await requirePermission(issueKey, "EDIT_ISSUES");
  const saved = normalizeRecord(issueKey, await kvs.get(recordKey(issueKey)));
  const revision = (saved.requirement?.revision ?? 0) + 1;
  if (saved.requirement) saved.requirementHistory.push(saved.requirement);
  saved.requirement = normalizeRequirement(payload?.requirement, issueKey, revision);
  saved.example = false;
  return saveRecord(issueKey, saved);
}));

resolver.define("importEvidence", ({ payload }) => traced("import-evidence", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  await getIssueForCurrentUser(issueKey);
  await requirePermission(issueKey, "EDIT_ISSUES");
  const evidence = parseEvidenceJson(payload?.rawText, issueKey);
  const saved = normalizeRecord(issueKey, await kvs.get(recordKey(issueKey)));
  const digest = createHash("sha256").update(payload.rawText, "utf8").digest("hex");
  const previous = saved.runs.find((run) => run.runId === evidence.runId);
  if (previous && previous.sha256 !== digest) {
    throw new Error("A different file already uses this run ID. Use a unique run ID or remove the old run.");
  }
  if (!previous && saved.runs.length >= 10) {
    throw new Error("This issue already has 10 runs. Remove stored data before importing another run.");
  }
  if (!previous) {
    saved.runs.push({ ...evidence, sha256: digest, importedAt: new Date().toISOString() });
  }
  saved.activeRunId = evidence.runId;
  saved.example = false;
  return saveRecord(issueKey, saved);
}));

resolver.define("selectRun", ({ payload }) => traced("select-run", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  await requirePermission(issueKey, "EDIT_ISSUES");
  const { record } = await loadAuthorized(issueKey);
  const runId = payload?.runId;
  if (!record.runs.some((run) => run.runId === runId)) throw new Error("That run is no longer available.");
  record.activeRunId = runId;
  record.updatedAt = new Date().toISOString();
  await kvs.set(recordKey(issueKey), record);
  return currentState(record);
}));

resolver.define("loadExample", ({ payload }) => traced("load-example", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  await getIssueForCurrentUser(issueKey);
  await requirePermission(issueKey, "EDIT_ISSUES");
  const existing = await kvs.get(recordKey(issueKey));
  if (existing?.requirement || existing?.runs?.length) {
    throw new Error("This issue already has NFR data. Remove it before loading the sample.");
  }
  const record = exampleRecord(issueKey);
  return saveRecord(issueKey, record);
}));

resolver.define("deleteData", ({ payload }) => traced("delete-data", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  await getIssueForCurrentUser(issueKey);
  await requirePermission(issueKey, "EDIT_ISSUES");
  await kvs.delete(recordKey(issueKey));
  return currentState(emptyRecord(issueKey));
}));

function toAdf(plainText) {
  const paragraphs = plainText.split(/\n{2,}/).map((block) => ({
    type: "paragraph",
    content: block.split("\n").flatMap((line, index) => [
      ...(index ? [{ type: "hardBreak" }] : []),
      ...(line ? [{ type: "text", text: line }] : []),
    ]),
  }));
  return { type: "doc", version: 1, content: paragraphs };
}

resolver.define("createRetestIssue", ({ payload }) => traced("create-retest-issue", async () => {
  const issueKey = assertIssueKey(payload?.issueKey);
  const { issue } = await loadAuthorized(issueKey);
  await requirePermission(issueKey, "CREATE_ISSUES");
  const summary = typeof payload?.summary === "string" ? payload.summary.trim() : "";
  const description = typeof payload?.description === "string" ? payload.description.trim() : "";
  if (!summary || summary.length > 255) throw new Error("Enter a task summary in 1–255 characters.");
  if (!description || description.length > 10000) throw new Error("Enter a task description in 1–10,000 characters.");

  // Duplicate guard (spec 8): one task per requirement revision + selected evidence digest.
  const stored = normalizeRecord(issueKey, await kvs.get(recordKey(issueKey)));
  const run = stored.runs.find((item) => item.runId === stored.activeRunId);
  const dedupeKey = `${stored.requirement?.revision ?? 0}:${run?.sha256 ?? "none"}`;
  const prior = stored.retestTasks?.[dedupeKey];
  if (prior?.key) return { key: prior.key, issueId: prior.issueId, existing: true };
  if (prior?.pending) {
    throw new Error("An earlier create attempt for this evidence did not finish. Check the Jira project for an existing retest task before creating another.");
  }
  stored.retestTasks = { ...stored.retestTasks, [dedupeKey]: { pending: true } };
  await kvs.set(recordKey(issueKey), stored);

  const response = await asUser().requestJira(route`/rest/api/3/issue`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        project: { key: issue.fields.project.key },
        summary,
        description: toAdf(description),
        issuetype: { name: "Task" },
      },
    }),
  });
  if (!response.ok) {
    delete stored.retestTasks[dedupeKey];
    await kvs.set(recordKey(issueKey), stored);
    throw new Error("Jira could not create the task. Check Create issues permission and whether Task is available in this project.");
  }
  const created = await response.json();
  stored.retestTasks[dedupeKey] = { key: created.key, issueId: created.id };
  await kvs.set(recordKey(issueKey), stored);
  return { key: created.key, issueId: created.id };
}));

export async function getNfrAssessmentForRovo(payload) {
  return traced("rovo-read-assessment", async () => {
    const issueKey = assertIssueKey(payload?.issueKey ?? payload?.context?.jira?.issueKey);
    const { issue, record } = await loadAuthorized(issueKey);
    const result = currentState(record);
    let issueUrl = null;
    try {
      const serverResponse = await asUser().requestJira(route`/rest/api/3/serverInfo`);
      if (serverResponse.ok) {
        const serverInfo = await serverResponse.json();
        if (typeof serverInfo.baseUrl === "string" && serverInfo.baseUrl.startsWith("https://")) {
          issueUrl = `${serverInfo.baseUrl.replace(/\/$/, "")}/browse/${issueKey}`;
        }
      }
    } catch (error) {
      logOutcome("rovo-build-issue-link", "failure", error);
    }

    return {
      issueKey,
      issueSummary: issue.fields.summary ?? null,
      issueUrl,
      status: result.assessment.status ?? STATUS.UNVERIFIED,
      statusLabel: statusLabel(result.assessment.status),
      requirementRevision: record.requirement?.revision ?? null,
      selectedRunId: result.selectedRun?.runId ?? null,
      observedP95Ms: result.selectedRun?.metricMs ?? null,
      latestAssessmentAt: record.assessmentHistory.at(-1)?.evaluatedAt ?? null,
      reason: result.assessment.reason,
      checks: result.assessment.checks,
      note: "The result applies only to the selected run and is not release approval.",
    };
  });
}

export async function readRepositoryFileForRovo(payload) {
  return traced("rovo-read-repository-file", () => readRepositoryFile(payload));
}

export const handler = resolver.getDefinitions();
