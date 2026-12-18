import { statusLabel, STATUS } from "../../../src/core/evaluate.js";

const byId = (id) => document.getElementById(id);

function safeValue(value, fallback = "Not provided") {
  return value === null || value === undefined || value === "" ? fallback : String(value);
}

function formatField(field) {
  return {
    metric: "Metric",
    endpoint: "Endpoint",
    environment: "Environment",
    build: "Build",
    loadMode: "Load mode",
    configuredVUs: "Configured VUs",
    steadyStateDurationSeconds: "Steady duration",
    samples: "Request samples",
    p95Ms: "p95 latency",
  }[field] ?? field;
}

function formatCheckValue(field, value) {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (field === "steadyStateDurationSeconds") return `${value} s`;
  if (field === "samples") return Number(value).toLocaleString("en-US");
  if (field === "configuredVUs") return `${value} VUs`;
  if (field === "p95Ms") return typeof value === "string" ? value : `${value} ms`;
  return String(value);
}

function checkStatus(result) {
  return {
    MATCH: ["✓", "Match"],
    MISMATCH: ["×", "Mismatch"],
    SHORT: ["!", "Below requirement"],
    OVER_LIMIT: ["×", "Over threshold"],
    UNKNOWN: ["?", "Unknown"],
  }[result] ?? ["?", "Unknown"];
}

function addTableCell(row, value, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = value;
  row.append(cell);
  return cell;
}

function renderChecks(result) {
  const body = byId("comparison-body");
  body.replaceChildren();
  const checks = result.assessment.checks;
  if (!checks.length) {
    const row = document.createElement("tr");
    addTableCell(row, "Evidence", "");
    addTableCell(row, result.record.requirement ? "One selected run with p95 and sample count" : "A reviewed requirement and one run", "");
    addTableCell(row, "Not available", "");
    const status = addTableCell(row, "Unknown", "");
    status.insertBefore(statusIcon("UNKNOWN"), status.firstChild);
    body.append(row);
    return;
  }

  checks.forEach((check) => {
    const row = document.createElement("tr");
    addTableCell(row, formatField(check.field));
    addTableCell(row, formatCheckValue(check.field, check.expected));
    addTableCell(row, formatCheckValue(check.field, check.actual));
    const [, label] = checkStatus(check.result);
    const cell = addTableCell(row, label);
    cell.insertBefore(statusIcon(check.result), cell.firstChild);
  });
}

function statusIcon(result) {
  const icon = document.createElement("span");
  icon.className = "check-icon";
  icon.dataset.result = result;
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = checkStatus(result)[0];
  return icon;
}

function renderSource(run) {
  const details = byId("source-details");
  details.replaceChildren();
  const rows = [
    ["Run ID", run?.runId],
    ["Imported from", run?.source],
    ["Condition source", run?.provenance === "sample" ? "Illustrative sample" : "User-declared"],
    ["Imported at", run?.importedAt ? new Date(run.importedAt).toLocaleString("en-US") : null],
    ["SHA-256", run?.sha256 ?? (run?.provenance === "sample" ? "No uploaded source file" : null)],
  ];
  rows.forEach(([label, value]) => {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = safeValue(value);
    if (label === "SHA-256" && run?.sha256) {
      const code = document.createElement("code");
      code.textContent = run.sha256;
      description.replaceChildren(code);
    }
    details.append(term, description);
  });
}

function renderHistory(history = []) {
  const body = byId("assessment-history-body");
  const rows = history.slice(-10).reverse();
  body.replaceChildren();
  byId("history-empty").hidden = rows.length > 0;
  byId("history-table-scroll").hidden = rows.length === 0;
  rows.forEach((snapshot) => {
    const row = document.createElement("tr");
    addTableCell(row, snapshot.evaluatedAt ? new Date(snapshot.evaluatedAt).toLocaleString("en-US") : "Unknown");
    addTableCell(row, snapshot.requirementRevision ? `Revision ${snapshot.requirementRevision}` : "No reviewed requirement");
    addTableCell(row, snapshot.runId ?? "No run selected");
    addTableCell(row, statusLabel(snapshot.status));
    addTableCell(row, snapshot.evidenceSha256 ?? "Sample data or no source hash");
    body.append(row);
  });
}

function assessmentRunLabel(run) {
  return `${run.runId} · ${run.configuredVUs} VUs · ${run.steadyStateDurationSeconds} s · ${safeValue(run.metricMs, "p95 missing")} ms`;
}

