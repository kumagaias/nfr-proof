# k6 evidence import format

The importer accepts one JSON document per run. It combines the output of k6 `handleSummary()` with explicit scenario metadata because a k6 summary alone cannot establish the intended endpoint, environment, build, configured VUs, or the steady-state interval.

```json
{
  "schemaVersion": 1,
  "metadata": {
    "runId": "run-10vu",
    "issueKey": "APP-123",
    "endpoint": "GET /orders",
    "environment": "staging",
    "build": "release-42",
    "loadMode": "constant-vus",
    "configuredVUs": 10,
    "steadyStateDurationSeconds": 60,
    "metricKey": "http_req_duration{target:orders_api}"
  },
  "summary": {
    "metrics": {
      "http_req_duration{target:orders_api}": {
        "type": "trend",
        "contains": "time",
        "values": { "p(95)": 180 }
      },
      "http_reqs{target:orders_api}": {
        "type": "counter",
        "values": { "count": 1500 }
      }
    }
  }
}
```

The selected trend metric key must be an exact match. The importer never substitutes the all-request `http_req_duration` trend when the endpoint-tagged metric is missing. `p(95)` is interpreted as milliseconds, matching k6's time summary for this trend. `http_reqs` tagged with the same `target` supplies the sample count. Missing p95 or count stays unknown and cannot produce PASS.

`metadata` is supplied by the test author or CI and is not authenticated. Use the script's stable target tag for one endpoint. The `constant-vus` mode is the only supported mode; staged or mixed scenarios must not be imported as a constant-VU run.

## k6 `handleSummary()` helper

Set the `NFR_*` environment values from the same run configuration as the test, and tag the target requests with `target: orders_api`:

```js
export function handleSummary(data) {
  const metadata = {
    runId: __ENV.NFR_RUN_ID,
    issueKey: __ENV.NFR_ISSUE_KEY,
    endpoint: __ENV.NFR_ENDPOINT,
    environment: __ENV.NFR_ENVIRONMENT,
    build: __ENV.NFR_BUILD,
    loadMode: __ENV.NFR_LOAD_MODE,
    configuredVUs: Number(__ENV.NFR_CONFIGURED_VUS),
    steadyStateDurationSeconds: Number(__ENV.NFR_STEADY_SECONDS),
    metricKey: `http_req_duration{target:${__ENV.NFR_TARGET_TAG}}`,
  };

  return {
    "nfr-proof.json": JSON.stringify({ schemaVersion: 1, metadata, summary: data }),
  };
}
```

Use `summaryTrendStats: ["p(95)"]` so the required percentile is present. The importer rejects files larger than 100 KB and computes a SHA-256 digest of the original JSON text. Review the JSON before importing; do not include cookies, tokens, personal data, or raw request/response bodies.
