export const MAX_EVIDENCE_BYTES = 100 * 1024;

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const TARGET_METRIC_KEY = /^http_req_duration\{target:([A-Za-z0-9_-]+)\}$/;

function requireText(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${label} is missing or too long.`);
  }
  return value.trim();
}

export function parseEvidenceJson(rawText, expectedIssueKey) {
  if (typeof rawText !== "string" || new TextEncoder().encode(rawText).length > MAX_EVIDENCE_BYTES) {
    throw new Error("Choose a JSON file no larger than 100 KB.");
  }

  let document;
  try {
    document = JSON.parse(rawText);
  } catch {
    throw new Error("This file is not valid JSON. Review it and try again.");
  }

  if (document?.schemaVersion !== 1 || !document.metadata || !document.summary?.metrics) {
    throw new Error("Use the NFR Proof v1 envelope with metadata and a k6 summary.");
  }

  const metadata = document.metadata;
  const issueKey = requireText(metadata.issueKey, "Jira issue key", 32);
  if (!ISSUE_KEY.test(issueKey) || issueKey !== expectedIssueKey) {
    throw new Error("The evidence issue key must match the Jira issue currently open.");
  }
  const metricKey = requireText(metadata.metricKey, "Endpoint-tagged k6 metric", 120);
  const match = metricKey.match(TARGET_METRIC_KEY);
  if (!match) throw new Error("The metric key must be http_req_duration tagged with one target value.");

  const durationMetric = document.summary.metrics[metricKey];
  const requestMetric = document.summary.metrics[`http_reqs{target:${match[1]}}`];
  const rawP95 = durationMetric?.values?.["p(95)"];
  const rawSamples = requestMetric?.values?.count;
  const metricMs = typeof rawP95 === "number" && Number.isFinite(rawP95) && rawP95 >= 0 ? rawP95 : null;
  const samples = typeof rawSamples === "number" && Number.isFinite(rawSamples) && Number.isInteger(rawSamples) && rawSamples > 0 ? rawSamples : null;

  if (durationMetric && durationMetric.type !== "trend") throw new Error("The selected k6 metric is not a trend metric.");
  if (durationMetric && durationMetric.contains && durationMetric.contains !== "time") throw new Error("The selected k6 trend is not a time metric.");

  const configuredVUs = metadata.configuredVUs;
  const steadyStateDurationSeconds = metadata.steadyStateDurationSeconds;
  if (!Number.isInteger(configuredVUs) || configuredVUs < 1 || configuredVUs > 100000) {
    throw new Error("Configured VUs must be an integer from 1 to 100,000.");
  }
  if (!Number.isInteger(steadyStateDurationSeconds) || steadyStateDurationSeconds < 1 || steadyStateDurationSeconds > 86400) {
    throw new Error("Declared steady duration must be an integer from 1 to 86,400 seconds.");
  }
  if (metadata.loadMode !== "constant-vus") throw new Error("Only constant-vus evidence is supported in this version.");

  return {
    runId: requireText(metadata.runId, "Run ID", 100),
    issueKey,
    metric: "http_req_duration.p95",
    metricMs,
    samples,
    endpoint: requireText(metadata.endpoint, "Endpoint", 120),
    environment: requireText(metadata.environment, "Environment", 80),
    build: requireText(metadata.build, "Build identifier", 100),
    loadMode: metadata.loadMode,
    configuredVUs,
    steadyStateDurationSeconds,
    source: "k6-handleSummary",
    provenance: "user-declared",
  };
}
