import {test} from 'vitest';
import assert from 'node:assert/strict';

import { CATALOG, selectReports, groupByCategory } from "../src/services/reportCatalog.js";

const ids = (definitions) => definitions.map((definition) => definition.id);

test("catalog contains the expected synthetic definitions", () => {
  assert.deepEqual(
    CATALOG.map(({ id, category, kind }) => ({ id, category, kind })),
    [
      { id: "kpi-overview", category: "KPI", kind: "table" },
      { id: "kpi-sources", category: "KPI", kind: "table" },
      { id: "survey-submitted", category: "Survey", kind: "table" },
      { id: "nps-summary", category: "Survey", kind: "table" },
      { id: "review-list", category: "Reviews", kind: "list" },
      { id: "response-rate", category: "Reviews", kind: "table" },
      { id: "competitor-benchmark", category: "Comparison", kind: "table" },
    ],
  );
});

test("{all:true} selects only entitled entries, in catalog order", () => {
  const entitled = ["competitor-benchmark", "kpi-overview", "survey-submitted", "review-list"];
  const { selected, skipped } = selectReports(CATALOG, entitled, { all: true });

  assert.deepEqual(ids(selected), ["kpi-overview", "survey-submitted", "review-list", "competitor-benchmark"]);
  assert.deepEqual(skipped, [
    { id: "kpi-sources", reason: "not entitled" },
    { id: "nps-summary", reason: "not entitled" },
    { id: "response-rate", reason: "not entitled" },
  ]);
});

test("specific ids select requested, entitled reports in catalog order", () => {
  const entitled = ["kpi-overview", "kpi-sources", "survey-submitted", "nps-summary"];
  const { selected, skipped } = selectReports(CATALOG, entitled, {
    ids: ["nps-summary", "kpi-overview", "survey-submitted"],
  });

  assert.deepEqual(ids(selected), ["kpi-overview", "survey-submitted", "nps-summary"]);
  assert.deepEqual(skipped, []);
});

test("unknown ids are skipped with reason 'unknown report'", () => {
  const entitled = ["kpi-overview"];
  const { selected, skipped } = selectReports(CATALOG, entitled, {
    ids: ["kpi-overview", "does-not-exist", "also-unknown"],
  });

  assert.deepEqual(ids(selected), ["kpi-overview"]);
  assert.deepEqual(skipped, [
    { id: "does-not-exist", reason: "unknown report" },
    { id: "also-unknown", reason: "unknown report" },
  ]);
});

test("non-entitled requested ids are skipped with reason 'not entitled'", () => {
  const entitled = ["kpi-overview", "review-list"];
  const { selected, skipped } = selectReports(CATALOG, entitled, {
    ids: ["nps-summary", "kpi-overview", "response-rate"],
  });

  assert.deepEqual(ids(selected), ["kpi-overview"]);
  assert.deepEqual(skipped, [
    { id: "nps-summary", reason: "not entitled" },
    { id: "response-rate", reason: "not entitled" },
  ]);
  assert.ok(selected.every((definition) => entitled.includes(definition.id)));
});

test("duplicate requested ids are de-duplicated", () => {
  const entitled = ["kpi-overview", "survey-submitted"];
  const { selected, skipped } = selectReports(CATALOG, entitled, {
    ids: ["kpi-overview", "kpi-overview", "survey-submitted", "kpi-overview", "nope", "nope"],
  });

  assert.deepEqual(ids(selected), ["kpi-overview", "survey-submitted"]);
  assert.deepEqual(skipped, [{ id: "nope", reason: "unknown report" }]);
});

test("empty entitlement list selects nothing", () => {
  const all = selectReports(CATALOG, [], { all: true });
  assert.deepEqual(all.selected, []);
  assert.equal(all.skipped.length, CATALOG.length);
  assert.ok(all.skipped.every((entry) => entry.reason === "not entitled"));

  const specific = selectReports(CATALOG, [], { ids: ["kpi-overview", "review-list"] });
  assert.deepEqual(specific.selected, []);
  assert.deepEqual(specific.skipped, [
    { id: "kpi-overview", reason: "not entitled" },
    { id: "review-list", reason: "not entitled" },
  ]);
});

test("groupByCategory groups definitions by category, preserving order", () => {
  const grouped = groupByCategory(CATALOG);

  assert.deepEqual(Object.keys(grouped), ["KPI", "Survey", "Reviews", "Comparison"]);
  assert.deepEqual(ids(grouped.KPI), ["kpi-overview", "kpi-sources"]);
  assert.deepEqual(ids(grouped.Survey), ["survey-submitted", "nps-summary"]);
  assert.deepEqual(ids(grouped.Reviews), ["review-list", "response-rate"]);
  assert.deepEqual(ids(grouped.Comparison), ["competitor-benchmark"]);

  assert.deepEqual(groupByCategory([]), {});
});
