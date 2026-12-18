import { invoke, view } from "@forge/bridge";
import { exampleRecord } from "../../../src/core/examples.js";
import { evaluate, normalizeRequirement, validateRequirement } from "../../../src/core/evaluate.js";
import { render } from "./render.js";
import { MAX_EVIDENCE_BYTES, parseEvidenceJson } from "../../../src/core/evidence.js";

const localPreview = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const byId = (id) => document.getElementById(id);
const loading = byId("loading");
const appContent = byId("app-content");
const alertArea = byId("alert-area");
const requirementForm = byId("requirement-form");
const importForm = byId("import-form");
const taskForm = byId("task-form");
const deleteDialog = byId("delete-dialog");
let issueKey = localPreview ? "APP-123" : null;
let record = emptyRecord("APP-123");
let activeTab = "assessment";
let requirementDirty = false;

function emptyRecord(key) {
  return { issueKey: key, requirement: null, requirementHistory: [], runs: [], activeRunId: null, assessmentHistory: [], updatedAt: null };
}

function snapshot() {
  const selectedRun = record.runs.find((run) => run.runId === record.activeRunId) ?? null;
  return { record, selectedRun, assessment: evaluate(record.requirement, selectedRun) };
}

function showAlert(message, kind = "info") {
  alertArea.textContent = message;
  alertArea.dataset.kind = kind;
}

function clearAlert() {
  alertArea.textContent = "";
  delete alertArea.dataset.kind;
}

function setBusy(button, busy) {
  button.setAttribute("aria-busy", String(busy));
  button.disabled = busy;
}

function setState(next) {
  record = next.record;
  render(next, { localPreview, requirementDirty, onSelectRun: selectRun });
}

function appendLocalAssessment() {
  record.assessmentHistory ??= [];
  const result = snapshot();
  record.assessmentHistory.push({
    assessmentId: window.crypto.randomUUID(),
    requirementRevision: record.requirement?.revision ?? null,
    runId: result.selectedRun?.runId ?? null,
    evidenceSha256: result.selectedRun?.sha256 ?? null,
    status: result.assessment.status,
    reason: result.assessment.reason,
    checks: result.assessment.checks,
    evaluatedAt: new Date().toISOString(),
  });
}

function selectTab(tabName, focus = false) {
  activeTab = tabName;
  document.querySelectorAll('[role="tab"]').forEach((tab) => {
    const selected = tab.id === `tab-${tabName}`;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.hidden = panel.id !== `panel-${tabName}`;
  });
}

function localState() {
  const selectedRun = record.runs.find((run) => run.runId === record.activeRunId) ?? null;
  return { record, selectedRun, assessment: evaluate(record.requirement, selectedRun) };
}

async function hashText(value) {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function load() {
  clearAlert();
  byId("fatal-state").hidden = true;
  loading.hidden = false;
  appContent.hidden = true;
  try {
    if (!localPreview) {
      const context = await view.getContext();
      issueKey = context?.extension?.issue?.key ?? context?.platformContext?.issueKey ?? null;
      if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey ?? "")) throw new Error("Open NFR Proof from a Jira issue.");
    }
    byId("issue-key").textContent = issueKey;
    byId("preview-note").hidden = !localPreview;
    const next = localPreview ? localState() : await invoke("loadIssue", { issueKey });
    setState(next);
    selectTab(activeTab);
    loading.hidden = true;
    appContent.hidden = false;
  } catch (error) {
    loading.hidden = true;
    byId("fatal-message").textContent = error?.message || "The app could not load this issue. Retry or check your Jira access.";
    byId("fatal-state").hidden = false;
  }
}

async function loadExample(button) {
  setBusy(button, true);
  clearAlert();
  try {
    if (requirementDirty) throw new Error("Save or clear the unsaved requirement before loading sample data.");
    if (localPreview) {
      if (record.requirement || record.runs.length) throw new Error("Remove existing sample data before loading it again.");
      record = exampleRecord(issueKey);
      appendLocalAssessment();
      setState(localState());
    } else {
      setState(await invoke("loadExample", { issueKey }));
    }
    selectTab("assessment");
    showAlert("Sample requirement and three sample runs loaded. Values are illustrative.");
  } catch (error) {
    showAlert(error?.message || "The sample data could not be loaded.", "error");
  } finally {
    setBusy(button, false);
  }
}

function requirementInput() {
  return {
    metric: "http_req_duration.p95",
    operator: "<=",
    thresholdMs: Number(byId("threshold").value),
    endpoint: byId("endpoint").value,
    environment: byId("environment").value,
    build: byId("build").value,
    loadMode: byId("load-mode").value,
    configuredVUs: Number(byId("configured-vus").value),
    durationSeconds: Number(byId("duration").value),
    minSamples: Number(byId("min-samples").value),
    approved: byId("approved").checked,
  };
}

