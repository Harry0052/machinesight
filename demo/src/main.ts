import './style.css';
import { loadEngine, type Report } from './engine';
import { cssVar, fmtInt, fmtNum, h, mountShell, seriesColors } from './ui';

type Sample = { t: number; rpm: number; ok: boolean };
type Finding = { disp: string; t: number; machine: number; reference: number; delta: number };

const app = mountShell({
  title: 'MachineSight',
  pitch:
    'Compare a legacy machine RPM readout with an independent reference sensor, and flag disagreement only where the samples are comparable. The C engine runs in your browser as WebAssembly.',
  repo: 'Harry0052/machinesight',
  datasets: [
    {
      name: 'alspitz/esc_test (ESC32 readout + RCbenchmark RPM probe)',
      license: 'MIT',
      url: 'https://github.com/alspitz/esc_test',
    },
  ],
  notice:
    'Research software, not advice. A reported disagreement is not an equipment condition, a safe-to-operate decision or a shutdown instruction; unverified spans stay unverified.',
});

const parseCsv = (text: string): Sample[] =>
  text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => {
      const [t, rpm, q] = line.split(',');
      return { t: Number(t) / 1000, rpm: Number(rpm), ok: q?.trim() === 'ok' };
    });

const parseFindings = (text: string): Finding[] =>
  text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => {
      const c = line.split(',');
      return {
        disp: c[0] ?? '',
        t: Number(c[3] || c[4]) / 1000,
        machine: Number(c[7]),
        reference: Number(c[8]),
        delta: Number(c[9]),
      };
    });

const kv = (summary: string): ((key: string) => string) => {
  const map = new Map<string, string>();
  for (const l of summary.split('\n')) {
    if (l.includes('=') && !l.startsWith('interval=')) map.set(l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1));
  }
  return (key) => map.get(key) ?? '';
};

const setKey = (sidecar: string, key: string, value: string): string =>
  sidecar.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);

const getKey = (sidecar: string, key: string): string =>
  sidecar.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1] ?? '';

// ---- state ----
let engine: Awaited<ReturnType<typeof loadEngine>> | undefined;
let machineText = '';
let referenceText = '';
let baseSidecar = '';
let usingOwn = false;

// ---- controls ----
const num = (id: string, label: string, step = '1'): HTMLInputElement =>
  h('input', { id, type: 'number', step, min: '0', inputmode: 'decimal' });
const tol = num('tol', 'Tolerance');
const unc = num('unc', 'Reference uncertainty');
const rate = num('rate', 'Max reference rate');
const skew = num('skew', 'Allowed skew');
const offset = num('offset', 'Clock offset');
offset.removeAttribute('min');
const field = (label: string, input: HTMLInputElement): HTMLElement =>
  h('label', { for: input.id }, label, input);
const fileM = h('input', { type: 'file', id: 'fm', accept: '.csv,text/csv' });
const fileR = h('input', { type: 'file', id: 'fr', accept: '.csv,text/csv' });
const fileS = h('input', { type: 'file', id: 'fs', accept: '.txt,text/plain' });
const reset = h('button', { type: 'button', id: 'reset' }, 'Back to the real example');

const status = h('p', { class: 'callout', role: 'status', id: 'status' }, 'Loading engine…');
const stats = h('div', { class: 'stats', id: 'stats' });
const canvas = h('canvas', { id: 'chart', role: 'img', 'aria-label': 'Machine and reference RPM over time with unverified spans and disagreements marked' });
const tip = h('div', { class: 'muted', style: 'margin-top:8px', id: 'tip', 'aria-live': 'off' }, 'Hover the chart to read values.');
const legend = h('div', { class: 'legend', id: 'legend' });
const tbody = h('tbody');
const unverified = h('tbody');
const prov = h('p', { class: 'muted', id: 'prov' });

