import { describe, expect, it } from 'vitest';
import { ruleTriggersOnSequence, runAdversarialFuzzer } from './fuzzer';
import { parseNomosRule, RULE_PRESETS } from './nomosDsl';
import type { TxEvent } from './types';

function presetRule(id: string, useFixed = false) {
  const preset = RULE_PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Missing preset ${id}`);
  const parsed = parseNomosRule(useFixed ? preset.fixedSource : preset.source);
  if (!parsed.ok || !parsed.rule) throw new Error(`Failed to parse preset ${id}`);
  return parsed.rule;
}

describe('runAdversarialFuzzer — Disvent Structuring', () => {
  it('always produces a valid exploit trace for Disvent structuring (count >= 3, sum >= 9000, max < 10000)', () => {
    const rule = presetRule('structuring', false);
    const result = runAdversarialFuzzer(rule, 'structuring');

    expect(result.vulnerable).toBe(true);
    expect(result.status).toBe('Exploitable');
    expect(result.deviationGain).toBeGreaterThan(0);
    expect(result.iterations).toBeGreaterThan(0);
    expect(result.minimalCounterexample.length).toBeGreaterThan(0);

    // The counterexample must genuinely evade the parsed rule
    expect(ruleTriggersOnSequence(rule, result.minimalCounterexample)).toBe(false);

    // Total stays >= 9000 while every single transaction stays < 10000
    const total = result.minimalCounterexample.reduce((acc, tx) => acc + tx.amount, 0);
    const maxTx = Math.max(...result.minimalCounterexample.map((tx) => tx.amount));
    expect(total).toBeGreaterThanOrEqual(9000);
    expect(maxTx).toBeLessThan(10000);
  });

  it('strictly shrinks transaction count to a minimal counterexample', () => {
    const rule = presetRule('structuring', false);
    const result = runAdversarialFuzzer(rule, 'structuring');

    expect(result.shrinkSteps.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < result.shrinkSteps.length; i++) {
      const prevCount = result.shrinkSteps[i - 1].transactions.length;
      const currCount = result.shrinkSteps[i].transactions.length;
      expect(currCount).toBeLessThan(prevCount);
    }

    const first = result.shrinkSteps[0];
    const last = result.shrinkSteps[result.shrinkSteps.length - 1];
    expect(last.transactions).toEqual(result.minimalCounterexample);
    expect(last.transactions.length).toBe(2);
    expect(first.transactions.length).toBe(6);
    expect(last.triggeredRule).toBe(false);
    expect(last.exploitProfit).toBeGreaterThan(0);
  });

  it('verifies patched structuring rule as IncentiveCompatible with zero deviation gain', () => {
    const fixedRule = presetRule('structuring', true);
    const result = runAdversarialFuzzer(fixedRule, 'structuring');

    expect(result.vulnerable).toBe(false);
    expect(result.status).toBe('IncentiveCompatible');
    expect(result.deviationGain).toBe(0);
    expect(result.minimalCounterexample).toEqual([]);
    expect(result.shrinkSteps.every((s) => s.triggeredRule && s.exploitProfit === 0)).toBe(true);
  });
});

describe('runAdversarialFuzzer — all presets & patching', () => {
  it('flags vulnerable velocity and credit presets and verifies their patches', () => {
    for (const id of ['velocity', 'credit']) {
      const vuln = runAdversarialFuzzer(presetRule(id, false), id);
      expect(vuln.vulnerable).toBe(true);
      expect(vuln.status).toBe('Exploitable');
      expect(vuln.deviationGain).toBeGreaterThan(0);
      expect(vuln.deviationGain).toBe(vuln.shrinkSteps[vuln.shrinkSteps.length - 1].exploitProfit);
      expect(vuln.minimalCounterexample.length).toBeGreaterThan(0);

      // Verify shrinking step reduces count when multiple steps exist
      for (let i = 1; i < vuln.shrinkSteps.length; i++) {
        expect(vuln.shrinkSteps[i].transactions.length).toBeLessThan(
          vuln.shrinkSteps[i - 1].transactions.length
        );
      }

      const fixed = runAdversarialFuzzer(presetRule(id, true), id);
      expect(fixed.vulnerable).toBe(false);
      expect(fixed.status).toBe('IncentiveCompatible');
      expect(fixed.deviationGain).toBe(0);
      expect(fixed.minimalCounterexample).toEqual([]);
    }
  });

  it('verifies VCG Auction and Signaling Cost Game as IncentiveCompatible', () => {
    for (const id of ['auction', 'signaling']) {
      const result = runAdversarialFuzzer(presetRule(id, false), id);
      expect(result.vulnerable).toBe(false);
      expect(result.status).toBe('IncentiveCompatible');
      expect(result.deviationGain).toBe(0);
      expect(result.minimalCounterexample).toEqual([]);
      expect(result.iterations).toBe(2000);
    }
  });

  it('evaluates custom rules against the canonical 2-tx split [$4,600, $4,600]', () => {
    const weakCustom = parseNomosRule('rule my_weak: window 5m, flag if count >= 4 and sum >= 9000').rule!;
    const weakResult = runAdversarialFuzzer(weakCustom, 'custom');
    expect(weakResult.vulnerable).toBe(true);
    expect(weakResult.status).toBe('Exploitable');
    expect(weakResult.minimalCounterexample.map((t) => t.amount)).toEqual([4600, 4600]);

    const strongCustom = parseNomosRule('rule my_strong: window 30m, block if count >= 2 and sum >= 9000').rule!;
    const strongResult = runAdversarialFuzzer(strongCustom, 'custom');
    expect(strongResult.vulnerable).toBe(false);
    expect(strongResult.status).toBe('IncentiveCompatible');
    expect(strongResult.deviationGain).toBe(0);
  });
});

describe('runAdversarialFuzzer — determinism', () => {
  it('returns deeply identical results across repeated runs for every preset', () => {
    for (const preset of RULE_PRESETS) {
      const rule = presetRule(preset.id, false);
      const a = runAdversarialFuzzer(rule, preset.id);
      const b = runAdversarialFuzzer(rule, preset.id);
      const c = runAdversarialFuzzer(rule, preset.id);
      expect(a).toEqual(b);
      expect(b).toEqual(c);
    }
  });
});

describe('ruleTriggersOnSequence', () => {
  it('returns false for empty transaction list', () => {
    const rule = presetRule('structuring', false);
    expect(ruleTriggersOnSequence(rule, [])).toBe(false);
  });

  it('correctly triggers when all conditions hold inside window and ignores out-of-window txs', () => {
    const rule = presetRule('structuring', false);
    const inWindow: TxEvent[] = [
      { id: 1, amount: 3100, timestampMin: 0, actor: 'smurfer', flagged: false },
      { id: 2, amount: 3100, timestampMin: 4, actor: 'smurfer', flagged: false },
      { id: 3, amount: 3100, timestampMin: 9, actor: 'smurfer', flagged: false }
    ];
    expect(ruleTriggersOnSequence(rule, inWindow)).toBe(true);

    const staggered: TxEvent[] = [
      { id: 1, amount: 3100, timestampMin: 0, actor: 'smurfer', flagged: false },
      { id: 2, amount: 3100, timestampMin: 5, actor: 'smurfer', flagged: false },
      { id: 3, amount: 3100, timestampMin: 12, actor: 'smurfer', flagged: false }
    ];
    expect(ruleTriggersOnSequence(rule, staggered)).toBe(false);
  });
});

describe('runAdversarialFuzzer — rejects inverted operators and absurd thresholds', () => {
  const brokenCases = [
    { id: 'structuring', src: 'rule structuring_bad: window 60m, block if count <= 2 and sum >= 8500 and max < 10000' },
    { id: 'structuring', src: 'rule structuring_huge: window 60m, block if count >= 999999 and sum >= 8500 and max < 10000' },
    { id: 'structuring', src: 'rule structuring_flag_only: window 10m, flag if count >= 1' },
    { id: 'structuring', src: 'rule structuring_short_win: window 10m, block if count >= 1' },
    { id: 'velocity', src: 'rule velocity_huge: window 15m, block if count >= 999999 and sum >= 5000' },
    { id: 'velocity', src: 'rule velocity_inv: window 15m, block if count <= 2 and sum >= 5000' },
    { id: 'velocity', src: 'rule velocity_inv_3: window 15m, block if count <= 3 and sum >= 5000' },
    { id: 'credit', src: 'rule credit_inv: window 60m, penalize if utilization <= 80 and sum >= 8000' },
    { id: 'credit', src: 'rule credit_huge: window 60m, penalize if utilization >= 80 and sum >= 999999' },
    { id: 'auction', src: 'rule vcg_inv: window 1m, award if bid <= 2 and min >= 0' },
    { id: 'auction', src: 'rule vcg_huge: window 1m, award if bid >= 999999999 and min >= 0' },
    { id: 'signaling', src: 'rule bayesian_inv: window 60m, verify if signal_cost <= 999999 and sum >= 1000' },
    { id: 'signaling', src: 'rule bayesian_huge: window 60m, verify if signal_cost >= 999999 and sum >= 1000' },
    { id: 'signaling', src: 'rule signal_no_cost: window 60m, verify if sum >= 1000' },
    { id: 'signaling', src: 'rule bayesian_wrong_action: window 60m, block if signal_cost >= 250 and sum >= 1000' }
  ];

  it.each(brokenCases)('marks "$src" as Exploitable', ({ id, src }) => {
    const parsed = parseNomosRule(src);
    expect(parsed.ok).toBe(true);
    const result = runAdversarialFuzzer(parsed.rule!, id);
    expect(result.status).toBe('Exploitable');
    expect(result.vulnerable).toBe(true);
    expect(result.deviationGain).toBeGreaterThan(0);
  });
});
