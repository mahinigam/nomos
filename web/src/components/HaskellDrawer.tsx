import { useState } from 'react';
import { Code2, Cpu, X } from 'lucide-react';
import { HASKELL_SNIPPETS } from '../core/haskellSnippets';

interface HaskellDrawerProps {
  open: boolean;
  onClose: () => void;
  isomorphicMode: boolean;
  onToggleIsomorphic: () => void;
}

export function HaskellDrawer({
  open,
  onClose,
  isomorphicMode,
  onToggleIsomorphic
}: HaskellDrawerProps) {
  const [selectedId, setSelectedId] = useState(HASKELL_SNIPPETS[0].id);
  const snippet = HASKELL_SNIPPETS.find((s) => s.id === selectedId) ?? HASKELL_SNIPPETS[0];

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-[#0F172A]/20 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-slate-900/12 bg-white/97 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-slate-900/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#0F172A]">Architecture &amp; Haskell Core</div>
              <div className="font-mono text-[10px] text-[#526074]">Pure FP kernel + Isomorphic TS mirror</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="tactile-btn cursor-pointer rounded-lg p-1.5 text-[#526074] hover:bg-[#ECF1F8] hover:text-[#0F172A]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Isomorphic Simulation Mode Toggle */}
        <div className="border-b border-slate-900/10 bg-[#F5F7FB] px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#047857]" />
              <div>
                <div className="text-xs font-semibold text-[#0F172A]">Isomorphic Browser Engine</div>
                <div className="font-mono text-[10px] text-[#526074]">
                  {isomorphicMode
                    ? 'Active: Pure TS Mealy & QuickCheck mirror (0ms latency)'
                    : 'Reference: Showing Haskell CLI contract specs'}
                </div>
              </div>
            </div>
            <button
              onClick={onToggleIsomorphic}
              className={`tactile-btn cursor-pointer rounded-full border px-3 py-1 font-mono text-[10px] font-bold ${
                isomorphicMode
                  ? 'border-[#6EE7B7] bg-[#D1FAE5] text-[#047857]'
                  : 'border-slate-300 bg-white text-[#526074]'
              }`}
            >
              {isomorphicMode ? 'LIVE' : 'SPEC'}
            </button>
          </div>
        </div>

        {/* Module Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-900/10 px-5 py-2.5">
          {HASKELL_SNIPPETS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedId(s.id)}
              className={`tactile-btn cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium ${
                s.id === selectedId
                  ? 'bg-[#DBEAFE] text-[#1D4ED8] ring-1 ring-[#2563EB]/35'
                  : 'text-[#526074] hover:bg-[#ECF1F8] hover:text-[#0F172A]'
              }`}
            >
              {s.moduleName}
            </button>
          ))}
        </div>

        {/* Snippet Viewer */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-[#526074]">
            <span>{snippet.filename}</span>
            <span className="rounded bg-[#ECF1F8] px-1.5 py-0.5 font-semibold text-[#334155]">GHC 9.14</span>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-[#334155]">{snippet.description}</p>
          <pre className="overflow-x-auto rounded-xl border border-slate-300/70 bg-[#F0F4FA] p-4 font-mono text-[12px] leading-6 text-[#0F172A]">
            <code>{snippet.code}</code>
          </pre>

          {/* Architecture map */}
          <div className="mt-5 rounded-xl border border-slate-900/10 bg-[#F5F7FB] p-3.5 font-mono text-[11px]">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526074]">
              Backend CLI Parity
            </div>
            <div className="space-y-1.5 text-[#334155]">
              <div>
                <span className="font-semibold text-[#1D4ED8]">cabal run nomos --</span> parse examples/disvent_structuring.nomos
              </div>
              <div>
                <span className="font-semibold text-[#1D4ED8]">cabal run nomos --</span> fuzz examples/disvent_structuring.nomos
              </div>
              <div>
                <span className="font-semibold text-[#1D4ED8]">cabal run nomos --</span> play titForTat grimTrigger
              </div>
              <div>
                <span className="font-semibold text-[#1D4ED8]">cabal run nomos --</span> export examples/disvent_structuring.nomos out.html
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