app.append(
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Settings'),
    h(
      'p',
      { class: 'sub' },
      'Real example: the ESC32 speed controller’s own RPM readout (the "legacy machine") against an RCbenchmark RPM probe on the same motor, binned to 100 ms. Change a rule and the engine re-runs.',
    ),
    h(
      'div',
      { class: 'controls' },
      field('Tolerance (RPM)', tol),
      field('Reference uncertainty (RPM)', unc),
      field('Max reference rate (RPM/s)', rate),
      field('Allowed skew (ms)', skew),
      field('Clock offset (ms)', offset),
    ),
    h(
      'details',
      { style: 'margin-top:14px' },
      h('summary', {}, 'Compare your own logs instead'),
      h(
        'p',
        { class: 'sub' },
        'Files stay in your browser. Format: header elapsed_ms,rpm,quality plus a key=value sidecar (see the README).',
      ),
      h(
        'div',
        { class: 'controls' },
        h('label', { for: 'fm' }, 'Machine CSV', fileM),
        h('label', { for: 'fr' }, 'Reference CSV', fileR),
        h('label', { for: 'fs' }, 'Sidecar', fileS),
        reset,
      ),
    ),
  ),
  h('section', { class: 'card' }, h('h2', {}, 'Result'), status, stats, prov),
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Both readings over time'),
    h('p', { class: 'sub' }, 'Grey bands: machine samples left unverified. Red markers: steady disagreements.'),
    legend,
    h('div', { class: 'chart' }, canvas),
    tip,
  ),
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Disagreement intervals'),
    h('p', { class: 'sub' }, 'Contiguous comparable samples whose difference exceeds tolerance plus reference uncertainty.'),
    h(
      'div',
      { class: 'table-scroll' },
      h(
        'table',
        { class: 'data', id: 'intervals' },
        h('thead', {}, h('tr', {}, ...['#', 'Start (s)', 'End (s)', 'Samples', 'Min |Δ| (RPM)', 'Max |Δ| (RPM)'].map((t, i) => h('th', { class: i ? 'num' : '' }, t)))),
        tbody,
      ),
    ),
  ),
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'What stays unverified'),
    h('p', { class: 'sub' }, 'These samples are counted separately and never contribute to agreement or disagreement.'),
    h(
      'div',
      { class: 'table-scroll' },
      h('table', { class: 'data', id: 'unverified' }, h('thead', {}, h('tr', {}, h('th', {}, 'Reason'), h('th', { class: 'num' }, 'Samples'))), unverified),
    ),
  ),
);

let machine: Sample[] = [];
let reference: Sample[] = [];
let findings: Finding[] = [];

function currentSidecar(): string {
  let s = baseSidecar;
  s = setKey(s, 'comparison_tolerance_rpm', tol.value || '0');
  s = setKey(s, 'reference_uncertainty_rpm', unc.value || '0');
  s = setKey(s, 'max_reference_rate_rpm_per_s', rate.value || '0');
  s = setKey(s, 'allowed_skew_ms', skew.value || '0');
  s = setKey(s, 'validated_time_offset_ms', offset.value || '0');
  return s;
}

function syncInputs(): void {
  tol.value = getKey(baseSidecar, 'comparison_tolerance_rpm');
  unc.value = getKey(baseSidecar, 'reference_uncertainty_rpm');
  rate.value = getKey(baseSidecar, 'max_reference_rate_rpm_per_s');
  skew.value = getKey(baseSidecar, 'allowed_skew_ms');
  offset.value = getKey(baseSidecar, 'validated_time_offset_ms');
}

function stat(label: string, value: string, note = ''): HTMLElement {
  return h('div', { class: 'stat' }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, value), note ? h('div', { class: 'note' }, note) : null);
}

