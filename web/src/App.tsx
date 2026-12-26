import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Code2,
  Download,
  GitBranch,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal
} from 'lucide-react';
import { MechanismOrbit, type MechanismOrbitHandle } from './components/MechanismOrbit';
import { RuleStudio } from './components/RuleStudio';
import { MealyArena } from './components/MealyArena';
import { HaskellDrawer } from './components/HaskellDrawer';
import { RULE_PRESETS, parseNomosRule } from './core/nomosDsl';
import { runAdversarialFuzzer } from './core/fuzzer';
import {
  STRATEGY_META,
  computeFolkCriticalDelta,
  runRepeatedGame
} from './core/strategies';
import {
  buildDeepSpaceReportHtml,
  downloadDeepSpaceReport
} from './core/reportExport';
import type {
  ActiveTab,
  PresetDefinition,
  SimulationParams,
  StrategyId
} from './core/types';

export default function App() {
  const orbitRef = useRef<MechanismOrbitHandle | null>(null);

  const [tab, setTab] = useState<ActiveTab>('orbit');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isomorphicMode, setIsomorphicMode] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Mechanism & DSL state
  const [presetId, setPresetId] = useState<string>(RULE_PRESETS[0].id);
  const [ruleSource, setRuleSource] = useState<string>(RULE_PRESETS[0].source);
  const [isFixed, setIsFixed] = useState(false);

  // Fuzzer shrinking animation state
  const [fuzzRunning, setFuzzRunning] = useState(false);
  const [activeShrinkIdx, setActiveShrinkIdx] = useState(0);
  const fuzzTimerRef = useRef<number | null>(null);

  // Game-theoretic live sliders
  const [params, setParams] = useState<SimulationParams>({
    delta: 0.78,
    penalty: 1.4,
    structuringThreshold: 9000
  });

  // Mealy repeated-game arena strategies
  const [s1, setS1] = useState<StrategyId>('titForTat');
  const [s2, setS2] = useState<StrategyId>('adaptiveSmurfer');

  const parseResult = useMemo(() => parseNomosRule(ruleSource), [ruleSource]);
  const fallbackRule = useMemo(
    () => parseNomosRule(RULE_PRESETS[0].source).rule!,
    []
  );
  const activeRule = parseResult.rule ?? fallbackRule;

  const fuzzResult = useMemo(
    () => runAdversarialFuzzer(activeRule, presetId),
    [activeRule, presetId]
  );
  const fuzzResultRef = useRef(fuzzResult);
  fuzzResultRef.current = fuzzResult;

  const clearFuzzTimer = () => {
    if (fuzzTimerRef.current !== null) {
      window.clearInterval(fuzzTimerRef.current);
      fuzzTimerRef.current = null;
    }
  };

  useEffect(() => clearFuzzTimer, []);

  const rounds = useMemo(
    () => runRepeatedGame(s1, s2, params.delta, 24, params.penalty),
    [s1, s2, params.delta, params.penalty]
  );

  const criticalDelta = useMemo(
    () => computeFolkCriticalDelta(params.penalty),
    [params.penalty]
  );

  useEffect(() => {
    setActiveShrinkIdx(Math.max(0, fuzzResult.shrinkSteps.length - 1));
  }, [fuzzResult]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSelectPreset = (preset: PresetDefinition) => {
    clearFuzzTimer();
    setFuzzRunning(false);
    setPresetId(preset.id);
    setRuleSource(preset.source);
    setIsFixed(false);
  };

  const handleToggleFix = () => {
    clearFuzzTimer();
    setFuzzRunning(false);
    const preset = RULE_PRESETS.find((p) => p.id === presetId) ?? RULE_PRESETS[0];
    if (!isFixed) {
      setRuleSource(preset.fixedSource);
      setIsFixed(true);
      setToast('Applied IncentiveCompatible fix & re-verified');
    } else {
      setRuleSource(preset.source);
      setIsFixed(false);
      setToast('Reverted to baseline vulnerable rule');
    }
  };

  const handleLaunchFuzzer = () => {
    if (fuzzRunning) return;
    clearFuzzTimer();
    setFuzzRunning(true);
    setActiveShrinkIdx(0);
    let i = 0;
    fuzzTimerRef.current = window.setInterval(() => {
      const currentFuzz = fuzzResultRef.current;
      const total = currentFuzz.shrinkSteps.length;
      i += 1;
      if (i >= total) {
        clearFuzzTimer();
        setFuzzRunning(false);
        setActiveShrinkIdx(Math.max(0, total - 1));
        setToast(
          currentFuzz.vulnerable
            ? `Minimal exploit isolated (${currentFuzz.minimalCounterexample.length} TXs)`
            : 'No profitable deviation found across 2,000 trials'
        );
      } else {
        setActiveShrinkIdx(i);
      }
    }, 680);
  };

  const handleExportReport = () => {
    const html = buildDeepSpaceReportHtml({
      ruleName: activeRule.name,
      ruleSource,
      params,
      fuzz: fuzzResult,
      s1,
      s2,
      rounds,
      criticalDelta
    });
    downloadDeepSpaceReport(html, activeRule.name);
    setToast('Exported standalone Paper & Prism HTML/SVG report');
  };

  const isIC = fuzzResult.status === 'IncentiveCompatible';
  const folkHolds = params.delta >= criticalDelta;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F5F7FB] text-[#0F172A]">
      {/* Full-bleed 3D Hero Canvas (always mounted for instant smooth tab switching) */}
      <div className="absolute inset-0 z-0">
        <MechanismOrbit
          ref={orbitRef}
          params={params}
          isVulnerable={fuzzResult.vulnerable}
          s1={s1}
          s2={s2}
          rounds={rounds}
          autoOrbit={autoOrbit}
          dimmed={tab !== 'orbit'}
        />
      </div>

      {/* Subtle bright sky edge vignette for airy depth */}
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'radial-gradient(circle at center, transparent 58%, rgba(220, 231, 247, 0.45) 100%)'
        }}
      />

      {/* Top Floating HUD Bar */}
      <header
        className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3 ${
          tab !== 'orbit'
            ? 'border-b border-slate-900/6 bg-[#F5F7FB]/88 backdrop-blur-md'
            : ''
        }`}
      >
        {/* Brand */}
        <div className="pointer-events-auto hud-glass order-1 flex items-center gap-2.5 rounded-2xl px-3 py-1.5 sm:gap-3 sm:px-3.5 sm:py-2">
          <div className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#10B981] text-white shadow-sm">
            <Orbit className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-[0.12em] text-[#0F172A]">NOMOS</span>
              <span className="hidden rounded bg-[#ECF1F8] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#526074] sm:inline">
                v1.0
              </span>
            </div>
            <div className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-[#526074] sm:block">
              Mechanism Observatory
            </div>
          </div>
        </div>

        {/* Center Segmented View Tabs */}
        <nav className="pointer-events-auto hud-glass order-3 flex w-full items-center justify-between gap-1 rounded-2xl bg-[#ECF1F8]/90 p-1 sm:order-2 sm:w-auto sm:justify-center">
          {[
            { id: 'orbit' as ActiveTab, label: '3D Orbit', shortLabel: 'Orbit', icon: Orbit },
            { id: 'studio' as ActiveTab, label: 'Rule Studio', shortLabel: 'Studio', icon: ShieldAlert },
            { id: 'arena' as ActiveTab, label: 'Mealy Arena', shortLabel: 'Arena', icon: GitBranch }
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`tactile-btn flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium sm:flex-none sm:px-3 ${
                  active
                    ? 'bg-white font-semibold text-[#1D4ED8] shadow-[0_2px_8px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/6'
                    : 'text-[#526074] hover:bg-white/60 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap sm:hidden">{item.shortLabel}</span>
                <span className="hidden whitespace-nowrap sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Export Report + Haskell Core */}
        <div className="pointer-events-auto order-2 flex items-center gap-1.5 sm:order-3 sm:gap-2">
          <button
            onClick={handleExportReport}
            className="tactile-btn hud-glass flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 font-mono text-[11px] font-semibold text-[#0F172A] hover:border-[#10B981]/60 hover:text-[#047857] sm:px-3"
            title="Download standalone SVG + HTML Paper & Prism Report"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Export Report</span>
          </button>

          <button
            onClick={() => setDrawerOpen(true)}
            className="tactile-btn hud-glass flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 font-mono text-[11px] font-semibold text-[#1D4ED8] hover:border-[#2563EB]/50 hover:bg-[#DBEAFE]/60 sm:px-3"
            title="Open Haskell Core Architecture"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Haskell Core</span>
          </button>
        </div>
      </header>

      {/* Tab Content Overlays */}
      {tab === 'orbit' && (
        <>
          {/* Left Floating Inspector Panel */}
          <aside className="pointer-events-auto absolute left-3 top-28 z-20 flex w-[278px] max-w-[calc(100vw-1.5rem)] flex-col gap-2.5 sm:left-4 sm:top-20">
            <div className="hud-glass rounded-2xl p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
                  <SlidersHorizontal className="h-3 w-3 text-[#2563EB]" />
                  <span>Manifold Controls</span>
                </div>
                <button
                  onClick={() => setInspectorOpen((o) => !o)}
                  className="cursor-pointer font-mono text-[10px] font-semibold text-[#526074] hover:text-[#0F172A]"
                >
                  {inspectorOpen ? 'Hide' : 'Show'}
                </button>
              </div>

              {inspectorOpen && (
                <div className="mt-3.5 space-y-4">
                  {/* δ Slider */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="font-medium text-[#334155]">Shadow of Future (δ)</span>
                      <span className="font-bold text-[#B45309] tabular-nums">
                        {params.delta.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.99}
                      step={0.01}
                      value={params.delta}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, delta: parseFloat(e.target.value) }))
                      }
                      className="nomos-slider"
                    />
                    <div className="mt-1 flex justify-between font-mono text-[9px] text-[#526074]">
                      <span>0.10</span>
                      <span className={folkHolds ? 'font-semibold text-[#047857]' : 'font-semibold text-[#BE123C]'}>
                        δ* = {criticalDelta.toFixed(2)}
                      </span>
                      <span>0.99</span>
                    </div>
                  </div>

                  {/* Penalty Slider */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="font-medium text-[#334155]">Penalty Multiplier</span>
                      <span className="font-bold text-[#BE123C] tabular-nums">
                        {params.penalty.toFixed(1)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      value={params.penalty}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, penalty: parseFloat(e.target.value) }))
                      }
                      className="nomos-slider coral"
                    />
                  </div>

                  {/* Structuring Threshold Slider */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="font-medium text-[#334155]">Structuring Ceiling</span>
                      <span className="font-bold text-[#047857] tabular-nums">
                        ${params.structuringThreshold.toLocaleString()}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5000}
                      max={15000}
                      step={250}
                      value={params.structuringThreshold}
                      onChange={(e) =>
                        setParams((p) => ({
                          ...p,
                          structuringThreshold: parseInt(e.target.value, 10)
                        }))
                      }
                      className="nomos-slider mint"
                    />
                  </div>

                  {/* Quick Orbit Controls */}
                  <div className="flex items-center gap-2 border-t border-slate-900/10 pt-3">
                    <button
                      onClick={() => setAutoOrbit((a) => !a)}
                      className="tactile-btn flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#0F172A] hover:bg-[#ECF1F8]"
                    >
                      {autoOrbit ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      <span>{autoOrbit ? 'Pause Orbit' : 'Auto Orbit'}</span>
                    </button>
                    <button
                      onClick={() => orbitRef.current?.resetCamera()}
                      className="tactile-btn flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#0F172A] hover:bg-[#ECF1F8]"
                      title="Reset 3D camera"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Active Mechanism Status Card */}
            <div className="hud-glass rounded-2xl p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
                  Active Rule
                </span>
                <span
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    isIC
                      ? 'bg-[#D1FAE5] text-[#047857]'
                      : 'bg-[#FFE4E6] text-[#BE123C]'
                  }`}
                >
                  {isIC ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {isIC ? 'Verified' : 'Exploitable'}
                </span>
              </div>
              <div
                className="mt-1 min-w-0 truncate font-mono text-xs font-bold text-[#0F172A]"
                title={activeRule.name}
              >
                {activeRule.name}
              </div>
              <div className="mt-2.5 flex gap-1.5">
                <button
                  onClick={() => setTab('studio')}
                  className="tactile-btn flex-1 cursor-pointer rounded-lg bg-[#2563EB] px-2.5 py-1.5 font-mono text-[10px] font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
                >
                  Fuzz Rule →
                </button>
                <button
                  onClick={handleToggleFix}
                  className="tactile-btn cursor-pointer rounded-lg border border-slate-900/12 bg-white px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#0F172A] hover:border-[#10B981]/60 hover:bg-[#ECFDF5] hover:text-[#047857]"
                >
                  {isFixed ? 'Revert' : 'Patch'}
                </button>
              </div>
            </div>
          </aside>

          {/* Right Legend Pill */}
          <div className="pointer-events-auto absolute right-4 top-20 z-20 hidden hud-glass rounded-2xl p-3.5 md:block">
            <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
              Topology Key
            </div>
            <div className="space-y-1.5 font-mono text-[11px] font-medium text-[#334155]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                <span>Pareto Frontier Ridge</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rotate-45 bg-[#F59E0B]" />
                <span>Nash Equilibrium (1,1)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F43F5E]" />
                <span>Exploit Valley Beacon</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-0.5 w-3.5 rounded-full bg-[#2563EB]" />
                <span>Strategy Orbit Trail</span>
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-900/10 pt-2 font-mono text-[10px] text-[#526074]">
              Drag to orbit · Scroll to zoom
            </div>
          </div>
        </>
      )}

      {tab === 'studio' && (
        <div className="relative z-10 h-full w-full">
          <RuleStudio
            presetId={presetId}
            onSelectPreset={handleSelectPreset}
            ruleSource={ruleSource}
            onChangeRuleSource={(src) => {
              clearFuzzTimer();
              setFuzzRunning(false);
              setRuleSource(src);
              setIsFixed(false);
            }}
            parseResult={parseResult}
            fuzzResult={fuzzResult}
            isFixed={isFixed}
            onToggleFix={handleToggleFix}
            onLaunchFuzzer={handleLaunchFuzzer}
            fuzzRunning={fuzzRunning}
            activeShrinkIdx={activeShrinkIdx}
            onSetShrinkIdx={setActiveShrinkIdx}
            structuringThreshold={params.structuringThreshold}
          />
        </div>
      )}

      {tab === 'arena' && (
        <div className="relative z-10 h-full w-full">
          <MealyArena
            s1={s1}
            s2={s2}
            onChangeS1={setS1}
            onChangeS2={setS2}
            rounds={rounds}
            delta={params.delta}
            criticalDelta={criticalDelta}
          />
        </div>
      )}

      {/* Bottom Compact Telemetry Strip */}
      <footer
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-center px-3 py-2.5 sm:px-4 sm:py-3 ${
          tab !== 'orbit'
            ? 'bg-gradient-to-t from-[#F5F7FB] via-[#F5F7FB]/85 to-transparent'
            : ''
        }`}
      >
        <div className="pointer-events-auto hud-glass-subtle flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full px-3 py-1.5 font-mono text-[10px] font-medium text-[#334155] tabular-nums sm:gap-x-5 sm:px-4">
          <span className="hidden items-center gap-1.5 sm:flex">
            <Activity className="h-3 w-3 text-[#10B981]" />
            <span>{isomorphicMode ? 'Isomorphic TS Engine' : 'Spec Mode'}</span>
          </span>
          <span>
            δ=<strong className="text-[#B45309]">{params.delta.toFixed(2)}</strong>
          </span>
          <span>
            δ*=<strong className={folkHolds ? 'text-[#047857]' : 'text-[#BE123C]'}>{criticalDelta.toFixed(2)}</strong>
          </span>
          <span className="hidden sm:inline">
            Matchup:{' '}
            <strong className="text-[#1D4ED8]">
              {STRATEGY_META[s1].shortName} vs {STRATEGY_META[s2].shortName}
            </strong>
          </span>
          <span>
            Gain:{' '}
            <strong className={fuzzResult.deviationGain > 0 ? 'text-[#BE123C]' : 'text-[#047857]'}>
              ${fuzzResult.deviationGain.toLocaleString()}
            </strong>
          </span>
        </div>
      </footer>

      {/* Haskell Core Slide-Over Drawer */}
      <HaskellDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        isomorphicMode={isomorphicMode}
        onToggleIsomorphic={() => setIsomorphicMode((m) => !m)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#2563EB]/25 bg-white/95 px-4 py-1.5 font-mono text-[11px] font-semibold text-[#1D4ED8] shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
