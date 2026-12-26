import type { FuzzResult, RoundStep, SimulationParams, StrategyId } from './types';
import { STRATEGY_META } from './strategies';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildDeepSpaceReportHtml(opts: {
  ruleName: string;
  ruleSource: string;
  params: SimulationParams;
  fuzz: FuzzResult;
  s1: StrategyId;
  s2: StrategyId;
  rounds: RoundStep[];
  criticalDelta: number;
}): string {
  const { ruleName, ruleSource, params, fuzz, s1, s2, rounds, criticalDelta } = opts;
  const s1Meta = STRATEGY_META[s1];
  const s2Meta = STRATEGY_META[s2];
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const statusColor = fuzz.vulnerable ? '#BE123C' : '#047857';
  const statusBg = fuzz.vulnerable ? '#FFE4E6' : '#D1FAE5';
  const statusBorder = fuzz.vulnerable ? '#FDA4AF' : '#6EE7B7';
  const statusText = fuzz.vulnerable ? 'Exploitable — Counterexample Found' : 'IncentiveCompatible — Verified';

  // Phase portrait points from repeated game rounds
  const mapX = (u1: number) => 60 + (u1 / 5) * 320;
  const mapY = (u2: number) => 260 - (u2 / 5) * 200;

  const trajectoryPath = rounds
    .slice(0, 16)
    .map((r, i) => `${i === 0 ? 'M' : 'L'} ${mapX(r.u1).toFixed(1)} ${mapY(r.u2).toFixed(1)}`)
    .join(' ');

  const exploitCount = fuzz.minimalCounterexample.length;
  const exploitSvgWidth = Math.max(420, 76 + Math.max(0, exploitCount - 1) * 140 + 76);

  const exploitNodesSvg = (exploitCount > 0 ? fuzz.minimalCounterexample : [])
    .map((tx, idx) => {
      const x = 76 + idx * 140;
      const y = 94;
      return `
        <g transform="translate(${x}, ${y})">
          <rect x="-48" y="-26" width="96" height="52" rx="10" fill="#FFE4E6" stroke="#F43F5E" stroke-width="1.5"/>
          <text x="0" y="-4" text-anchor="middle" fill="#BE123C" font-family="monospace" font-size="11" font-weight="700">TX #${tx.id}</text>
          <text x="0" y="13" text-anchor="middle" fill="#0F172A" font-family="monospace" font-size="12" font-weight="700">$${tx.amount.toLocaleString()}</text>
          <text x="0" y="40" text-anchor="middle" fill="#526074" font-family="monospace" font-size="10">t=${tx.timestampMin}m</text>
        </g>
        ${idx < exploitCount - 1 ? `<line x1="${x + 50}" y1="${y}" x2="${x + 90}" y2="${y}" stroke="#F43F5E" stroke-width="1.5" stroke-dasharray="4 3"/>` : ''}
      `;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>NOMOS Paper &amp; Prism Report — ${escapeXml(ruleName)}</title>
  <style>
    body { margin: 0; padding: 36px; background: #F5F7FB; color: #0F172A; font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif; }
    .container { max-width: 960px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid rgba(15,23,42,0.12); padding-bottom: 18px; margin-bottom: 24px; }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; font-family: "JetBrains Mono", monospace; font-size: 11px; font-weight: 700; border: 1px solid ${statusBorder}; color: ${statusColor}; background: ${statusBg}; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 18px; }
    .card { background: #FFFFFF; border: 1px solid rgba(15,23,42,0.09); border-radius: 16px; padding: 18px; box-shadow: 0 4px 16px -4px rgba(15,23,42,0.06); }
    h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: -0.025em; color: #0F172A; overflow-wrap: anywhere; }
    h2 { margin: 0 0 12px; font-size: 11px; font-family: "JetBrains Mono", monospace; text-transform: uppercase; letter-spacing: 0.1em; color: #526074; }
    pre { margin: 0; background: #F0F4FA; padding: 14px; border-radius: 10px; border: 1px solid rgba(15,23,42,0.10); color: #0F172A; font-family: "JetBrains Mono", monospace; font-size: 12px; overflow-x: auto; line-height: 1.55; }
    .metric-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
    .metric { background: #FFFFFF; border: 1px solid rgba(15,23,42,0.09); border-radius: 12px; padding: 12px 14px; box-shadow: 0 2px 8px rgba(15,23,42,0.04); }
    .metric .label { font-size: 10px; font-family: "JetBrains Mono", monospace; color: #526074; letter-spacing: 0.04em; }
    .metric .val { font-size: 20px; font-family: "JetBrains Mono", monospace; font-weight: 700; margin-top: 4px; color: #B45309; }
    .footer { margin-top: 24px; font-size: 11px; font-family: "JetBrains Mono", monospace; color: #526074; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <div style="font-family:monospace;font-size:11px;letter-spacing:0.16em;color:#2563EB;font-weight:700;margin-bottom:6px;">NOMOS // PAPER &amp; PRISM LAB REPORT</div>
        <h1>${escapeXml(ruleName)}</h1>
        <div style="font-family:monospace;font-size:12px;color:#526074;">Generated ${escapeXml(timestamp)} • Matchup: ${escapeXml(s1Meta.name)} vs ${escapeXml(s2Meta.name)}</div>
      </div>
      <div class="badge">${escapeXml(statusText)}</div>
    </div>

    <div class="metric-row">
      <div class="metric"><div class="label">Discount factor δ</div><div class="val">${params.delta.toFixed(2)}</div></div>
      <div class="metric"><div class="label">Folk critical δ*</div><div class="val" style="color:${params.delta >= criticalDelta ? '#047857' : '#BE123C'}">${criticalDelta.toFixed(2)}</div></div>
      <div class="metric"><div class="label">Penalty multiplier</div><div class="val" style="color:#0F172A">${params.penalty.toFixed(1)}×</div></div>
      <div class="metric"><div class="label">Deviation gain</div><div class="val" style="color:${fuzz.deviationGain > 0 ? '#BE123C' : '#047857'}">$${fuzz.deviationGain.toLocaleString()}</div></div>
    </div>

    <div class="grid">
      <div class="card">
        <h2>Phase Portrait — Payoff Space (u₁, u₂)</h2>
        <svg viewBox="0 0 420 300" width="100%" style="background:#F8FAFC;border-radius:10px;border:1px solid rgba(15,23,42,0.08);">
          <defs>
            <linearGradient id="paretoGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#10B981" stop-opacity="0.95"/>
              <stop offset="100%" stop-color="#F59E0B" stop-opacity="0.85"/>
            </linearGradient>
          </defs>
          <!-- Grid -->
          ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${mapX(i)}" y1="60" x2="${mapX(i)}" y2="260" stroke="#E2E8F0" stroke-width="1"/><line x1="60" y1="${mapY(i)}" x2="380" y2="${mapY(i)}" stroke="#E2E8F0" stroke-width="1"/>`).join('')}
          <!-- Pareto Frontier -->
          <path d="M ${mapX(0)} ${mapY(5)} L ${mapX(3)} ${mapY(3)} L ${mapX(5)} ${mapY(0)}" fill="none" stroke="url(#paretoGrad)" stroke-width="3" stroke-dasharray="6 4"/>
          <text x="${mapX(3.12)}" y="${mapY(3.45)}" fill="#047857" font-family="monospace" font-size="10" font-weight="600">Pareto Frontier (3,3)</text>
          <!-- Strategy Trajectory -->
          <path d="${trajectoryPath}" fill="none" stroke="#2563EB" stroke-width="2.2" opacity="0.9"/>
          <!-- Nash Equilibrium -->
          <circle cx="${mapX(1)}" cy="${mapY(1)}" r="7" fill="#F59E0B" stroke="#FFFFFF" stroke-width="2"/>
          <text x="${mapX(1.22)}" y="${mapY(0.7)}" fill="#B45309" font-family="monospace" font-size="10" font-weight="600">Nash (1,1)</text>
          <!-- Cooperative Point -->
          <circle cx="${mapX(3)}" cy="${mapY(3)}" r="7" fill="#10B981" stroke="#FFFFFF" stroke-width="2"/>
          <text x="220" y="288" text-anchor="middle" fill="#526074" font-family="monospace" font-size="11">Player 1 Payoff u₁</text>
          <text x="20" y="160" text-anchor="middle" fill="#526074" font-family="monospace" font-size="11" transform="rotate(-90 20 160)">Player 2 Payoff u₂</text>
        </svg>
      </div>

      <div class="card">
        <h2>Exploit Tree / Verification Trace</h2>
        ${
          fuzz.vulnerable
            ? `<svg viewBox="0 0 ${exploitSvgWidth} 156" width="100%" style="background:#FFF1F2;border-radius:10px;border:1px solid #FECDD3;">
                 <text x="20" y="30" fill="#BE123C" font-family="monospace" font-size="11" font-weight="700">SHRUNK COUNTEREXAMPLE (${fuzz.minimalCounterexample.length} TXs)</text>
                 ${exploitNodesSvg}
               </svg>
               <p style="margin:10px 0 0;font-family:'JetBrains Mono',monospace;font-size:11px;color:#526074;line-height:1.5;overflow-wrap:anywhere;">${escapeXml(fuzz.summary)}</p>`
            : `<svg viewBox="0 0 420 190" width="100%" style="background:#ECFDF5;border-radius:10px;border:1px solid #A7F3D0;">
                 <circle cx="210" cy="86" r="42" fill="#D1FAE5" stroke="#10B981" stroke-width="2"/>
                 <text x="210" y="92" text-anchor="middle" fill="#047857" font-family="monospace" font-size="15" font-weight="700">PROOF OK</text>
                 <text x="210" y="156" text-anchor="middle" fill="#526074" font-family="monospace" font-size="11">${fuzz.iterations} adversarial trials • 0 profitable deviations</text>
               </svg>`
        }
        <h2 style="margin-top:16px;">.nomos Rule Source</h2>
        <pre>${escapeXml(ruleSource)}</pre>
      </div>
    </div>

    <div class="footer">NOMOS Deterministic Mechanism Observatory • Paper &amp; Prism Lab Export</div>
  </div>
</body>
</html>`;
}

export function downloadDeepSpaceReport(html: string, ruleName: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = ruleName.replace(/[^a-z0-9_-]/gi, '_').slice(0, 64);
  a.download = `nomos-report-${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
