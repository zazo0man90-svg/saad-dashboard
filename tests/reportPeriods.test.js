import {test} from 'vitest';
import assert from 'node:assert/strict';
import {CATALOG, selectReports, applyPeriods} from '../src/services/reportCatalog.js';

const all = CATALOG.map((d) => d.id);

test('MTD only keeps supporting reports and drops the review list explicitly', () => {
  const {selected} = selectReports(CATALOG, all, {all: true});
  const {ready, skipped} = applyPeriods(selected, ['MTD']);
  assert.ok(ready.every((d) => d.periods.length === 1 && d.periods[0] === 'MTD'));
  assert.deepEqual(skipped, [{id: 'review-list', reason: 'period not supported'}]);
});

test('YTD only works the same way', () => {
  const {ready} = applyPeriods(selectReports(CATALOG, all, {ids: ['nps-summary']}).selected, ['YTD']);
  assert.deepEqual(ready.map((d) => d.periods), [['YTD']]);
});

test('both periods is the default and nothing is substituted', () => {
  const {ready, skipped} = applyPeriods(selectReports(CATALOG, all, {ids: ['kpi-overview']}).selected);
  assert.deepEqual(ready[0].periods, ['MTD', 'YTD']);
  assert.deepEqual(ready[0].unsupported, []);
  assert.equal(skipped.length, 0);
});

test('a report supporting only one requested period lists the other as unsupported', () => {
  const custom = [{id: 'x', label: 'X', category: 'KPI', kind: 'table', periods: ['YTD']}];
  const {ready} = applyPeriods(custom, ['MTD', 'YTD']);
  assert.deepEqual(ready[0].periods, ['YTD']);
  assert.deepEqual(ready[0].unsupported, ['MTD']);
});

test('unknown period is rejected, not ignored', () => {
  assert.throws(() => applyPeriods([], ['QTD']), /Unknown period/);
});

test('entitlement is still enforced before periods', () => {
  const {selected} = selectReports(CATALOG, ['kpi-overview'], {all: true});
  assert.deepEqual(applyPeriods(selected, ['MTD', 'YTD']).ready.map((d) => d.id), ['kpi-overview']);
});