function retestDescription(requirement, run, assessment) {
  const incomplete = assessment.checks
    .filter((item) => ["MISMATCH", "SHORT", "UNKNOWN", "OVER_LIMIT"].includes(item.result))
    .map((item) => `- ${formatField(item.field)}: expected ${formatCheckValue(item.field, item.expected)}; observed ${formatCheckValue(item.field, item.actual)}`);
  return [
    `Repeat the performance test for ${requirement.issueKey} using the reviewed NFR requirement.`,
    "",
    `Requirement: ${requirement.requirementId}, revision ${requirement.revision}`,
    `Endpoint: ${requirement.endpoint}`,
    `Environment: ${requirement.environment}`,
    `Build: ${requirement.build}`,
    `Load: ${requirement.configuredVUs} configured VUs for at least ${requirement.durationSeconds} steady seconds`,
    `Threshold: p95 <= ${requirement.thresholdMs} ms`,
    `Selected evidence: ${run?.runId ?? "none"}`,
    "",
    "Conditions to review:",
    ...(incomplete.length ? incomplete : ["- Confirm the selected test conditions and sample count before rerunning."]),
    "",
    `Source Jira issue: ${requirement.issueKey}`,
    "Review the test plan and evidence before making a release decision.",
  ].join("\n");
}

function renderRequirement(requirement) {
  const value = requirement ?? {};
  byId("endpoint").value = value.endpoint ?? "";
  byId("threshold").value = value.thresholdMs ?? "";
  byId("environment").value = value.environment ?? "";
  byId("build").value = value.build ?? "";
  byId("configured-vus").value = value.configuredVUs ?? "";
  byId("duration").value = value.durationSeconds ?? "";
  byId("min-samples").value = value.minSamples ?? "";
  byId("load-mode").value = value.loadMode ?? "constant-vus";
  byId("approved").checked = value.approved === true;
  byId("revision-label").textContent = value.revision ? `Revision ${value.revision}` : "Not saved";
  byId("requirement-hint").textContent = value.example ? "Sample requirement. Review before using it." : "";
}

function renderRuns(runs, selectedRun, onSelectRun) {
  const list = byId("run-list");
  list.replaceChildren();
  if (!runs.length) {
    const empty = document.createElement("p");
    empty.className = "helper";
    empty.textContent = "No test runs are saved. Import one JSON file below.";
    list.append(empty);
    return;
  }
  const label = document.createElement("label");
  label.htmlFor = "run-select";
  label.textContent = "Run selected for this assessment";
  const select = document.createElement("select");
  select.className = "field";
  select.id = "run-select";
  select.name = "selectedRun";
  runs.forEach((run) => {
    const option = document.createElement("option");
    option.value = run.runId;
    option.textContent = assessmentRunLabel(run);
    option.selected = run.runId === selectedRun?.runId;
    select.append(option);
  });
  select.addEventListener("change", () => onSelectRun(select.value));
  const row = document.createElement("div");
  row.className = "run-option";
  const copy = document.createElement("div");
  const selected = runs.find((run) => run.runId === selectedRun?.runId) ?? runs[0];
  const title = document.createElement("strong");
  title.textContent = selected.runId;
  const summary = document.createElement("p");
  summary.textContent = `${selected.endpoint} · ${selected.environment} · ${selected.build}`;
  copy.append(title, summary);
  row.append(copy, select);
  list.append(label, row);
}

export function render(next, { localPreview, requirementDirty, onSelectRun }) {
  const requirement = next.record.requirement;
  const run = next.selectedRun;
  const assessment = next.assessment;
  if (!requirementDirty) renderRequirement(requirement);
  renderRuns(next.record.runs, run, onSelectRun);
  renderHistory(next.record.assessmentHistory ?? []);
  byId("empty-state").hidden = Boolean(requirement);
  byId("assessment-content").hidden = !requirement;
  byId("status-heading").textContent = statusLabel(assessment.status);
  byId("status-heading").dataset.status = assessment.status.toLowerCase();
  byId("status-reason").textContent = assessment.reason;
  byId("run-id-heading").textContent = run ? `Selected run: ${run.runId}` : "No run selected";
  byId("metric-reading").textContent = run?.metricMs !== null && run?.metricMs !== undefined ? `${run.metricMs} ms p95` : "p95 not available";
  byId("sample-note").hidden = !(next.record.example || run?.provenance === "sample");
  renderChecks(next);
  renderSource(run);
  byId("task-summary").value = requirement ? `Performance retest for ${requirement.issueKey}` : "";
  byId("task-description").value = requirement ? retestDescription(requirement, run, assessment) : "";
  const canPropose = [STATUS.INSUFFICIENT, STATUS.FAIL].includes(assessment.status);
  byId("create-task").disabled = localPreview || !canPropose;
  byId("task-hint").textContent = localPreview
    ? "Local preview does not create Jira issues."
    : canPropose ? "Review and edit both fields before creating the task." : "A retest task is available when a run has insufficient conditions or misses the threshold.";
  byId("open-delete").hidden = !requirement && !next.record.runs.length;
}