async function saveRequirement(event) {
  event.preventDefault();
  const button = byId("save-requirement");
  clearAlert();
  if (!requirementForm.reportValidity()) return;
  const input = requirementInput();
  const errors = validateRequirement(input);
  if (errors.length) return showAlert(errors[0], "error");
  setBusy(button, true);
  try {
    if (localPreview) {
      if (record.requirement) record.requirementHistory.push(record.requirement);
      const revision = (record.requirement?.revision ?? 0) + 1;
      record.requirement = normalizeRequirement(input, issueKey, revision);
      record.example = false;
      record.updatedAt = new Date().toISOString();
      requirementDirty = false;
      appendLocalAssessment();
      setState(localState());
    } else {
      const next = await invoke("saveRequirement", { issueKey, requirement: input });
      requirementDirty = false;
      setState(next);
    }
    showAlert("Requirement saved. Assessment uses the selected run only.");
  } catch (error) {
    showAlert(error?.message || "The requirement could not be saved.", "error");
  } finally {
    setBusy(button, false);
  }
}

async function importEvidence(event) {
  event.preventDefault();
  const button = byId("import-evidence");
  const rawText = byId("evidence-json").value;
  clearAlert();
  if (!rawText.trim()) return showAlert("Choose a JSON file or paste its contents.", "error");
  if (new TextEncoder().encode(rawText).length > MAX_EVIDENCE_BYTES) return showAlert("Choose a JSON file no larger than 100 KB.", "error");
  setBusy(button, true);
  try {
    if (localPreview) {
      const evidence = parseEvidenceJson(rawText, issueKey);
      const digest = await hashText(rawText);
      const previous = record.runs.find((run) => run.runId === evidence.runId);
      if (previous && previous.sha256 !== digest) throw new Error("A different file already uses this run ID.");
      if (!previous) record.runs.push({ ...evidence, sha256: digest, importedAt: new Date().toISOString() });
      record.activeRunId = evidence.runId;
      record.example = false;
      appendLocalAssessment();
      setState(localState());
    } else {
      setState(await invoke("importEvidence", { issueKey, rawText }));
    }
    byId("import-hint").textContent = "Run imported. Declared conditions are not independently verified.";
    showAlert("Run imported. Review its endpoint, environment, build, and load settings.");
  } catch (error) {
    showAlert(error?.message || "The evidence file could not be imported.", "error");
  } finally {
    setBusy(button, false);
  }
}

async function selectRun(runId) {
  clearAlert();
  try {
    if (localPreview) {
      record.activeRunId = runId;
      appendLocalAssessment();
      setState(localState());
    } else {
      setState(await invoke("selectRun", { issueKey, runId }));
    }
  } catch (error) {
    showAlert(error?.message || "The selected run could not be loaded.", "error");
  }
}

async function createTask(event) {
  event.preventDefault();
  if (localPreview) return showAlert("Local preview does not create Jira issues. No task was created.", "error");
  if (!taskForm.reportValidity()) return;
  const button = byId("create-task");
  setBusy(button, true);
  clearAlert();
  try {
    const created = await invoke("createRetestIssue", {
      issueKey,
      summary: byId("task-summary").value,
      description: byId("task-description").value,
    });
    showAlert(created.existing ? `Jira task ${created.key} already exists for this evidence; no duplicate was created.` : `Jira task ${created.key} created.`);
  } catch (error) {
    showAlert(error?.message || "Jira could not create the retest task.", "error");
  } finally {
    setBusy(button, false);
  }
}

async function deleteData() {
  const button = byId("confirm-delete");
  setBusy(button, true);
  clearAlert();
  try {
    if (localPreview) {
      record = emptyRecord(issueKey);
      requirementDirty = false;
      setState(localState());
    } else {
      setState(await invoke("deleteData", { issueKey }));
    }
    deleteDialog.close();
    selectTab("assessment");
    showAlert("Stored NFR data removed.");
  } catch (error) {
    showAlert(error?.message || "Stored NFR data could not be removed.", "error");
  } finally {
    setBusy(button, false);
  }
}

document.querySelectorAll('[role="tab"]').forEach((tab) => {
  tab.addEventListener("click", () => selectTab(tab.id.replace("tab-", "")));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    const current = tabs.indexOf(tab);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[next].id.replace("tab-", ""), true);
  });
});

byId("load-example").addEventListener("click", (event) => loadExample(event.currentTarget));
byId("retry-load").addEventListener("click", load);
byId("open-delete").addEventListener("click", () => deleteDialog.showModal());
byId("confirm-delete").addEventListener("click", deleteData);
requirementForm.addEventListener("submit", saveRequirement);
requirementForm.addEventListener("input", () => { requirementDirty = true; });
importForm.addEventListener("submit", importEvidence);
taskForm.addEventListener("submit", createTask);
byId("evidence-file").addEventListener("change", async (event) => {
  const file = event.currentTarget.files?.[0];
  if (!file) return;
  if (file.size > MAX_EVIDENCE_BYTES) return showAlert("Choose a JSON file no larger than 100 KB.", "error");
  try {
    byId("evidence-json").value = await file.text();
    byId("import-hint").textContent = `${file.name} ready to import.`;
    clearAlert();
  } catch {
    showAlert("The selected file could not be read. Choose it again or paste the JSON.", "error");
  }
});

load();
