import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildInputs, createDispatcher, makeTag, statusLines, isTerminal } from '../src/services/trustYouRun';

describe('trustYouRun', () => {
  beforeEach(() => vi.restoreAllMocks());
  it('builds dispatch inputs', () => {
    expect(buildInputs({ hotels: ['mercure', 'ibis'], period: 'MTD,YTD', reports: ['rps', 'nps'], dryRun: true, tag: 'ty-1' }))
      .toEqual({ hotels: 'mercure,ibis', periods: 'MTD,YTD', from: '', to: '', reports: 'rps,nps', dry_run: 'true', tag: 'ty-1' });
    expect(() => buildInputs({ hotels: [], period: 'MTD', reports: ['rps'], tag: 't' })).toThrow();
    expect(() => buildInputs({ hotels: ['mercure'], period: 'custom', from: '2026-12-10', to: '2026-12-01', reports: ['rps'], tag: 't' })).toThrow();
  });
  it('makes tags', () => expect(makeTag(new Date('2026-12-13T10:00:00Z'))).toMatch(/^ty-20261213100000-/));
  it('dispatches and finds run by tag', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 204 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ workflow_runs: [{ id: 7, display_title: 'TrustYou KPI · ty-x' }] }) });
    vi.stubGlobal('fetch', fetchMock);
    const d = createDispatcher({ token: 'secret-token' });
    await d.dispatch({ tag: 'ty-x' });
    expect(fetchMock.mock.calls[0][0]).toContain('/actions/workflows/trustyou-kpi.yml/dispatches');
    expect((await d.findRun('ty-x')).id).toBe(7);
  });
  it('status lines from jobs + firebase', () => {
    const lines = statusLines({
      run: { run_number: 53, status: 'in_progress' },
      jobs: [{ steps: [{ name: 'Scrape TrustYou CXP', status: 'in_progress' }, { name: 'Publish', status: 'queued' }] }],
      fbRun: { state: 'running', hotels: { Mercure: { state: 'done', note: 'RPS+NPS' } }, log: ['hello'] },
    });
    expect(lines.join('\n')).toContain('Scrape TrustYou CXP');
    expect(lines.join('\n')).toContain('Mercure: done');
    expect(isTerminal({ status: 'completed' })).toBe(true);
  });
});
