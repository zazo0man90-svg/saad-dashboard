import { useEffect, useRef, useState } from 'react';
import { dbUtils } from '../services/database';
import { auth } from '../services/firebase';
import {
  HOTEL_IDS, REPORT_IDS, PAT_KEY, buildInputs, createDispatcher, getProxyUrl, isTerminal, setProxyUrl,
  loadHistory, makeTag, saveHistoryEntry, statusLines,
} from '../services/trustYouRun';

const stamp = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour12: false });

// Admin-only "Pull from TrustYou" panel with live terminal (Depature-Tool
// run-dock style). Dispatches the GitHub workflow, then polls GitHub
// run/jobs/steps + Firebase trustYouRuns/<tag> every 4s until terminal.
export default function TrustYouRunTerminal({ uid, admin, demo }) {
  const [pat, setPat] = useState(() => localStorage.getItem(PAT_KEY) || '');
  const [patDraft, setPatDraft] = useState('');
  const [patMsg, setPatMsg] = useState('');
  const [proxyUrl, setProxy] = useState(getProxyUrl);
  const [proxyDraft, setProxyDraft] = useState('');
  const [proxyMsg, setProxyMsg] = useState('');
  const [hotels, setHotels] = useState(HOTEL_IDS.map(([id]) => id));
  const [period, setPeriod] = useState('MTD,YTD');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [reports, setReports] = useState(REPORT_IDS.map(([id]) => id));
  const [dryRun, setDryRun] = useState(true);
  const [phase, setPhase] = useState('idle'); // idle|dispatching|running|success|failure
  const [lines, setLines] = useState([]);
  const [runUrl, setRunUrl] = useState('');
  const [history, setHistory] = useState(loadHistory);
  const termRef = useRef(null);
  const seen = useRef(new Set());
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => { const el = termRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lines]);

  if (!admin) return null;

  const log = text => setLines(cur => [...cur, `[${stamp()}] ${text}`]);
  const toggle = (list, set, id) => set(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

  const savePat = async () => {
    setPatMsg('Verifying…');
    try {
      await createDispatcher({ token: patDraft.trim() }).verify();
      localStorage.setItem(PAT_KEY, patDraft.trim());
      setPat(patDraft.trim()); setPatDraft(''); setPatMsg('Token verified and saved on this device only.');
    } catch (e) { setPatMsg(e.message); }
  };
  const clearPat = () => { localStorage.removeItem(PAT_KEY); setPat(''); setPatMsg('Token removed from this device.'); };

  const start = async () => {
    const tag = makeTag();
    let inputs;
    try { inputs = buildInputs({ hotels, period, from, to, reports, dryRun, tag }); }
    catch (e) { log('✗ ' + e.message); return; }
    if (demo) { log('Demo mode — sign in as admin to run a real pull.'); return; }
    if (!proxyUrl && !pat) { log('✗ Set the server proxy URL (recommended) or save a GitHub token below.'); return; }
    const dispatcher = proxyUrl
      ? createDispatcher({ proxyUrl, getIdToken: () => auth.currentUser.getIdToken() })
      : createDispatcher({ token: pat });
    setPhase('dispatching'); setLines([]); setRunUrl(''); seen.current = new Set();
    log(`Dispatching TrustYou pull ${tag} — hotels: ${inputs.hotels}, periods: ${inputs.periods}${inputs.from ? ` ${inputs.from}→${inputs.to}` : ''}, reports: ${inputs.reports}, dry_run: ${inputs.dry_run}`);
    try {
      await dispatcher.dispatch(inputs);
      log('✓ Workflow dispatched. Waiting for GitHub run to appear…');
      setPhase('running');
      const t0 = Date.now();
      timer.current = setInterval(async () => {
        try {
          const run = await dispatcher.findRun(tag);
          let fbRun = null;
          try { const r = await dbUtils.getTrustYouRun(uid, tag); if (r.success) fbRun = r.data; } catch { /* optional */ }
          if (run) {
            setRunUrl(run.html_url);
            const jobs = await dispatcher.jobs(run.id).catch(() => []);
            for (const line of statusLines({ run, jobs, fbRun }))
              if (!seen.current.has(line)) { seen.current.add(line); log(line); }
            if (isTerminal(run)) {
              clearInterval(timer.current);
              const ok = run.conclusion === 'success';
              setPhase(ok ? 'success' : 'failure');
              log(ok ? '✓ Pull finished successfully.' + (dryRun ? ' Dry run — nothing published.' : ' Published to dashboard.')
                     : `✗ Pull failed (${run.conclusion}). Last good snapshot stays live.`);
              setHistory(saveHistoryEntry({ tag, at: new Date().toISOString(), conclusion: run.conclusion, url: run.html_url, dryRun }));
            }
          } else if (Date.now() - t0 > 120000) {
            clearInterval(timer.current); setPhase('failure');
            log('✗ Run not found after 2 min — check the workflow run-name/tag update is applied (see setup note).');
          }
        } catch (e) { log('… status check: ' + e.message); }
      }, 4000);
    } catch (e) {
      setPhase('failure'); log('✗ Dispatch failed: ' + e.message);
    }
  };

  return (
    <section className="panel trustyou-panel run-panel" aria-label="Pull from TrustYou">
      <div className="panel-heading"><h2>Pull from TrustYou</h2>
        <span className={'badge ' + (phase === 'success' ? 'green' : phase === 'failure' ? 'red' : 'purple')}>
          {phase === 'idle' ? 'Admin' : phase}
        </span></div>
      <p className="section-note">Starts the cloud automation (GitHub Actions). Watch progress live below; results publish to this dashboard{''} unless Dry run is on.</p>

      <div className="run-grid">
        <fieldset className="report-group"><legend>Hotels</legend>
          {HOTEL_IDS.map(([id, label]) => (
            <label key={id} className="report-item"><input type="checkbox" checked={hotels.includes(id)} onChange={() => toggle(hotels, setHotels, id)} /><span>{label}</span></label>))}
        </fieldset>
        <fieldset className="report-group"><legend>Reports</legend>
          {REPORT_IDS.map(([id, label]) => (
            <label key={id} className="report-item"><input type="checkbox" checked={reports.includes(id)} onChange={() => toggle(reports, setReports, id)} /><span>{label}</span></label>))}
        </fieldset>
        <div>
          <label htmlFor="run-period">Period
            <select id="run-period" value={period} onChange={e => setPeriod(e.target.value)}>
              <option value="MTD,YTD">Month + Year to date</option>
              <option value="MTD">Month to date</option>
              <option value="YTD">Year to date</option>
              <option value="custom">Custom dates</option>
            </select></label>
          {period === 'custom' && <div className="run-dates">
            <label htmlFor="run-from">From<input id="run-from" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label htmlFor="run-to">To<input id="run-to" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
          </div>}
          <label className="report-item run-dry"><input type="checkbox" checked={dryRun} onChange={e => setDryRun(e.target.checked)} />
            <span>Dry run (check figures, publish nothing)</span></label>
        </div>
      </div>

      <div className="trust-history-downloads">
        <button type="button" className="button primary run-start" disabled={['dispatching', 'running'].includes(phase)} onClick={start}>
          {phase === 'running' ? 'Pulling…' : '▶ Start TrustYou pull'}
        </button>
        {runUrl && <a className="button secondary" href={runUrl} target="_blank" rel="noreferrer">Open GitHub run</a>}
      </div>

      <div className="run-terminal" ref={termRef} role="log" aria-live="polite" aria-label="Pull progress terminal">
        {lines.length ? lines.map((l, i) => <div key={i} className={l.includes('✗') ? 'term-err' : l.includes('✓') ? 'term-ok' : ''}>{l}</div>)
          : <div className="term-dim">Terminal ready. Press Start and progress will appear here live.</div>}
      </div>

      <details className="run-pat" open={!proxyUrl}>
        <summary>Server proxy (Render) {proxyUrl ? '(set — no token needed on this device)' : '(not set)'}</summary>
        <p className="section-note">Paste the Render proxy URL once; the GitHub token stays on the server and Start works on every PC/phone where you sign in as admin.</p>
        <div className="run-pat-row">
          <input type="url" aria-label="Render proxy URL" placeholder="https://saad-trustyou-proxy.onrender.com" value={proxyDraft} onChange={e => setProxyDraft(e.target.value)} autoComplete="off" />
          <button type="button" className="button secondary" disabled={!proxyDraft.trim()} onClick={async () => {
            try {
              const url = setProxyUrl(proxyDraft);
              await createDispatcher({ proxyUrl: url, getIdToken: () => auth.currentUser.getIdToken() }).verify();
              setProxy(url); setProxyDraft(''); setProxyMsg('Proxy verified — no GitHub token needed on this device.');
            } catch (e) { setProxyMsg(e.message); }
          }}>Verify &amp; save</button>
          {proxyUrl && <button type="button" className="button secondary" onClick={() => { setProxyUrl(''); setProxy(''); setProxyMsg('Proxy removed.'); }}>Clear</button>}
        </div>
        {proxyMsg && <p role="status" className="section-note">{proxyMsg}</p>}
      </details>

      <details className="run-pat">
        <summary>GitHub start key {pat ? '(saved on this device)' : '(fallback only)'}</summary>
        <p className="section-note">Create a fine-grained personal access token for <strong>trustyou-automation only</strong> with <strong>Actions: Read and write</strong>, paste it here. It is verified, then stored only in this browser — never in the dashboard code.</p>
        <div className="run-pat-row">
          <input type="password" aria-label="GitHub token" placeholder="github_pat_…" value={patDraft} onChange={e => setPatDraft(e.target.value)} autoComplete="off" />
          <button type="button" className="button secondary" disabled={!patDraft.trim()} onClick={savePat}>Verify &amp; save</button>
          {pat && <button type="button" className="button secondary" onClick={clearPat}>Clear</button>}
        </div>
        {patMsg && <p role="status" className="section-note">{patMsg}</p>}
      </details>

      {history.length > 0 && <div className="run-history"><h3>Recent pulls</h3>
        <ul>{history.map(h => <li key={h.tag}>
          <span className={'chip chip-' + (h.conclusion === 'success' ? 'ok' : 'failed')}>{h.conclusion}</span>{' '}
          {new Date(h.at).toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })}{h.dryRun ? ' · dry run' : ''}{' '}
          {h.url && <a href={h.url} target="_blank" rel="noreferrer">{h.tag}</a>}
        </li>)}</ul></div>}
    </section>
  );
}
