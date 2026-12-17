export const STATUS = Object.freeze({
  UNVERIFIED: "UNVERIFIED",
  INSUFFICIENT: "INSUFFICIENT",
  FAIL: "FAIL",
  PASS: "PASS",
});

export const PERFORMANCE_METRIC = "http_req_duration.p95";

const text = (value) => typeof value === "string" && value.trim().length > 0;
const finite = (value) => typeof value === "number" && Number.isFinite(value);

export function validateRequirement(input) {
  const errors = [];
  if (input?.metric !== PERFORMANCE_METRIC) errors.push("Choose the supported p95 response-time metric.");
  if (input?.operator !== "<=") errors.push("The response-time comparison must use <=.");
  if (!finite(input?.thresholdMs) || input.thresholdMs < 0) errors.push("Enter a non-negative p95 threshold in milliseconds.");
  if (!text(input?.endpoint) || input.endpoint.trim().length > 120) errors.push("Enter an endpoint in 1–120 characters.");
  if (!text(input?.environment) || input.environment.trim().length > 80) errors.push("Enter an environment in 1–80 characters.");
  if (!text(input?.build) || input.build.trim().length > 100) errors.push("Enter a build identifier in 1–100 characters.");
  if (input?.loadMode !== "constant-vus") errors.push("The MVP supports constant VUs only.");
  if (!Number.isInteger(input?.configuredVUs) || input.configuredVUs < 1 || input.configuredVUs > 100000) errors.push("Configured VUs must be an integer from 1 to 100,000.");
  if (!Number.isInteger(input?.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 86400) errors.push("Steady duration must be an integer from 1 to 86,400 seconds.");
  if (!Number.isInteger(input?.minSamples) || input.minSamples < 1 || input.minSamples > 100000000) errors.push("Minimum samples must be a positive integer.");
  if (typeof input?.approved !== "boolean") errors.push("Confirm that this requirement has been reviewed.");
  return errors;
}

export function normalizeRequirement(input, issueKey, revision = 1) {
  const errors = validateRequirement(input);
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey ?? "")) throw new Error("The Jira issue key is invalid.");
  if (errors.length) throw new Error(errors[0]);

  return {
    requirementId: `NFR-${issueKey}`,
    revision,
    issueKey,
    metric: PERFORMANCE_METRIC,
    operator: "<=",
    thresholdMs: input.thresholdMs,
    endpoint: input.endpoint.trim(),
    environment: input.environment.trim(),
    build: input.build.trim(),
    loadMode: "constant-vus",
    configuredVUs: input.configuredVUs,
    durationSeconds: input.durationSeconds,
    minSamples: input.minSamples,
    approved: input.approved,
  };
}

function compare(field, expected, actual, mode = "equal") {
  if (expected === undefined || expected === null || actual === undefined || actual === null || actual === "") {
    return { field, expected, actual: actual ?? null, result: "UNKNOWN" };
  }
  const matches = mode === "at-least" ? actual >= expected : actual === expected;
  return { field, expected, actual, result: matches ? "MATCH" : mode === "at-least" ? "SHORT" : "MISMATCH" };
}

function statusResult(status, checks, reason) {
  return { status, checks, reason };
}

export function evaluate(requirement, run) {
  if (!requirement || !requirement.approved || !run) {
    return statusResult(STATUS.UNVERIFIED, [], "A reviewed requirement and one selected evidence run are required.");
  }

  const requirementErrors = validateRequirement(requirement);
  if (requirementErrors.length) {
    return statusResult(STATUS.UNVERIFIED, [], requirementErrors[0]);
  }
  if (run.metricMs === null || run.metricMs === undefined || !finite(run.metricMs) || run.metricMs < 0) {
    return statusResult(STATUS.UNVERIFIED, [], "The selected run does not include a valid endpoint-specific p95 value.");
  }
  if (!Number.isInteger(run.samples) || run.samples < 1) {
    return statusResult(STATUS.UNVERIFIED, [], "The selected run does not include a valid request sample count.");
  }

  const checks = [
    compare("metric", requirement.metric, run.metric),
    compare("endpoint", requirement.endpoint, run.endpoint),
    compare("environment", requirement.environment, run.environment),
    compare("build", requirement.build, run.build),
    compare("loadMode", requirement.loadMode, run.loadMode),
    compare("configuredVUs", requirement.configuredVUs, run.configuredVUs),
    compare("steadyStateDurationSeconds", requirement.durationSeconds, run.steadyStateDurationSeconds, "at-least"),
    compare("samples", requirement.minSamples, run.samples, "at-least"),
  ];

  const missingCondition = checks.some((check) => check.result === "UNKNOWN");
  if (missingCondition) {
    return statusResult(STATUS.UNVERIFIED, checks, "One or more required comparison conditions are missing.");
  }
  if (checks.some((check) => check.result === "MISMATCH" || check.result === "SHORT")) {
    return statusResult(STATUS.INSUFFICIENT, checks, "The selected run does not match every required test condition.");
  }

  const metricCheck = compare("p95Ms", requirement.thresholdMs, run.metricMs, "at-least");
  metricCheck.expected = `<= ${requirement.thresholdMs} ms`;
  metricCheck.result = run.metricMs <= requirement.thresholdMs ? "MATCH" : "OVER_LIMIT";
  checks.push(metricCheck);

  if (metricCheck.result === "OVER_LIMIT") {
    return statusResult(STATUS.FAIL, checks, "Conditions match, but the selected run's p95 is over the threshold.");
  }
  return statusResult(STATUS.PASS, checks, "All compared conditions match and p95 is within the threshold for this selected run.");
}

export function statusLabel(status) {
  return {
    [STATUS.UNVERIFIED]: "Unverified",
    [STATUS.INSUFFICIENT]: "Insufficient conditions",
    [STATUS.FAIL]: "Not met",
    [STATUS.PASS]: "Met in selected run",
  }[status] ?? "Unverified";
}
