// TrustYou cloud-run dispatch + live status (Depature-Tool style).
// Device-local fine-grained PAT (Actions read/write, trustyou-automation repo
// only), verified against the GitHub API before saving, kept in localStorage,
// never logged. Proxy-ready: pass {proxyUrl, getIdToken} to createDispatcher
// and the PAT never touches the browser.
export const RUN_REPO = 'zazo0man90-svg/trustyou-automation';
export const RUN_WORKFLOW = 'trustyou-kpi.yml';
export const PAT_KEY = 'saad-trustyou-run-pat';
export const PROXY_KEY = 'saad-trustyou-proxy-url';
// Render proxy (PAT server-side) preferred; device PAT is fallback only.
// Default proxy is wired in so Start works on every device with no token
// setup; VITE_TRUSTYOU_PROXY_URL and a saved local override still win.
export const DEFAULT_PROXY_URL = 'https://saad-trustyou-proxy.onrender.com';
let proxyMemory = '';
export const getProxyUrl = () => {
  let saved = proxyMemory;
  try { saved = localStorage.getItem(PROXY_KEY) || saved; } catch { /* no storage */ }
  return (import.meta.env?.VITE_TRUSTYOU_PROXY_URL || saved || DEFAULT_PROXY_URL)
    .trim().replace(/\/$/, '');
};
export const setProxyUrl = url => {
  const clean = String(url || '').trim().replace(/\/$/, '');
  if (clean && !/^https:\/\//.test(clean)) throw new Error('Proxy URL must start with https://');
  proxyMemory = clean;
  try { if (clean) localStorage.setItem(PROXY_KEY, clean); else localStorage.removeItem(PROXY_KEY); } catch { /* no storage */ }
  return clean || getProxyUrl(); // clearing an override falls back to env/default
};
export const HISTORY_KEY = 'saad-trustyou-run-history';
export const HOTEL_IDS = [
  ['mercure', 'Mercure Dubai Deira'],
  ['adagio', 'Aparthotel Adagio Dubai Gold District'],
  ['ibis', 'ibis Styles Dubai Deira'],
];
export const REPORT_IDS = [
  ['rps', 'RPS (overall + Booking.com / Tripadvisor / Google)'],
  ['nps', 'NPS + responses'],
  ['survey', 'Survey submitted'],
  ['responseRate', 'Response rate'],
];

export const makeTag = (now = new Date()) =>
  'ty-' + now.toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' +
  Math.random().toString(36).slice(2, 6);

export function buildInputs({ hotels, period, from, to, reports, dryRun, tag }) {
  if (!hotels?.length) throw new Error('Choose at least one hotel.');
  if (!reports?.length) throw new Error('Choose at least one report.');
  if (period === 'custom' && (!from || !to || from > to))
    throw new Error('Choose a valid custom date range.');
  return {
    hotels: hotels.join(','),
    periods: period === 'custom' ? 'custom' : period, // MTD | YTD | MTD,YTD | custom
    from: period === 'custom' ? from : '',
    to: period === 'custom' ? to : '',
    reports: reports.join(','),
    dry_run: String(Boolean(dryRun)),
    tag,
  };
}

const gh = async (token, path, init = {}) => {
  const res = await fetch(`https://api.github.com/repos/${RUN_REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) {
    const hint = res.status === 401 ? 'Token rejected — check it has not expired.'
      : res.status === 403 || res.status === 404
        ? 'Token cannot access trustyou-automation Actions. Use a fine-grained PAT for that repo only, Actions: Read and write.'
        : `GitHub request failed (${res.status}).`;
    throw new Error(hint);
  }
  return res.status === 204 ? null : res.json();
};

export const verifyPat = async token => {
  const data = await gh(token, '/actions/workflows?per_page=50');
  if (!data.workflows?.some(w => w.path.endsWith(RUN_WORKFLOW)))
    throw new Error('Workflow trustyou-kpi.yml not found with this token.');
  return true;
};

// Dispatcher abstraction: Render proxy preferred (PAT server-side, Firebase
// ID token auth), device PAT fallback. Same interface either way.
export function createDispatcher({ token, proxyUrl, getIdToken } = {}) {
  if (proxyUrl) {
    const base = proxyUrl.replace(/\/$/, '');
    const call = async (path, init = {}) => {
      const res = await fetch(base + path, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getIdToken()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Run proxy failed (${res.status}).`);
      return data;
    };
    let lastJobs = [];
    return {
      verify: () => call('/verify'),
      dispatch: inputs => call('/dispatch', { method: 'POST', body: JSON.stringify({ inputs }) }),
      findRun: async tag => {
        const data = await call(`/runs/${encodeURIComponent(tag)}`);
        lastJobs = data.jobs || [];
        return data.run || null;
      },
      jobs: async () => lastJobs,
    };
  }
  return {
    verify: () => verifyPat(token),
    dispatch: inputs => gh(token, `/actions/workflows/${RUN_WORKFLOW}/dispatches`, {
      method: 'POST', body: JSON.stringify({ ref: 'main', inputs }),
    }),
    findRun: async tag => {
      const data = await gh(token, '/actions/runs?per_page=20&event=workflow_dispatch');
      return data.workflow_runs?.find(r =>
        (r.display_title || '').includes(tag) || (r.name || '').includes(tag)) || null;
    },
    jobs: async runId => (await gh(token, `/actions/runs/${runId}/jobs`)).jobs || [],
  };
}

