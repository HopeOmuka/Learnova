import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { InfoHint } from '../../components/InfoHint';

function pct(value: number | undefined, digits = 1) {
  return `${((value ?? 0) * 100).toFixed(digits)}%`;
}

function pValue(value: number | undefined) {
  if (value === undefined) return '—';
  if (value < 0.001) return '< 0.001';
  return value.toFixed(3);
}

/** "p = 0.337" or "p < 0.001" for the summary cards. */
function pLabel(value: number | undefined) {
  if (value === undefined) return 'p = —';
  return value < 0.001 ? 'p < 0.001' : `p = ${value.toFixed(3)}`;
}

function download(name: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function TeacherEvaluation() {
  const q = useQuery({
    queryKey: ['engine-evaluation'],
    queryFn: api.evaluation as () => Promise<any>,
    staleTime: 5 * 60 * 1000,
  });
  // Expensive analyses are generated offline by `npm run evaluate`; the page
  // simply shows them when they exist.
  const deep = useQuery({
    queryKey: ['engine-evaluation-deep'],
    queryFn: api.deepEvaluation as () => Promise<any>,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  if (q.isLoading) {
    return <div className="loading-screen"><div className="spinner" /> Running the evaluation suite…</div>;
  }
  if (q.error || !q.data) {
    return (
      <div className="panel-card">
        Could not run the evaluation.
        <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button>
      </div>
    );
  }

  const suite = q.data;
  const comparison = suite.comparison ?? [];
  const byKey = (key: string) => comparison.find((c: any) => c.key === key);
  const onTime = byKey('onTimeRate');
  const blocked = byKey('blockedFirstRecommendation');
  const tardiness = byKey('weightedTardinessHours');
  const latency = byKey('latencyMs');
  const maxLatency = Math.max(1, ...suite.results.map((r: any) => r.learnova.latencyMs));

  return (
    <>
      <section className="page-intro">
        <div>
          <h1>Engine evaluation</h1>
          <p className="muted">
            A reproducible comparison of Learnova&apos;s priority rule against earliest-deadline-first (EDF)
            on the same workload, availability and scheduler. Synthetic test data, not a claim about real grades.
          </p>
        </div>
        <div className="button-row">
          <button
            className="ghost-btn"
            onClick={() => download('learnova-evaluation.json', JSON.stringify(suite, null, 2))}
          >
            Export JSON
          </button>
          <button className="primary-btn" onClick={() => q.refetch()}>Run again</button>
        </div>
      </section>

      <section className="stats-grid stagger">
        <div className="stat-card">
          <span className="stat-icon teal"><i className="bi bi-check2-circle" /></span>
          <div className="stat-label">On-time work<InfoHint tip="Share of tasks fully scheduled before their own deadline, averaged over all runs. The p-value says whether the gap could easily be chance." /></div>
          <div className="stat-value">{pct(onTime?.learnovaMean)}</div>
          <div className="stat-sub">EDF {pct(onTime?.edfMean)} · {pLabel(onTime?.pValue)}</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><i className="bi bi-play-circle" /></span>
          <div className="stat-label">Startable first pick<InfoHint tip="Share of runs where the top recommendation had no unfinished prerequisite. 100% means the student can always start the first task." /></div>
          <div className="stat-value">{pct(1 - (blocked?.learnovaMean ?? 0))}</div>
          <div className="stat-sub">EDF {pct(1 - (blocked?.edfMean ?? 0))} · {pLabel(blocked?.pValue)}</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon amber"><i className="bi bi-hourglass-split" /></span>
          <div className="stat-label">Tardiness<InfoHint tip="Average hours late per run, counting unscheduled work at its remaining hours. Lower is better." /></div>
          <div className="stat-value">{(tardiness?.learnovaMean ?? 0).toFixed(1)}h</div>
          <div className="stat-sub">EDF {(tardiness?.edfMean ?? 0).toFixed(1)}h per run</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon violet"><i className="bi bi-speedometer2" /></span>
          <div className="stat-label">Analysis time<InfoHint tip="Measured in-process on this computer. Use it for the order of magnitude and compare the two rules, not the absolute value." /></div>
          <div className="stat-value">{(latency?.learnovaMean ?? 0).toFixed(1)} ms</div>
          <div className="stat-sub">EDF {(latency?.edfMean ?? 0).toFixed(1)} ms per run</div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-table" /> What the comparison measures</h2>
          <span className="muted">{suite.aggregate?.replications ?? 0} randomised runs + 6 fixed scenarios</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>Learnova</th>
                <th>EDF</th>
                <th>Difference</th>
                <th>p-value</th>
                <th>Better</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((c: any) => (
                <tr key={c.key}>
                  <td><strong>{c.label}</strong></td>
                  <td>{c.learnovaMean}</td>
                  <td>{c.edfMean}</td>
                  <td>{c.difference > 0 ? '+' : ''}{c.difference}</td>
                  <td>{pValue(c.pValue)}{c.significant ? ' *' : ''}</td>
                  <td>
                    <span className={`risk ${c.better === 'learnova' ? 'risk-low' : c.better === 'edf' ? 'risk-high' : 'risk-medium'}`}>
                      {c.better === 'tie' ? 'Tie' : c.better === 'learnova' ? 'Learnova' : 'EDF'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          * p &lt; 0.05 from a two-tailed paired t-test across runs. Every run uses the same scheduler and
          availability; only the priority rule changes.
        </p>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-bar-chart" /> Fixed scenarios</h2>
          <span className="muted">Clearly defined workloads, including a deliberate dependency trap</span>
        </div>
        <div className="bar-chart">
          {suite.results.map((r: any) => (
            <div key={r.scenario.id} className="bar-row">
              <div className="bar-label">
                <strong>{r.scenario.name}</strong>
                <span className="muted small">{r.scenario.description}</span>
              </div>
              <div className="bar-track">
                <div className="bar bar-learnova" style={{ width: `${r.learnova.onTimeRate * 100}%` }}>
                  <span>{pct(r.learnova.onTimeRate, 0)}</span>
                </div>
              </div>
              <div className="bar-track">
                <div className="bar bar-edf" style={{ width: `${r.edf.onTimeRate * 100}%` }}>
                  <span>{pct(r.edf.onTimeRate, 0)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="matrix-legend">
          <span><i className="swatch bar-learnova" /> Learnova</span>
          <span><i className="swatch bar-edf" /> EDF</span>
        </div>
      </section>

      {suite.sensitivity?.length > 0 && (
        <section className="panel-grid">
          <div className="panel-card">
            <div className="panel-head"><h2><i className="bi bi-sliders" /> Weight sensitivity</h2><span className="muted">Congested workloads</span></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Profile</th><th>On-time</th><th>Startable first</th><th>Tardiness</th></tr></thead>
                <tbody>
                  {suite.sensitivity.map((row: any) => (
                    <tr key={row.profile}>
                      <td><strong>{row.profile}</strong></td>
                      <td>{pct(row.onTimeRate)}</td>
                      <td>{pct(1 - row.blockedRate)}</td>
                      <td>{row.tardiness}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2><i className="bi bi-speedometer2" /> Scalability</h2><span className="muted">Median analysis time</span></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Tasks</th><th>Learnova</th><th>EDF</th></tr></thead>
                <tbody>
                  {suite.scalability.map((row: any) => (
                    <tr key={row.tasks}>
                      <td><strong>{row.tasks}</strong></td>
                      <td>{row.learnovaMs} ms</td>
                      <td>{row.edfMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {deep.data && (
        <section className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-arrow-repeat" /> Closed-loop term simulation</h2>
            <span className="muted">A student who reacts to the plan, across a whole term</span>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            The one-shot benchmark measures a single decision. Here a simulated student studies all term:
            assignments arrive with prerequisite chains, real effort overruns the estimate, some evenings
            are lost, and the top recommendation is followed only most of the time. Each row pools three
            term seeds and twelve students; the blocked-pick cost is the time lost when the first
            recommendation cannot be started, so three values are shown.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Blocked-pick cost</th>
                  <th>Learnova on-time</th>
                  <th>EDF on-time</th>
                  <th>p</th>
                  <th>Blocked recs (Learnova / EDF)</th>
                  <th>p</th>
                </tr>
              </thead>
              <tbody>
                {deep.data.closedLoop.map((run: any) => (
                  <tr key={run.blockedCostMinutes}>
                    <td><strong>{run.blockedCostMinutes} min</strong></td>
                    <td>{pct(run.onTimeLearnova)}</td>
                    <td>{pct(run.onTimeEdf)}</td>
                    <td>{pValue(run.pOnTime)}</td>
                    <td>{pct(run.blockedLearnova)} / {pct(run.blockedEdf)}</td>
                    <td>{pValue(run.pBlocked)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            Read it honestly: at zero cost the deadline-only rule is slightly better on raw punctuality; the
            difference disappears as the cost of a blocked recommendation rises. Learnova never recommends
            blocked work in any run.
          </p>
        </section>
      )}

      {deep.data && (
        <section className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-bullseye" /> Uncertainty calibration</h2>
            <span className="muted">Are the confidence numbers honest when reality is harsher?</span>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            On-time probabilities are forecast with the default noise model, then scored against outcomes
            generated with much heavier overruns and more lost evenings. A good score therefore means the
            confidence survives a wrong model, not that the model is perfect.
          </p>
          <div className="calibration-grid">
            <div className="stat-card">
              <div className="stat-label">Brier score</div>
              <div className="stat-value">{deep.data.calibration.brier}</div>
              <div className="stat-sub">lower is better · {deep.data.calibration.predictions} forecasts</div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Forecast bin</th><th>Predicted</th><th>Observed</th><th>Count</th></tr></thead>
                <tbody>
                  {deep.data.calibration.bins.filter((bin: any) => bin.count > 0).map((bin: any) => (
                    <tr key={`${bin.lower}-${bin.upper}`}>
                      <td>{Math.round(bin.lower * 100)}-{Math.round(bin.upper * 100)}%</td>
                      <td>{pct(bin.predicted)}</td>
                      <td>{pct(bin.observed)}</td>
                      <td>{bin.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-exclamation-circle" /> Limitations</h2></div>
        <ul className="plain-list">
          {suite.notes.map((note: string) => <li key={note}>{note}</li>)}
          <li>
            The EDF baseline deliberately ignores workload, prerequisites and bottlenecks. It is a fair
            representation of a deadline-only list, not a straw man with a broken scheduler.
          </li>
          <li>
            Latency is measured in-process on one desktop computer, so it shows the order of magnitude,
            not performance on every device.
          </li>
        </ul>
      </section>
    </>
  );
}