function run(): void {
  if (!engine) return;
  const report: Report = engine(machineText, referenceText, currentSidecar());
  if (report.status !== 0) {
    status.className = 'callout';
    status.textContent = `Input rejected: ${report.error}`;
    stats.replaceChildren();
    tbody.replaceChildren();
    unverified.replaceChildren();
    findings = [];
    draw();
    return;
  }
  const s = kv(report.summary);
  machine = parseCsv(machineText);
  reference = parseCsv(referenceText);
  findings = parseFindings(report.findings);
  const okM = Number(s('ok_machine_rows'));
  const valid = Number(s('valid_steady_pairs'));
  status.className = 'callout';
  status.textContent = `Engine MachineSight ${report.version} (C17, WebAssembly): ${fmtInt(valid)} of ${fmtInt(okM)} machine samples were compared; ${fmtInt(Number(s('disagree_samples')))} disagree.`;
  stats.replaceChildren(
    stat('Valid-pair coverage', `${fmtNum((valid / Math.max(okM, 1)) * 100, 1)}%`, `${fmtInt(valid)} / ${fmtInt(okM)} ok machine rows`),
    stat('Disagreement intervals', fmtInt(Number(s('disagreement_intervals'))), `${fmtInt(Number(s('disagree_samples')))} samples`),
    stat('Agreeing pairs', fmtInt(Number(s('agree_pairs'))), `threshold ${s('threshold_rpm')} RPM`),
    stat('Unverified machine samples', fmtInt(Number(s('dynamic_unqualified_machine')) + Number(s('unmatched_machine')) + Number(s('missing_machine_rows')) + Number(s('invalid_machine_rows')))),
  );
  prov.textContent = `Clock alignment: ${s('clock_alignment_provenance')}. Calibration: ${s('calibration_status')}. Sources: ${s('machine_source_id')} vs ${s('reference_source_id')}.`;
  tbody.replaceChildren(
    ...(report.intervals.split('\n').slice(1).filter(Boolean).map((line) => {
      const c = line.split(',');
      return h('tr', {}, h('td', {}, c[0]), h('td', { class: 'num' }, fmtNum(Number(c[6]) / 1000, 1)), h('td', { class: 'num' }, fmtNum(Number(c[7]) / 1000, 1)), h('td', { class: 'num' }, c[1]), h('td', { class: 'num' }, fmtNum(Number(c[8]), 1)), h('td', { class: 'num' }, fmtNum(Number(c[9]), 1)));
    })),
  );
  if (!tbody.children.length) tbody.append(h('tr', {}, h('td', { colspan: 6 }, 'No comparable disagreement found.')));
  const rows: [string, string][] = [
    ['Dynamic (reference changing faster than the rate limit)', s('dynamic_unqualified_machine')],
    ['No reference sample inside the allowed skew', s('unmatched_machine')],
    ['Machine log marks the sample missing', s('missing_machine_rows')],
    ['Machine log marks the sample invalid', s('invalid_machine_rows')],
    ['Reference samples never paired', s('unmatched_reference')],
  ];
  unverified.replaceChildren(...rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { class: 'num' }, fmtInt(Number(v))))));
  draw();
}