// ---- Live progress model: everything GitHub + Firebase expose ----
export const fmtDuration = ms => {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};
const stepMs = step => step?.started_at
  ? (step.completed_at ? Date.parse(step.completed_at) : Date.now()) - Date.parse(step.started_at) : NaN;
export const stepState = x => !x ? 'queued'
  : x.conclusion === 'success' ? 'done'
  : x.conclusion ? (x.conclusion === 'skipped' ? 'skipped' : 'failed')
  : x.status === 'in_progress' ? 'running' : 'queued';
const ICON = { done: '✓', failed: '✗', running: '◐', queued: '○', skipped: '↷' };

// Flatten GitHub run/jobs/steps + Firebase trustYouRuns/<tag> into terminal
// lines — queued steps, timings, phase, per-hotel/report progress included.
export function statusLines({ run, jobs = [], fbRun } = {}) {
  const lines = [];
  if (run) {
    lines.push(`GitHub run #${run.run_number ?? '?'} — ${run.status}${run.conclusion ? ' / ' + run.conclusion : ''}` +
      (run.head_branch ? ` · branch ${run.head_branch}` : '') + (run.event ? ` · ${run.event}` : ''));
    if (run.created_at) lines.push(`  queued ${run.created_at}${run.run_started_at ? ' · started ' + run.run_started_at : ''}`);
  }
  for (const job of jobs) {
    lines.push(`${ICON[stepState(job)]} job ${job.name} — ${job.status}${job.conclusion ? ' / ' + job.conclusion : ''}` +
      (Number.isFinite(stepMs(job)) ? ` (${fmtDuration(stepMs(job))})` : ''));
    for (const step of job.steps || [])
      lines.push(`  ${ICON[stepState(step)]} ${step.number ? step.number + '. ' : ''}${step.name} — ${step.status}` +
        `${step.conclusion ? ' / ' + step.conclusion : ''}` +
        (Number.isFinite(stepMs(step)) && step.status !== 'queued' ? ` (${fmtDuration(stepMs(step))})` : ''));
  }
  if (fbRun) {
    if (fbRun.state || fbRun.phase)
      lines.push(`TrustYou pull: ${fbRun.state || ''}${fbRun.phase ? ' · phase ' + fbRun.phase : ''}${fbRun.note ? ' — ' + fbRun.note : ''}`);
    for (const [hotel, reports] of Object.entries(fbRun.progress || {}))
      lines.push(`  ${hotel}: ` + Object.entries(reports || {}).map(([r, st]) => `${r}=${st}`).join(' · '));
    for (const [hotel, h] of Object.entries(fbRun.hotels || {}))
      lines.push(`  ${hotel}: ${h.state || ''}${h.note ? ' — ' + h.note : ''}`);
    if (fbRun.summary && Object.keys(fbRun.summary).length)
      lines.push('  summary: ' + Object.entries(fbRun.summary).map(([k, v]) => `${k}=${v}`).join(' · '));
    if (fbRun.error) lines.push('  ✗ ' + fbRun.error);
    for (const line of fbRun.log || []) lines.push('  ' + line);
  }
  return lines;
}

// Checklist + percent for the animated progress UI.
export function progressModel({ run, jobs = [], fbRun, phase = 'idle', hotels = [], periods = [] } = {}) {
  const steps = jobs.flatMap(j => (j.steps || []).map(s => ({
    name: s.name, state: stepState(s), duration: fmtDuration(stepMs(s)),
  })));
  const done = steps.filter(s => ['done', 'skipped'].includes(s.state)).length;
  const hotelRows = hotels.map(([id, label]) => {
    const prog = fbRun?.progress?.[label] || fbRun?.progress?.[id] || {};
    const vals = Object.values(prog);
    const state = vals.some(v => v === 'error') ? 'failed'
      : vals.length && vals.every(v => v === 'done') ? 'done'
      : vals.some(v => v === 'running' || v === 'done') ? 'running' : 'queued';
    return { id, label, state, reports: prog };
  });
  let percent = steps.length ? Math.round((done / steps.length) * 100) : 0;
  if (phase === 'dispatching') percent = Math.max(percent, 4);
  if (phase === 'running' && !steps.length) percent = Math.max(percent, 10);
  if (phase === 'success') percent = 100;
  return { steps, hotels: hotelRows, periods, percent,
    current: steps.find(s => s.state === 'running')?.name || fbRun?.phase || '',
    runStatus: run ? `${run.status}${run.conclusion ? ' / ' + run.conclusion : ''}` : '',
    fbState: fbRun?.state || '', fbPhase: fbRun?.phase || '' };
}

export const isTerminal = run =>
  !!run && run.status === 'completed';

export function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}
export function saveHistoryEntry(entry) {
  const next = [entry, ...loadHistory().filter(e => e.tag !== entry.tag)].slice(0, 10);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}
