import assert from "node:assert/strict";
import test from "node:test";
import { evaluate, normalizeRequirement, PERFORMANCE_METRIC, STATUS } from "../src/core/evaluate.js";
import { MAX_EVIDENCE_BYTES, parseEvidenceJson } from "../src/core/evidence.js";

const requirementInput = () => ({
  metric: PERFORMANCE_METRIC,
  operator: "<=",
  thresholdMs: 200,
  endpoint: " GET /orders ",
  environment: " staging ",
  build: " release-42 ",
  loadMode: "constant-vus",
  configuredVUs: 100,
  durationSeconds: 600,
  minSamples: 1000,
  approved: true,
});

const requirement = () => normalizeRequirement(requirementInput(), "NFR-42");

const run = (overrides = {}) => ({
  metric: PERFORMANCE_METRIC,
  metricMs: 180,
  samples: 1500,
  endpoint: "GET /orders",
  environment: "staging",
  build: "release-42",
  loadMode: "constant-vus",
  configuredVUs: 100,
  steadyStateDurationSeconds: 600,
  ...overrides,
});

const evidenceEnvelope = (overrides = {}) => ({
  schemaVersion: 1,
  metadata: {
    runId: "run-42",
    issueKey: "NFR-42",
    metricKey: "http_req_duration{target:orders}",
    endpoint: "GET /orders",
    environment: "staging",
    build: "release-42",
    loadMode: "constant-vus",
    configuredVUs: 100,
    steadyStateDurationSeconds: 600,
    ...overrides,
  },
  summary: {
    metrics: {
      "http_req_duration{target:orders}": {
        type: "trend",
        contains: "time",
        values: { "p(95)": 180 },
      },
      "http_reqs{target:orders}": { values: { count: 1500 } },
    },
  },
});

test("normalizes a reviewed requirement and trims its text fields", () => {
  const saved = normalizeRequirement(requirementInput(), "NFR-42", 3);

  assert.equal(saved.requirementId, "REQ-NFR-42");
  assert.equal(saved.revision, 3);
  assert.equal(saved.endpoint, "GET /orders");
  assert.equal(saved.environment, "staging");
  assert.equal(saved.build, "release-42");
});

test("rejects malformed Jira issue keys and unsupported requirements", () => {
  assert.throws(() => normalizeRequirement(requirementInput(), "nfr-42"), /issue key is invalid/);
  assert.throws(
    () => normalizeRequirement({ ...requirementInput(), configuredVUs: 0 }, "NFR-42"),
    /Configured VUs/,
  );
});

test("passes only when conditions match and p95 is within the threshold", () => {
  const result = evaluate(requirement(), run());

  assert.equal(result.status, STATUS.PASS);
  assert.equal(result.checks.at(-1).field, "p95Ms");
  assert.equal(result.checks.at(-1).result, "MATCH");
});

test("marks a low-latency run insufficient when its load conditions are short", () => {
  const result = evaluate(requirement(), run({ configuredVUs: 10, steadyStateDurationSeconds: 60 }));

  assert.equal(result.status, STATUS.INSUFFICIENT);
  assert.ok(result.checks.some((check) => check.result === "MISMATCH" || check.result === "SHORT"));
});

test("fails a condition-matching run whose p95 exceeds the threshold", () => {
  const result = evaluate(requirement(), run({ metricMs: 211 }));

  assert.equal(result.status, STATUS.FAIL);
  assert.equal(result.checks.at(-1).result, "OVER_LIMIT");
});

test("keeps unapproved requirements and invalid p95 values unverified", () => {
  assert.equal(evaluate({ ...requirement(), approved: false }, run()).status, STATUS.UNVERIFIED);
  assert.equal(evaluate(requirement(), run({ metricMs: null })).status, STATUS.UNVERIFIED);
});

test("parses endpoint-tagged k6 evidence for the currently open issue", () => {
  const evidence = parseEvidenceJson(JSON.stringify(evidenceEnvelope()), "NFR-42");

  assert.equal(evidence.issueKey, "NFR-42");
  assert.equal(evidence.metricMs, 180);
  assert.equal(evidence.samples, 1500);
  assert.equal(evidence.provenance, "user-declared");
});

test("rejects evidence for another issue and files over the size limit", () => {
  assert.throws(
    () => parseEvidenceJson(JSON.stringify(evidenceEnvelope()), "NFR-43"),
    /must match the Jira issue currently open/,
  );
  assert.throws(
    () => parseEvidenceJson(" ".repeat(MAX_EVIDENCE_BYTES + 1), "NFR-42"),
    /no larger than 100 KB/,
  );
});

test("treats a missing comparison condition as insufficient, not unverified", () => {
  const result = evaluate(requirement(), run({ build: null }));

  assert.equal(result.status, STATUS.INSUFFICIENT);
});