// ---- chart ----
const pad = { l: 56, r: 12, t: 10, b: 30 };
function draw(): void {
  const cssW = canvas.parentElement?.clientWidth ?? 800;
  const cssH = Math.max(240, Math.min(360, cssW * 0.45)); // parent height follows
  const dpr = window.devicePixelRatio || 1;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  if (canvas.parentElement) canvas.parentElement.style.height = `${cssH}px`;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cssW, cssH);
  const [c1 = '#257de0', c2 = '#f47230'] = seriesColors();
  const text = cssVar('--text-2') || '#555';
  const all = [...machine.filter((p) => p.ok), ...reference.filter((p) => p.ok)];
  if (!all.length) return;
  const tMax = Math.max(...all.map((p) => p.t));
  const yMax = Math.ceil(Math.max(...all.map((p) => p.rpm)) / 2000) * 2000;
  const X = (t: number): number => pad.l + (t / tMax) * (cssW - pad.l - pad.r);
  const Y = (v: number): number => cssH - pad.b - (v / yMax) * (cssH - pad.t - pad.b);
  g.font = '12px system-ui, sans-serif';
  g.fillStyle = text;
  g.strokeStyle = cssVar('--grid');
  g.lineWidth = 1;
  for (let v = 0; v <= yMax; v += 4000) {
    g.beginPath(); g.moveTo(pad.l, Y(v)); g.lineTo(cssW - pad.r, Y(v)); g.stroke();
    g.textAlign = 'right'; g.fillText(fmtInt(v), pad.l - 6, Y(v) + 4);
  }
  g.textAlign = 'center';
  for (let t = 0; t <= tMax; t += 20) g.fillText(`${t}`, X(t), cssH - 12);
  g.fillText('seconds', cssW / 2, cssH - 1);
  g.save(); g.translate(12, cssH / 2); g.rotate(-Math.PI / 2); g.fillText('RPM', 0, 0); g.restore();
  // unverified bands
  g.fillStyle = cssVar('--axis'); g.globalAlpha = 0.35;
  for (const f of findings) {
    if (f.disp === 'dynamic_unqualified' || f.disp === 'unmatched_machine' || f.disp === 'missing_machine' || f.disp === 'invalid_machine') {
      g.fillRect(X(f.t), pad.t, Math.max(1.5, X(f.t + 0.1) - X(f.t)), cssH - pad.t - pad.b);
    }
  }
  g.globalAlpha = 1;
  const line = (s: Sample[], color: string): void => {
    g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath();
    let pen = false;
    for (const p of s) {
      if (!p.ok) { pen = false; continue; }
      if (pen) g.lineTo(X(p.t), Y(p.rpm)); else { g.moveTo(X(p.t), Y(p.rpm)); pen = true; }
    }
    g.stroke();
  };
  line(reference, c1);
  line(machine, c2);
  g.fillStyle = cssVar('--critical');
  for (const f of findings) {
    if (f.disp === 'disagree') { g.beginPath(); g.arc(X(f.t), Y(f.machine), 4, 0, Math.PI * 2); g.fill(); }
  }
  legend.replaceChildren(
    ...[['Reference (RCbenchmark probe)', c1], ['Machine readout (ESC32)', c2], ['Disagreement', cssVar('--critical')], ['Unverified', cssVar('--axis')]].map(([n, c]) =>
      h('span', {}, h('i', { class: 'swatch', style: `background:${c}` }), n),
    ),
  );
}

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const tMax = Math.max(...machine.map((p) => p.t), ...reference.map((p) => p.t), 1);
  const t = ((e.clientX - rect.left - pad.l) / (rect.width - pad.l - pad.r)) * tMax;
  const near = (s: Sample[]): Sample | undefined => s.reduce<Sample | undefined>((b, p) => (!b || Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), undefined);
  const m = near(machine), r = near(reference);
  const f = findings.reduce<Finding | undefined>((b, p) => (!b || Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), undefined);
  if (m && r) tip.textContent = `t = ${fmtNum(m.t, 1)} s · machine ${m.ok ? fmtNum(m.rpm, 0) : 'unavailable'} RPM · reference ${r.ok ? fmtNum(r.rpm, 0) : 'unavailable'} RPM · ${f ? f.disp.replace(/_/g, ' ') : ''}`;
});
window.addEventListener('resize', draw);
window.addEventListener('themechange', draw);

// ---- wiring ----
async function loadReal(): Promise<void> {
  const get = async (n: string): Promise<string> => {
    const r = await fetch(`./data/${n}`);
    if (!r.ok) throw new Error(`Could not load data/${n}`);
    return r.text();
  };
  [machineText, referenceText, baseSidecar] = await Promise.all([get('machine.csv'), get('reference.csv'), get('sidecar.txt')]);
  usingOwn = false;
  syncInputs();
}
for (const el of [tol, unc, rate, skew, offset]) el.addEventListener('input', () => engine !== undefined && run());
const readFile = (input: HTMLInputElement): Promise<string> => input.files?.[0]?.text() ?? Promise.resolve('');
for (const el of [fileM, fileR, fileS]) {
  el.addEventListener('change', async () => {
    const [m, r, s] = await Promise.all([readFile(fileM), readFile(fileR), readFile(fileS)]);
    if (m && r && s) {
      machineText = m; referenceText = r; baseSidecar = s; usingOwn = true;
      syncInputs(); run();
    } else {
      status.textContent = 'Choose all three files (machine CSV, reference CSV, sidecar) to run your own comparison.';
    }
  });
}
reset.addEventListener('click', async () => {
  await loadReal();
  fileM.value = ''; fileR.value = ''; fileS.value = '';
  run();
});

(async () => {
  try {
    engine = await loadEngine();
    await loadReal();
    run();
    void usingOwn;
  } catch (e) {
    status.textContent = `Could not start: ${String(e)}`;
  }
})();
