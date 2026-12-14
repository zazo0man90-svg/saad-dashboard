import { useEffect, useMemo, useRef, useState } from 'react';
import { dbUtils } from '../services/database';
import { auth } from '../services/firebase';
import {
  DEFAULT_PROXY_URL, HOTEL_IDS, REPORT_IDS, PAT_KEY, buildInputs, createDispatcher, fmtDuration,
  getProxyUrl, isTerminal, loadHistory, makeTag, progressModel, saveHistoryEntry,
  setProxyUrl, statusLines,
} from '../services/trustYouRun';

const stamp = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour12: false });
const PHASE_LABEL = { idle: 'Ready', dispatching: 'Dispatching…', running: 'Pulling live', success: '✓ Success', failure: '✗ Failed' };

// Admin-only "Pull from TrustYou" panel with pro live terminal: animated
// progress bar, step checklist, per-hotel status, elapsed timer, full log
// (GitHub run/jobs/steps + Firebase trustYouRuns) polled every 3s.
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
  const [phase, setPhase] = useState('idle');
  const [lines, setLines] = useState([]);
  const [runUrl, setRunUrl] = useState('');
  const [tag, setTag] = useState('');
  const [run, setRun] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [fbRun, setFbRun] = useState(null);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [lastCheck, setLastCheck] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState(loadHistory);
  const termRef = useRef(null);
  const seen = useRef(new Set());
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (!['dispatching', 'running'].includes(phase) || !startedAt) return;
    const t = setInterval(() => setElapsed(Date.now() - startedAt), 500);
    return () => clearInterval(t);
  }, [phase, startedAt]);
  useEffect(() => {
    const el = termRef.current;
    if (el && autoScroll) { if (el.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); else el.scrollTop = el.scrollHeight; }
  }, [lines, autoScroll]);

  const selectedHotels = useMemo(() => HOTEL_IDS.filter(([id]) => hotels.includes(id)), [hotels]);
  const model = useMemo(() => progressModel({
    run, jobs, fbRun, phase, hotels: selectedHotels,
    periods: period === 'custom' ? [`${from} → ${to}`] : period.split(','),
  }), [run, jobs, fbRun, phase, selectedHotels, period, from, to]);

  if (!admin) return null;
  const busy = ['dispatching', 'running'].includes(phase);
  const isPartial = hotels.length < HOTEL_IDS.length || period !== 'MTD,YTD'
    || reports.length < REPORT_IDS.length;
  const log = text => setLines(cur => [...cur, { at: stamp(), text }]);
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
    const newTag = makeTag();
    let inputs;
    try { inputs = buildInputs({ hotels, period, from, to, reports, dryRun, tag: newTag }); }
    catch (e) { log('✗ ' + e.message); return; }
    if (demo) { log('Demo mode — sign in as admin to run a real pull.'); return; }
    if (!proxyUrl && !pat) { log('✗ No proxy or GitHub token available — check the Server proxy section below.'); return; }
    const dispatcher = proxyUrl
      ? createDispatcher({ proxyUrl, getIdToken: () => auth.currentUser.getIdToken() })
      : createDispatcher({ token: pat });
    setPhase('dispatching'); setLines([]); setRunUrl(''); setTag(newTag);
    setRun(null); setJobs([]); setFbRun(null); setElapsed(0);
    setStartedAt(Date.now()); seen.current = new Set();
    log(`▶ Dispatching TrustYou pull ${newTag}`);
    log(`  hotels: ${inputs.hotels} · periods: ${inputs.periods}${inputs.from ? ` ${inputs.from}→${inputs.to}` : ''}`);
    log(`  reports: ${inputs.reports} · dry_run: ${inputs.dry_run} · via ${proxyUrl ? 'Render proxy' : 'device token'}`);
    try {
      await dispatcher.dispatch(inputs);
      log('✓ Workflow dispatched. Waiting for GitHub run to appear…');
      setPhase('running');
      const t0 = Date.now();
      const poll = async () => {
        try {
          setLastCheck(stamp());
          const found = await dispatcher.findRun(newTag);
          let fb = null;
          try { const r = await dbUtils.getTrustYouRun(uid, newTag); if (r.success) fb = r.data; } catch { /* optional */ }
          if (fb) setFbRun(fb);
          if (found) {
            setRun(found); setRunUrl(found.html_url);
            const js = await dispatcher.jobs(found.id).catch(() => []);
            setJobs(js);
            for (const line of statusLines({ run: found, jobs: js, fbRun: fb }))
              if (!seen.current.has(line)) { seen.current.add(line); log(line); }
            if (isTerminal(found)) {
              clearInterval(timer.current);
              const ok = found.conclusion === 'success';
              setPhase(ok ? 'success' : 'failure');
              setElapsed(Date.now() - t0);
              log(ok ? '✓ Pull finished successfully.' + (dryRun ? ' Dry run — nothing published.' : ' Published to dashboard.')
                     : `✗ Pull failed (${found.conclusion}). Last good snapshot stays live.`);
              setHistory(saveHistoryEntry({ tag: newTag, at: new Date().toISOString(), conclusion: found.conclusion, url: found.html_url, dryRun }));
            }
          } else if (Date.now() - t0 > 120000) {
            clearInterval(timer.current); setPhase('failure');
            log('✗ Run not found after 2 min — check the workflow run-name/tag update is applied.');
          }
        } catch (e) { log('… status check: ' + e.message); }
      };
      poll();
      timer.current = setInterval(poll, 3000);
    } catch (e) {
      setPhase('failure'); log('✗ Dispatch failed: ' + e.message);
    }
  };

  const copyLog = async () => {
    try { await navigator.clipboard.writeText(lines.map(l => `[${l.at}] ${l.text}`).join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };

  return (
    <section className="panel trustyou-panel run-panel" aria-label="Pull from TrustYou">
      <div className="panel-heading"><h2>Pull from TrustYou</h2>
        <span className={'badge run-badge is-' + phase}>
          {busy && <span className="run-pulse" aria-hidden="true" />}{PHASE_LABEL[phase]}
        </span></div>
      <p className="section-note">Starts the cloud automation (GitHub Actions). Watch every step live below; results publish to this dashboard unless Dry run is on.</p>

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

      {isPartial && <p className="section-note" role="note">⚠ Partial selection: {dryRun
        ? 'dry run validates the partial pull only, nothing publishes.'
        : 'live publish merges these rows into the latest snapshot (matching hotel/period/source replaced, other rows kept). Custom-date pulls cannot merge — use dry run for those.'}</p>}
      <div className="trust-history-downloads">
        <button type="button" className={'button primary run-start' + (busy ? ' is-busy' : '')} disabled={busy} onClick={start}>
          {busy ? <><span className="run-spinner" aria-hidden="true" /> Pulling… {fmtDuration(elapsed)}</> : '▶ Start TrustYou pull'}
        </button>
        {runUrl && <a className="button secondary" href={runUrl} target="_blank" rel="noreferrer">Open GitHub run</a>}
        {lines.length > 0 && <button type="button" className="button secondary" onClick={copyLog}>{copied ? '✓ Copied' : 'Copy log'}</button>}
      </div>

      {(phase !== 'idle' || lines.length > 0) && (
        <div className={'run-live is-' + phase}>
          <div className="run-live-head">
            <span className="run-live-title">{tag || 'TrustYou pull'}{dryRun ? ' · dry run' : ' · live'}</span>
            <span className="run-live-meta">
              {model.runStatus && <span>GitHub: {model.runStatus}</span>}
              {model.fbPhase && <span>Phase: {model.fbPhase}</span>}
              <span>⏱ {fmtDuration(elapsed) || '0s'}</span>
              {lastCheck && busy && <span>checked {lastCheck}</span>}
            </span>
          </div>
          <div className="run-progress" role="progressbar" aria-valuenow={model.percent} aria-valuemin="0" aria-valuemax="100" aria-label="Pull progress">
            <div className="run-progress-fill" style={{ width: model.percent + '%' }} />
            <span className="run-progress-label">{model.percent}%{model.current ? ` · ${model.current}` : ''}</span>
          </div>
          <div className="run-chips" aria-label="Hotels and periods">
            {model.hotels.map(h => (
              <span key={h.id} className={'run-chip is-' + h.state} title={Object.entries(h.reports).map(([r, s]) => `${r}: ${s}`).join(', ')}>
                {h.state === 'done' ? '✓' : h.state === 'failed' ? '✗' : h.state === 'running' ? '◐' : '○'} {h.label}
              </span>))}
            {model.periods.map(p => <span key={p} className="run-chip is-period">{p}</span>)}
          </div>
          {model.steps.length > 0 && (
            <ol className="run-steps" aria-label="Workflow steps">
              {model.steps.map((s, i) => (
                <li key={i} className={'is-' + s.state}>
                  <span className="run-step-icon" aria-hidden="true">
                    {s.state === 'done' ? '✓' : s.state === 'failed' ? '✗' : s.state === 'skipped' ? '↷' : s.state === 'running' ? <span className="run-spinner small" /> : '○'}
                  </span>
                  <span className="run-step-name">{s.name}</span>
                  {s.duration && <span className="run-step-time">{s.duration}</span>}
                </li>))}
            </ol>)}
          {phase === 'success' && <div className="run-banner is-success" role="status">✓ Pull complete{dryRun ? ' — dry run, nothing published.' : ' — published to dashboard.'}</div>}
          {phase === 'failure' && <div className="run-banner is-failure" role="alert">✗ Pull failed — last good snapshot stays live. See log below.</div>}
        </div>)}

      <div className="run-terminal-wrap">
        <div className="run-terminal-bar">
          <span className="run-dots" aria-hidden="true"><i /><i /><i /></span>
          <span>trustyou — live log</span>
          <label className="run-autoscroll"><input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} /> auto-scroll</label>
        </div>
        <div className="run-terminal" ref={termRef} role="log" aria-live="polite" aria-label="Pull progress terminal">
          {lines.length ? lines.map((l, i) => (
            <div key={i} className={'term-line' + (l.text.includes('✗') ? ' term-err' : l.text.includes('✓') ? ' term-ok' : l.text.trimStart().startsWith('◐') ? ' term-run' : '')}>
              <span className="term-time">[{l.at}]</span> {l.text}
            </div>))
            : <div className="term-dim">Terminal ready. Press Start and progress will appear here live.</div>}
          <div className="term-prompt" aria-hidden="true">$ <span className={'term-cursor' + (busy ? ' is-live' : '')} /></div>
        </div>
      </div>

      <details className="run-pat" open={!proxyUrl}>
        <summary>Server proxy (Render) {proxyUrl === DEFAULT_PROXY_URL ? '(default — no token needed on this device)' : '(custom override set)'}</summary>
        <p className="section-note">Default proxy <strong>{DEFAULT_PROXY_URL}</strong> is already wired in — the GitHub token stays on the server and Start works on every PC/phone where you sign in as admin, with nothing to paste. Only set a URL here to override the default on this device.</p>
        <div className="run-pat-row">
          <input type="url" aria-label="Render proxy URL" placeholder={DEFAULT_PROXY_URL} value={proxyDraft} onChange={e => setProxyDraft(e.target.value)} autoComplete="off" />
          <button type="button" className="button secondary" disabled={!proxyDraft.trim()} onClick={async () => {
            try {
              const url = setProxyUrl(proxyDraft);
              await createDispatcher({ proxyUrl: url, getIdToken: () => auth.currentUser.getIdToken() }).verify();
              setProxy(url); setProxyDraft(''); setProxyMsg('Proxy verified — no GitHub token needed on this device.');
            } catch (e) { setProxyMsg(e.message); }
          }}>Verify &amp; save</button>
          {proxyUrl !== DEFAULT_PROXY_URL && <button type="button" className="button secondary" onClick={() => { setProxy(setProxyUrl('')); setProxyMsg('Override cleared — using the default Render proxy.'); }}>Use default</button>}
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
