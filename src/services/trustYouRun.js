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
let proxyMemory = '';
export const getProxyUrl = () => {
  let saved = proxyMemory;
  try { saved = localStorage.getItem(PROXY_KEY) || saved; } catch { /* no storage */ }
  return (import.meta.env?.VITE_TRUSTYOU_PROXY_URL || saved || '').trim().replace(/\/$/, '');
};
export const setProxyUrl = url => {
  const clean = String(url || '').trim().replace(/\/$/, '');
  if (clean && !/^https:\/\//.test(clean)) throw new Error('Proxy URL must start with https://');
  proxyMemory = clean;
  try { if (clean) localStorage.setItem(PROXY_KEY, clean); else localStorage.removeItem(PROXY_KEY); } catch { /* no storage */ }
  return clean;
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

// Flatten GitHub jobs/steps + Firebase trustYouRuns/<tag> into terminal lines.
export function statusLines({ run, jobs = [], fbRun }) {
  const lines = [];
  if (run) lines.push(`GitHub run #${run.run_number} — ${run.status}${run.conclusion ? ' / ' + run.conclusion : ''}`);
  for (const job of jobs)
    for (const step of job.steps || [])
      if (step.status !== 'queued')
        lines.push(`${step.conclusion === 'success' ? '✓' : step.conclusion === 'failure' ? '✗' : '…'} ${step.name}${step.conclusion ? ' (' + step.conclusion + ')' : ''}`);
  if (fbRun) {
    if (fbRun.state) lines.push(`TrustYou pull: ${fbRun.state}${fbRun.note ? ' — ' + fbRun.note : ''}`);
    for (const [hotel, h] of Object.entries(fbRun.hotels || {}))
      lines.push(`  ${hotel}: ${h.state || ''}${h.note ? ' — ' + h.note : ''}`);
    for (const line of fbRun.log || []) lines.push('  ' + line);
  }
  return lines;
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
