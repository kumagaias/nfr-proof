import { PERFORMANCE_METRIC } from "./evaluate.js";

export function exampleRecord(issueKey, selectedCase = "insufficient") {
  const requirement = {
    requirementId: `REQ-${issueKey}`,
    revision: 1,
    issueKey,
    metric: PERFORMANCE_METRIC,
    operator: "<=",
    thresholdMs: 200,
    endpoint: "GET /orders",
    environment: "staging",
    build: "release-42",
    loadMode: "constant-vus",
    configuredVUs: 100,
    durationSeconds: 600,
    minSamples: 1000,
    approved: true,
    example: true,
  };

  const runData = [
    {
      runId: "sample-10vu-60s",
      metricMs: 180,
      samples: 1500,
      configuredVUs: 10,
      steadyStateDurationSeconds: 60,
    },
    {
      runId: "sample-100vu-211ms",
      metricMs: 211,
      samples: 1500,
      configuredVUs: 100,
      steadyStateDurationSeconds: 600,
    },
    {
      runId: "sample-100vu-190ms",
      metricMs: 190,
      samples: 1500,
      configuredVUs: 100,
      steadyStateDurationSeconds: 600,
    },
  ];

  const runs = runData.map((data) => ({
    ...data,
    issueKey,
    metric: PERFORMANCE_METRIC,
    endpoint: "GET /orders",
    environment: "staging",
    build: "release-42",
    loadMode: "constant-vus",
    source: "NFR Proof sample",
    provenance: "sample",
    importedAt: new Date().toISOString(),
  }));

  const activeRun = runs.find((run) => run.runId === selectedCase) ?? runs[0];
  const selection = selectedCase === "fail" ? runs[1] : selectedCase === "pass" ? runs[2] : activeRun;
  return {
    issueKey,
    requirement,
    requirementHistory: [],
    runs,
    activeRunId: selection.runId,
    assessmentHistory: [],
    updatedAt: new Date().toISOString(),
  };
}

export const EXAMPLE_CASES = Object.freeze({
  insufficient: "sample-10vu-60s",
  fail: "sample-100vu-211ms",
  pass: "sample-100vu-190ms",
});
