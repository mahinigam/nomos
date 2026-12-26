import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { STRATEGY_LIST, STRATEGY_META, infiniteNormalizedPayoff } from '../core/strategies';
import type { RoundStep, StrategyId, StrategyMeta } from '../core/types';

interface MealyArenaProps {
  s1: StrategyId;
  s2: StrategyId;
  onChangeS1: (id: StrategyId) => void;
  onChangeS2: (id: StrategyId) => void;
  rounds: RoundStep[];
  delta: number;
  criticalDelta: number;
}

function StateMachineDiagram({
  meta,
  activeState,
  nextState,
  lastTransitionInput,
  playerLabel,
  playerAccent,
  playerSoftBg
}: {
  meta: StrategyMeta;
  activeState: string;
  nextState?: string;
  lastTransitionInput: 'C' | 'D';
  playerLabel: string;
  playerAccent: string;
  playerSoftBg: string;
}) {
  return (
    <div className="studio-card rounded-2xl p-3.5">
      <div className="mb-2 flex items-center justify-between font-mono text-[10px]">
        <span className="font-semibold uppercase tracking-[0.12em] text-[#526074]">{playerLabel}</span>
        <span
          className="rounded-full px-2 py-0.5 font-semibold"
          style={{ color: playerAccent, backgroundColor: playerSoftBg }}
        >
          {meta.name}
        </span>
      </div>
      <svg viewBox="0 0 300 172" className="h-[158px] w-full rounded-xl border border-slate-900/6 bg-[#F8FAFC]">
        <defs>
          <marker id={`arrow-${meta.id}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#94A3B8" />
          </marker>
          <marker id={`arrow-active-${meta.id}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill={playerAccent} />
          </marker>
        </defs>

        {/* Layer 1: Transition Curves */}
        {meta.transitions.map((tr, i) => {
          const from = meta.states.find((s) => s.id === tr.from);
          const to = meta.states.find((s) => s.id === tr.to);
          if (!from || !to) return null;
          const isSelf = from.id === to.id;
          const isActive =
            tr.from === activeState &&
            tr.onInput === lastTransitionInput &&
            (!nextState || tr.to === nextState);
          const stroke = isActive ? playerAccent : '#CBD5E1';

          if (isSelf) {
            const loopY = from.y - 54;
            const offsetX = tr.onInput === 'C' ? -24 : 24;
            return (
              <path
                key={`curve-${i}`}
                d={`M ${from.x - 11} ${from.y - 24} Q ${from.x + offsetX * 1.45} ${loopY} ${from.x + 11} ${from.y - 24}`}
                fill="none"
                stroke={stroke}
                strokeWidth={isActive ? 2.4 : 1.5}
                markerEnd={`url(#${isActive ? 'arrow-active-' : 'arrow-'}${meta.id})`}
              />
            );
          }

          const isTri = meta.states.length >= 3;
          const curveOffset = isTri
            ? from.y === to.y
              ? from.x < to.x
                ? 44
                : 24
              : from.x < to.x
                ? -28
                : 20
            : tr.from < tr.to
              ? -36
              : 36;
          const mx = (from.x + to.x) / 2;
          const my = (from.y + to.y) / 2 + curveOffset;
          return (
            <path
              key={`curve-${i}`}
              d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
              fill="none"
              stroke={stroke}
              strokeWidth={isActive ? 2.4 : 1.5}
              markerEnd={`url(#${isActive ? 'arrow-active-' : 'arrow-'}${meta.id})`}
            />
          );
        })}

        {/* Layer 2: State Circles */}
        {meta.states.map((st) => {
          const active = st.id === activeState;
          return (
            <g key={st.id} transform={`translate(${st.x}, ${st.y})`}>
              {active && (
                <circle
                  r="31"
                  fill="none"
                  stroke={playerAccent}
                  strokeWidth="1.6"
                  opacity="0.32"
                />
              )}
              <circle
                r="25"
                fill={active ? playerSoftBg : '#FFFFFF'}
                stroke={active ? playerAccent : '#CBD5E1'}
                strokeWidth={active ? 2.4 : 1.5}
              />
              <text
                y="-3"
                textAnchor="middle"
                fill={active ? '#0F172A' : '#334155'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
                fontWeight="700"
              >
                {st.label}
              </text>
              <text
                y="11"
                textAnchor="middle"
                fill={st.action === 'C' ? '#047857' : '#BE123C'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="700"
              >
                out: {st.action}
              </text>
            </g>
          );
        })}

        {/* Layer 3: Edge Label Pills (always rendered above nodes so never occluded) */}
        {meta.transitions.map((tr, i) => {
          const from = meta.states.find((s) => s.id === tr.from);
          const to = meta.states.find((s) => s.id === tr.to);
          if (!from || !to) return null;
          const isSelf = from.id === to.id;
          const isActive =
            tr.from === activeState &&
            tr.onInput === lastTransitionInput &&
            (!nextState || tr.to === nextState);

          let labelX: number;
          let labelY: number;

          if (isSelf) {
            labelX = from.x + (tr.onInput === 'C' ? -30 : 30);
            labelY = from.y - 51;
          } else {
            const isTri = meta.states.length >= 3;
            const curveOffset = isTri
              ? from.y === to.y
                ? from.x < to.x
                  ? 44
                  : 24
                : from.x < to.x
                  ? -28
                  : 20
              : tr.from < tr.to
                ? -36
                : 36;
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2 + curveOffset;
            if (isTri && from.y === to.y) {
              // Bottom horizontal pair (MaskC <-> Evasive)
              labelX = from.x < to.x ? mx : mx;
              labelY = from.x < to.x ? my + 4 : my - 10;
            } else if (isTri) {
              // Diagonal edges around ProbeD: nudge cleanly outside circles
              const leftSide = mx < 150;
              labelX = leftSide ? mx - 12 : mx + 12;
              labelY = curveOffset < 0 ? my - 6 : my - 10;
            } else {
              labelX = mx;
              labelY = my + (curveOffset < 0 ? -9 : 10);
            }
          }

          return (
            <g key={`label-${i}`}>
              <rect
                x={labelX - 18}
                y={labelY - 7.5}
                width="36"
                height="13.5"
                rx="6.75"
                fill="#FFFFFF"
                stroke={isActive ? playerAccent : '#E2E8F0'}
                strokeWidth="1"
              />
              <text
                x={labelX}
                y={labelY + 2}
                textAnchor="middle"
                fill={isActive ? playerAccent : '#526074'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
                fontWeight={isActive ? '700' : '500'}
              >
                {tr.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MealyArena({
  s1,
  s2,
  onChangeS1,
  onChangeS2,
  rounds,
  delta,
  criticalDelta
}: MealyArenaProps) {
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    setCursor(0);
  }, [s1, s2]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setCursor((c) => (c + 1) % rounds.length);
    }, 850);
    return () => window.clearInterval(id);
  }, [playing, rounds.length]);

  const currentRound = rounds[cursor] ?? rounds[0];
  const m1 = STRATEGY_META[s1];
  const m2 = STRATEGY_META[s2];
  const [norm1, norm2] = infiniteNormalizedPayoff(rounds, delta);
  const folkHolds = delta >= criticalDelta;

  const p1Color = '#2563EB';
  const p1Soft = '#DBEAFE';
  const p2Color = '#7C3AED';
  const p2Soft = '#EDE9FE';

  // Discounted payoff SVG chart
  const maxCum = Math.max(10, ...rounds.map((r) => Math.max(r.cum1, r.cum2)));
  const chartW = 540;
  const chartH = 156;
  const px = (i: number) => 38 + (i / Math.max(1, rounds.length - 1)) * (chartW - 56);
  const py = (v: number) => chartH - 22 - (v / maxCum) * (chartH - 38);

  const path1 = rounds.map((r, i) => `${i === 0 ? 'M' : 'L'} ${px(i).toFixed(1)} ${py(r.cum1).toFixed(1)}`).join(' ');
  const path2 = rounds.map((r, i) => `${i === 0 ? 'M' : 'L'} ${px(i).toFixed(1)} ${py(r.cum2).toFixed(1)}`).join(' ');

  return (
    <div className="studio-dot-grid h-full w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pb-24 pt-28 sm:pb-20 sm:pt-20">
        {/* Top Controls: Strategy Matchup & Playback */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#1D4ED8]">
              <span>P1</span>
              <select
                value={s1}
                onChange={(e) => onChangeS1(e.target.value as StrategyId)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB]"
              >
                {STRATEGY_LIST.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="font-mono text-[11px] font-semibold text-[#526074]">vs</span>
            <label className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#7C3AED]">
              <span>P2</span>
              <select
                value={s2}
                onChange={(e) => onChangeS2(e.target.value as StrategyId)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] outline-none focus:border-[#7C3AED]"
              >
                {STRATEGY_LIST.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="tactile-btn flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(37,99,235,0.25)] hover:bg-[#1D4ED8]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                setCursor((c) => (c + 1) % rounds.length);
              }}
              className="tactile-btn cursor-pointer rounded-lg border border-slate-900/12 bg-white p-1.5 text-[#334155] hover:bg-[#ECF1F8]"
              title="Step next round"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setCursor(0)}
              className="tactile-btn cursor-pointer rounded-lg border border-slate-900/12 bg-white p-1.5 text-[#334155] hover:bg-[#ECF1F8]"
              title="Reset round cursor"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <div className="ml-1 rounded-lg border border-slate-900/10 bg-[#ECF1F8] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0F172A] tabular-nums">
              t = {currentRound.round}/{rounds.length}
            </div>
          </div>
        </div>

        {/* State Machine Diagrams */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <StateMachineDiagram
            meta={m1}
            activeState={currentRound.s1State}
            nextState={currentRound.s1NextState}
            lastTransitionInput={currentRound.a2}
            playerLabel="Player 1 Mealy Machine"
            playerAccent={p1Color}
            playerSoftBg={p1Soft}
          />
          <StateMachineDiagram
            meta={m2}
            activeState={currentRound.s2State}
            nextState={currentRound.s2NextState}
            lastTransitionInput={currentRound.a1}
            playerLabel="Player 2 Mealy Machine"
            playerAccent={p2Color}
            playerSoftBg={p2Soft}
          />
        </div>

        {/* Round-by-Round Move Tape */}
        <div className="studio-card rounded-2xl p-3.5">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
            <span>Move Tape (Coinductive Stream)</span>
            <span className="normal-case font-medium tracking-normal">Click any round to inspect state</span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {rounds.map((r, idx) => {
              const active = idx === cursor;
              return (
                <button
                  key={r.round}
                  onClick={() => {
                    setPlaying(false);
                    setCursor(idx);
                  }}
                  className={`tactile-btn flex min-w-[42px] cursor-pointer flex-col items-center gap-0.5 rounded-lg border px-1.5 py-1.5 font-mono text-[10px] tabular-nums ${
                    active
                      ? 'border-[#2563EB] bg-[#DBEAFE] text-[#0F172A]'
                      : 'border-slate-900/8 bg-[#F8FAFC] text-[#526074] hover:border-slate-900/20'
                  }`}
                >
                  <span className="text-[9px] text-[#526074]">r{r.round}</span>
                  <span className={r.a1 === 'C' ? 'font-bold text-[#047857]' : 'font-bold text-[#BE123C]'}>
                    {r.a1}
                  </span>
                  <span className={r.a2 === 'C' ? 'font-bold text-[#047857]' : 'font-bold text-[#BE123C]'}>
                    {r.a2}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Split: Discounted Payoff Chart + Folk Theorem Indicator */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="studio-card rounded-2xl p-4 lg:col-span-8">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[10px] text-[#526074]">
                <span className="font-semibold uppercase tracking-[0.12em]">Infinite-Horizon Discounted Payoff</span>{' '}
                <span className="font-semibold text-[#0F172A]">(∑ δᵗ uᵢ(aₜ))</span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] font-semibold tabular-nums">
                <span style={{ color: p1Color }}>
                  ● {m1.shortName}: {currentRound.cum1.toFixed(2)}
                </span>
                <span style={{ color: p2Color }}>
                  ● {m2.shortName}: {currentRound.cum2.toFixed(2)}
                </span>
              </div>
            </div>

            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full rounded-xl border border-slate-900/8 bg-[#F8FAFC]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const y = py(f * maxCum);
                return (
                  <g key={f}>
                    <line x1="38" y1={y} x2={chartW - 18} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text x="32" y={y + 3} textAnchor="end" fill="#526074" fontSize="9" fontFamily="monospace">
                      {(f * maxCum).toFixed(0)}
                    </text>
                  </g>
                );
              })}
              <path d={path1} fill="none" stroke={p1Color} strokeWidth="2.6" />
              <path d={path2} fill="none" stroke={p2Color} strokeWidth="2.4" strokeDasharray="5 3" />
              <line
                x1={px(cursor)}
                y1="14"
                x2={px(cursor)}
                y2={chartH - 22}
                stroke="#F59E0B"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <circle cx={px(cursor)} cy={py(currentRound.cum1)} r="4.5" fill={p1Color} stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx={px(cursor)} cy={py(currentRound.cum2)} r="4.5" fill={p2Color} stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>
          </div>

          {/* Folk Theorem Critical δ* */}
          <div className="studio-card flex flex-col justify-between gap-3 rounded-2xl p-4 lg:col-span-4">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
                Folk Theorem Stability
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-bold text-[#B45309]">δ = {delta.toFixed(2)}</span>
                <span className="text-xs font-medium text-[#526074]">vs δ* = {criticalDelta.toFixed(2)}</span>
              </div>
              <div
                className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                  folkHolds
                    ? 'bg-[#D1FAE5] text-[#047857]'
                    : 'bg-[#FFE4E6] text-[#BE123C]'
                }`}
              >
                {folkHolds ? 'Cooperation sustainable' : 'Defection dominates'}
              </div>
            </div>

            {/* Critical threshold bar */}
            <div>
              <div className="relative mb-1 h-4 font-mono text-[9px]">
                <span
                  className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-semibold text-[#B45309] tabular-nums"
                  style={{ left: `${Math.min(88, Math.max(12, criticalDelta * 100))}%` }}
                >
                  δ*={criticalDelta.toFixed(2)}
                </span>
              </div>
              <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#ECF1F8]">
                <div
                  className="absolute inset-y-0 left-0 bg-[#FDA4AF]"
                  style={{ width: `${criticalDelta * 100}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-[#6EE7B7]"
                  style={{ width: `${(1 - criticalDelta) * 100}%` }}
                />
                <div
                  className="absolute inset-y-0 w-1 bg-[#F59E0B]"
                  style={{ left: `${criticalDelta * 100}%` }}
                  title={`Critical δ* = ${criticalDelta.toFixed(2)}`}
                />
                <div
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0F172A] shadow"
                  style={{ left: `${delta * 100}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] text-[#526074]">
                <span>0.0 (Short)</span>
                <span>1.0 (Patient)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-900/10 pt-2.5 font-mono text-[11px] tabular-nums">
              <div>
                <div className="text-[9px] font-medium text-[#526074]">
                  <span className="uppercase">Norm.</span> (1-δ)V₁
                </div>
                <div className="font-bold text-[#0F172A]">{norm1.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-[9px] font-medium text-[#526074]">
                  <span className="uppercase">Norm.</span> (1-δ)V₂
                </div>
                <div className="font-bold text-[#0F172A]">{norm2.toFixed(2)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
