import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, ShieldCheck, Sparkles, Wand2, Zap } from 'lucide-react';
import { RULE_PRESETS, highlightNomosLine } from '../core/nomosDsl';
import type { FuzzResult, ParseResult, PresetDefinition } from '../core/types';

interface RuleStudioProps {
  presetId: string;
  onSelectPreset: (preset: PresetDefinition) => void;
  ruleSource: string;
  onChangeRuleSource: (source: string) => void;
  parseResult: ParseResult;
  fuzzResult: FuzzResult;
  isFixed: boolean;
  onToggleFix: () => void;
  onLaunchFuzzer: () => void;
  fuzzRunning: boolean;
  activeShrinkIdx: number;
  onSetShrinkIdx: (idx: number) => void;
  structuringThreshold: number;
}

export function RuleStudio({
  presetId,
  onSelectPreset,
  ruleSource,
  onChangeRuleSource,
  parseResult,
  fuzzResult,
  isFixed,
  onToggleFix,
  onLaunchFuzzer,
  fuzzRunning,
  activeShrinkIdx,
  onSetShrinkIdx,
  structuringThreshold
}: RuleStudioProps) {
  const [pulsePhase, setPulsePhase] = useState(0);

  useEffect(() => {
    if (!fuzzRunning) return;
    const id = window.setInterval(() => setPulsePhase((p) => (p + 1) % 3), 260);
    return () => window.clearInterval(id);
  }, [fuzzRunning]);

  const currentPreset = RULE_PRESETS.find((p) => p.id === presetId) ?? RULE_PRESETS[0];
  const lines = ruleSource.split('\n');
  const shownStep =
    fuzzResult.shrinkSteps[Math.min(activeShrinkIdx, fuzzResult.shrinkSteps.length - 1)] ??
    fuzzResult.shrinkSteps[0];

  const isIC = fuzzResult.status === 'IncentiveCompatible';

  return (
    <div className="studio-dot-grid h-full w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pb-24 pt-28 sm:pb-20 sm:pt-20">
        {/* Top Preset Selector Strip */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {RULE_PRESETS.map((preset) => {
              const active = preset.id === presetId;
              return (
                <button
                  key={preset.id}
                  onClick={() => onSelectPreset(preset)}
                  className={`tactile-btn cursor-pointer rounded-xl px-3 py-1.5 text-left ${
                    active
                      ? 'bg-[#DBEAFE] text-[#1D4ED8] ring-1 ring-[#2563EB]/35'
                      : 'text-[#526074] hover:bg-[#ECF1F8] hover:text-[#0F172A]'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.title}</div>
                  <div className="font-mono text-[10px] opacity-80">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Type-level Verification Badge */}
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-center font-mono text-[11px] font-semibold sm:rounded-full ${
              isIC
                ? 'border-[#6EE7B7] bg-[#D1FAE5] text-[#047857]'
                : 'border-[#FDA4AF] bg-[#FFE4E6] text-[#BE123C]'
            }`}
          >
            {isIC ? <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
            <span>
              Mechanism &apos;{parseResult.horizon} &apos;GeneralSum{' '}
              &apos;{isIC ? 'IncentiveCompatible' : 'Exploitable'}
            </span>
          </div>
        </div>

        {/* Main Split: Editor Left + Adversarial Fuzzer Right */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: .nomos DSL Editor */}
          <div className="studio-card flex flex-col gap-3 rounded-2xl p-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#526074]">
                  .nomos DSL Editor
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                  {currentPreset.title} Mechanism Rule
                </div>
              </div>
              <div
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  parseResult.ok
                    ? 'bg-[#D1FAE5] text-[#047857]'
                    : 'bg-[#FFE4E6] text-[#BE123C]'
                }`}
              >
                {parseResult.ok ? 'AST Valid' : `${parseResult.errors.length} Err`}
              </div>
            </div>

            {/* Syntax-highlighted light studio overlay editor */}
            <div className="relative overflow-hidden rounded-xl border border-slate-300/70 bg-[#F0F4FA]">
              <div className="flex items-center justify-between border-b border-slate-300/60 bg-[#E6ECF5] px-3 py-1.5 font-mono text-[10px] text-[#526074]">
                <span>examples/{presetId}.nomos</span>
                <span>Megaparsec Grammar</span>
              </div>
              <div className="relative min-h-[146px] font-mono text-[13px] leading-6">
                <pre
                  aria-hidden="true"
                  className="pointer-events-none m-0 whitespace-pre-wrap break-words p-3.5 pl-11"
                >
                  {lines.map((ln, idx) => (
                    <div key={idx} className="relative min-h-[1.5rem]">
                      <span className="absolute -left-7 select-none text-[11px] text-[#64748B] tabular-nums">
                        {idx + 1}
                      </span>
                      {highlightNomosLine(ln).map((tok, tIdx) => (
                        <span key={tIdx} style={{ color: tok.color }}>
                          {tok.text}
                        </span>
                      ))}
                      {ln.length === 0 ? ' ' : null}
                    </div>
                  ))}
                </pre>
                <textarea
                  value={ruleSource}
                  onChange={(e) => onChangeRuleSource(e.target.value)}
                  spellCheck={false}
                  className="absolute inset-0 h-full w-full resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent p-3.5 pl-11 font-mono text-[13px] leading-6 text-transparent caret-[#2563EB] outline-none"
                />
              </div>
            </div>

            {/* Parse errors if any */}
            {!parseResult.ok && (
              <div className="rounded-xl border border-[#FDA4AF] bg-[#FFE4E6] p-3 font-mono text-xs text-[#BE123C]">
                {parseResult.errors.map((err, i) => (
                  <div key={i}>
                    Line {err.line}:{err.col} — {err.message}
                  </div>
                ))}
              </div>
            )}

            {/* Parsed AST Summary */}
            {parseResult.ok && parseResult.rule && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-900/8 bg-[#F5F7FB] p-2.5 font-mono text-[11px]">
                <div>
                  <div className="text-[9px] font-semibold uppercase text-[#526074]">Window</div>
                  <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                    {new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parseResult.rule.windowMinutes)}m rolling
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase text-[#526074]">Action</div>
                  <div className="mt-0.5 font-semibold text-[#B45309] uppercase">{parseResult.rule.action}</div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase text-[#526074]">Predicates</div>
                  <div className="mt-0.5 font-semibold text-[#047857] tabular-nums">
                    {parseResult.rule.conditions.length} active
                  </div>
                </div>
              </div>
            )}

            {/* Rule explanation */}
            <p className="text-xs leading-relaxed text-[#334155]">
              {isFixed ? currentPreset.fixExplanation : currentPreset.explanation}
            </p>

            {/* Action buttons */}
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={onLaunchFuzzer}
                disabled={!parseResult.ok || fuzzRunning}
                className="tactile-btn flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(37,99,235,0.28)] hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {fuzzRunning ? (
                  <>
                    <Zap className="h-4 w-4 animate-pulse" />
                    <span>Attacking &amp; Shrinking{'.'.repeat(pulsePhase + 1)}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Launch Adversarial Fuzzer</span>
                  </>
                )}
              </button>

              <button
                onClick={onToggleFix}
                className={`tactile-btn flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  isFixed
                    ? 'border-[#6EE7B7] bg-[#D1FAE5] text-[#047857]'
                    : 'border-slate-900/12 bg-white text-[#0F172A] hover:border-[#10B981]/60 hover:bg-[#ECFDF5] hover:text-[#047857]'
                }`}
              >
                {isFixed ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Revert to Vulnerable</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Fix Rule &amp; Re-verify</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: QuickCheck Adversarial Fuzzer & Step-by-Step Shrinker */}
          <div className="studio-card flex flex-col gap-3 rounded-2xl p-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#526074]">
                  Red-Team Fuzzer &amp; Shrinker
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                  prop_noProfitableDeviation
                </div>
              </div>
              <div className="rounded-full bg-[#ECF1F8] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#334155] tabular-nums">
                {fuzzResult.iterations.toLocaleString()} trials
              </div>
            </div>

            {/* Summary banner */}
            <div
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                fuzzResult.vulnerable
                  ? 'border-[#FDA4AF] bg-[#FFF1F2] text-[#9F1239]'
                  : 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
              }`}
            >
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
                {fuzzResult.vulnerable ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-[#F43F5E]" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                )}
                <span>
                  {fuzzResult.vulnerable
                    ? `Exploit discovered — +$${fuzzResult.deviationGain.toLocaleString()} profit`
                    : 'Verified — 0 profitable deviations'}
                </span>
              </div>
              <div className="mt-1 opacity-90">{fuzzResult.summary}</div>
            </div>

            {/* Shrinking Stage Stepper */}
            <div className="flex flex-wrap items-center gap-1.5">
              {fuzzResult.shrinkSteps.map((st, idx) => {
                const active = idx === activeShrinkIdx;
                return (
                  <button
                    key={st.stepIndex}
                    onClick={() => onSetShrinkIdx(idx)}
                    className={`tactile-btn cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[10px] font-medium ${
                      active
                        ? fuzzResult.vulnerable
                          ? 'border-[#F43F5E] bg-[#FFE4E6] text-[#BE123C]'
                          : 'border-[#10B981] bg-[#D1FAE5] text-[#047857]'
                        : 'border-slate-900/10 bg-[#F5F7FB] text-[#526074] hover:border-slate-900/20 hover:text-[#0F172A]'
                    }`}
                  >
                    Step {idx + 1}: {st.transactions.length} tx
                  </button>
                );
              })}
            </div>

            {/* Visual transaction sequence bars */}
            {shownStep && (
              <div className="flex flex-1 flex-col gap-3 rounded-xl border border-slate-900/8 bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#0F172A]">
                    {shownStep.label}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                      shownStep.triggeredRule
                        ? 'bg-[#D1FAE5] text-[#047857]'
                        : 'bg-[#FFE4E6] text-[#BE123C]'
                    }`}
                  >
                    {shownStep.triggeredRule ? 'Caught' : 'Evaded'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {shownStep.transactions.map((tx) => {
                    const ceiling = Math.max(1, structuringThreshold);
                    const pct = Math.min(100, (tx.amount / ceiling) * 100);
                    return (
                      <div
                        key={`${shownStep.stepIndex}-${tx.id}`}
                        className={`rounded-lg border p-2.5 font-mono ${
                          shownStep.triggeredRule
                            ? 'border-[#6EE7B7] bg-white'
                            : 'border-[#FDA4AF] bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#526074]">TX #{tx.id} · t={tx.timestampMin}m</span>
                          <span className="font-bold text-[#0F172A] tabular-nums">
                            ${tx.amount.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#ECF1F8]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: shownStep.triggeredRule ? '#10B981' : '#F43F5E',
                              transition: 'width 260ms var(--ease-out)'
                            }}
                          />
                        </div>
                        <div className="mt-1 flex justify-between text-[9px] text-[#526074]">
                          <span>$0</span>
                          <span>${ceiling.toLocaleString()} ceiling</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-slate-900/10 pt-2.5 font-mono text-[11px] tabular-nums">
                  <span className="text-[#526074]">
                    Total: <strong className="text-[#0F172A]">${shownStep.totalAmount.toLocaleString()}</strong>{' '}
                    · Max single:{' '}
                    <strong className="text-[#0F172A]">${shownStep.maxSingle.toLocaleString()}</strong>
                  </span>
                  <span className="text-[#526074]">
                    Profit:{' '}
                    <strong className={shownStep.exploitProfit > 0 ? 'text-[#BE123C]' : 'text-[#047857]'}>
                      ${shownStep.exploitProfit.toLocaleString()}
                    </strong>
                  </span>
                </div>
                <p className="text-[11px] text-[#526074]">{shownStep.note}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
