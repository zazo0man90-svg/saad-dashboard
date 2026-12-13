// Report picker logic. Catalog entries are SAMPLE placeholders until the real
// TrustYou report inventory for this account is confirmed.
export const CATALOG = [
  { id: "kpi-overview", label: "KPI Overview", category: "KPI", kind: "table", periods: ["MTD", "YTD"] },
  { id: "kpi-sources", label: "KPI Sources", category: "KPI", kind: "table", periods: ["MTD", "YTD"] },
  { id: "survey-submitted", label: "Survey Submitted", category: "Survey", kind: "table", periods: ["MTD", "YTD"] },
  { id: "nps-summary", label: "NPS Summary", category: "Survey", kind: "table", periods: ["MTD", "YTD"] },
  { id: "review-list", label: "Review List", category: "Reviews", kind: "list", periods: [], customRange: true },
  { id: "response-rate", label: "Response Rate", category: "Reviews", kind: "table", periods: ["MTD", "YTD"], customRange: true },
  { id: "competitor-benchmark", label: "Competitor Benchmark", category: "Comparison", kind: "table", periods: ["MTD", "YTD"] },
];

export function selectReports(catalog, entitledIds, request) {
  const entitled = new Set(entitledIds);
  const selected = [];
  const skipped = [];

  if (request && request.all) {
    for (const definition of catalog) {
      if (entitled.has(definition.id)) {
        selected.push(definition);
      } else {
        skipped.push({ id: definition.id, reason: "not entitled" });
      }
    }
    return { selected, skipped };
  }

  const requestedIds = [...new Set((request && request.ids) || [])];
  const requested = new Set(requestedIds);
  const inCatalog = new Set();

  for (const definition of catalog) {
    if (!requested.has(definition.id)) continue;
    inCatalog.add(definition.id);
    if (entitled.has(definition.id)) {
      selected.push(definition);
    } else {
      skipped.push({ id: definition.id, reason: "not entitled" });
    }
  }

  for (const id of requestedIds) {
    if (!inCatalog.has(id)) {
      skipped.push({ id, reason: "unknown report" });
    }
  }

  return { selected, skipped };
}

export function groupByCategory(definitions) {
  const groups = {};
  for (const definition of definitions) {
    if (!groups[definition.category]) {
      groups[definition.category] = [];
    }
    groups[definition.category].push(definition);
  }
  return groups;
}

export const PERIODS = ["MTD", "YTD"];

// Applies a period choice ("MTD", "YTD" or both) to selected reports.
// A report that does not support a requested period is not silently changed:
// the unsupported period is listed in `unsupported`, and a report with none
// of the requested periods is moved to `skipped`.
export function applyPeriods(selected, requestedPeriods = PERIODS) {
  const wanted = [...new Set(requestedPeriods)];
  const bad = wanted.filter((p) => !PERIODS.includes(p));
  if (bad.length) throw new Error("Unknown period: " + bad.join(", "));
  const ready = [];
  const skipped = [];
  for (const definition of selected) {
    const supported = wanted.filter((p) => (definition.periods || []).includes(p));
    if (supported.length === 0) {
      skipped.push({ id: definition.id, reason: "period not supported" });
    } else {
      ready.push({
        ...definition,
        periods: supported,
        unsupported: wanted.filter((p) => !supported.includes(p)),
      });
    }
  }
  return { ready, skipped };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => {
  const t = Date.parse(s + "T00:00:00Z");
  return ISO.test(s) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
};

// Checks a custom date range. Returns an error message or "".
export function checkCustomRange(from, to, today, maxDays = 366) {
  if (!validDate(from) || !validDate(to)) return "Enter both dates as YYYY-MM-DD.";
  if (from > to) return "The start date is after the end date.";
  if (to > today) return "The end date is in the future.";
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (days > maxDays) return "Choose a range of at most " + maxDays + " days.";
  return "";
}

// selection: {mode: "MTD" | "YTD" | "both" | "custom", from, to}
// Custom ranges are only passed to reports that declare customRange.
export function applyDateSelection(selected, selection) {
  if (selection.mode !== "custom") {
    const periods = selection.mode === "both" ? PERIODS : [selection.mode];
    const { ready, skipped } = applyPeriods(selected, periods);
    return { ready: ready.map((d) => ({ ...d, range: null })), skipped };
  }
  const ready = [];
  const skipped = [];
  for (const d of selected) {
    if (d.customRange) ready.push({ ...d, periods: [], unsupported: [], range: { from: selection.from, to: selection.to } });
    else skipped.push({ id: d.id, reason: "custom dates not supported" });
  }
  return { ready, skipped };
}

// Runs async jobs with at most `limit` in flight (a polite cap, not a speed hack),
// keeping input order. Each job result is {ok, value|error, ms}.
export async function runPool(items, worker, limit = 3) {
  const out = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const i = next++;
      const t0 = Date.now();
      try {
        out[i] = { ok: true, value: await worker(items[i]), ms: Date.now() - t0 };
      } catch (error) {
        out[i] = { ok: false, error, ms: Date.now() - t0 };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return out;
}
