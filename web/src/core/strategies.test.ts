import { describe, expect, it } from 'vitest';
import {
  computeFolkCriticalDelta,
  createAdaptiveSmurfer,
  createAlwaysCooperate,
  createAlwaysDefect,
  createGrimTrigger,
  createPavlov,
  createTitForTat,
  infiniteNormalizedPayoff,
  makeStrategy,
  PAYOFF_MATRIX,
  runRepeatedGame,
  STRATEGY_LIST,
  type Strategy
} from './strategies';
import type { Action, StrategyId } from './types';

function drive(strategy: Strategy<Action, Action>, oppMoves: Action[]) {
  let s = strategy;
  const states: string[] = [s.stateLabel];
  const outputs: Action[] = [];
  for (const opp of oppMoves) {
    const [out, next] = s.step(opp);
    outputs.push(out);
    states.push(next.stateLabel);
    s = next;
  }
  return { outputs, states };
}

describe('Mealy machine strategy transitions', () => {
  it('covers all 6 strategies in STRATEGY_LIST', () => {
    const ids = STRATEGY_LIST.map((m) => m.id);
    expect(ids).toEqual([
      'titForTat',
      'grimTrigger',
      'pavlov',
      'alwaysCooperate',
      'alwaysDefect',
      'adaptiveSmurfer'
    ]);
  });

  it('Tit-for-Tat starts with C and mirrors every opponent move', () => {
    const tft = createTitForTat();
    expect(tft.firstAction).toBe('C');
    expect(tft.stateLabel).toBe('Coop');

    const { outputs, states } = drive(tft, ['C', 'D', 'D', 'C', 'C', 'D']);
    expect(outputs).toEqual(['C', 'D', 'D', 'C', 'C', 'D']);
    expect(states).toEqual(['Coop', 'Coop', 'Retaliate', 'Retaliate', 'Coop', 'Coop', 'Retaliate']);
  });

  it('Grim Trigger cooperates until first defection, then stays GrimLock forever', () => {
    const grim = createGrimTrigger();
    expect(grim.firstAction).toBe('C');
    expect(grim.stateLabel).toBe('Trust');

    const { outputs, states } = drive(grim, ['C', 'C', 'D', 'C', 'C', 'D']);
    expect(outputs).toEqual(['C', 'C', 'D', 'D', 'D', 'D']);
    expect(states).toEqual(['Trust', 'Trust', 'Trust', 'GrimLock', 'GrimLock', 'GrimLock', 'GrimLock']);
  });

  it('Pavlov (Win-Stay, Lose-Shift) cooperates iff last own move matched opponent move', () => {
    const pavlov = createPavlov();
    expect(pavlov.firstAction).toBe('C');
    expect(pavlov.stateLabel).toBe('WinCoop');

    // Start myLast=C: opp C -> C (myLast=C), opp D -> D (myLast=D), opp D -> C (myLast=C), opp C -> C, opp D -> D, opp C -> D
    const { outputs, states } = drive(pavlov, ['C', 'D', 'D', 'C', 'D', 'C']);
    expect(outputs).toEqual(['C', 'D', 'C', 'C', 'D', 'D']);
    expect(states).toEqual(['WinCoop', 'WinCoop', 'ShiftDef', 'WinCoop', 'WinCoop', 'ShiftDef', 'ShiftDef']);
  });

  it('Always Cooperate unconditionally emits C', () => {
    const s = createAlwaysCooperate();
    expect(s.firstAction).toBe('C');
    const { outputs, states } = drive(s, ['C', 'D', 'D', 'C']);
    expect(outputs).toEqual(['C', 'C', 'C', 'C']);
    expect(states.every((st) => st === 'AlwaysC')).toBe(true);
  });

  it('Always Defect unconditionally emits D', () => {
    const s = createAlwaysDefect();
    expect(s.firstAction).toBe('D');
    const { outputs, states } = drive(s, ['C', 'D', 'C', 'C']);
    expect(outputs).toEqual(['D', 'D', 'D', 'D']);
    expect(states.every((st) => st === 'AlwaysD')).toBe(true);
  });

  it('Adaptive Smurfer probes on every 3rd round against C and retreats to Evasive on D', () => {
    const smurf = createAdaptiveSmurfer();
    expect(smurf.firstAction).toBe('C');
    expect(smurf.stateLabel).toBe('MaskC');

    // Against continuous cooperation:
    // phase=0 + C -> nextPhase=1, out=C (MaskC)
    // phase=1 + C -> nextPhase=2, out=D (ProbeD)
    // phase=2 + C -> nextPhase=0, out=C (MaskC)
    const coopRun = drive(smurf, ['C', 'C', 'C', 'C', 'C', 'C']);
    expect(coopRun.outputs).toEqual(['C', 'D', 'C', 'C', 'D', 'C']);
    expect(coopRun.states).toEqual(['MaskC', 'MaskC', 'ProbeD', 'MaskC', 'MaskC', 'ProbeD', 'MaskC']);

    // When opponent retaliates with D, retreats to Evasive emitting C and resetting phase to 0
    const retalRun = drive(createAdaptiveSmurfer(), ['C', 'D', 'C', 'C']);
    expect(retalRun.outputs).toEqual(['C', 'C', 'C', 'D']);
    expect(retalRun.states).toEqual(['MaskC', 'MaskC', 'Evasive', 'MaskC', 'ProbeD']);

    // Verify STRATEGY_META.adaptiveSmurfer.transitions includes MaskC->MaskC and Evasive->Evasive
    const smurfMeta = STRATEGY_LIST.find((m) => m.id === 'adaptiveSmurfer')!;
    expect(
      smurfMeta.transitions.some((t) => t.from === 'MaskC' && t.to === 'MaskC' && t.onInput === 'C')
    ).toBe(true);
    expect(
      smurfMeta.transitions.some((t) => t.from === 'Evasive' && t.to === 'Evasive' && t.onInput === 'D')
    ).toBe(true);
  });

  it('strategies are pure and immutable across branching calls', () => {
    const grim = createGrimTrigger();
    const [o1, sCoop] = grim.step('C');
    const [o2, sDef] = grim.step('D');
    expect(o1).toBe('C');
    expect(o2).toBe('D');
    expect(sCoop.stateLabel).toBe('Trust');
    expect(sDef.stateLabel).toBe('GrimLock');
    // Original grim remains unmutated
    expect(grim.stateLabel).toBe('Trust');
    expect(grim.firstAction).toBe('C');
  });
});

describe('runRepeatedGame — discounted payoffs & invariants', () => {
  it('computes exact discounted payoff sum ∑ δᵗ uᵢ(aₜ) for δ=0, δ=0.5, δ=0.9', () => {
    const deltas = [0, 0.5, 0.9];
    for (const delta of deltas) {
      const rounds = runRepeatedGame('titForTat', 'alwaysDefect', delta, 12, 1.0);
      let expectedCum1 = 0;
      let expectedCum2 = 0;

      rounds.forEach((step, t) => {
        expect(step.round).toBe(t + 1);
        const [raw1, raw2] = PAYOFF_MATRIX[step.a1][step.a2];
        expect(step.u1).toBe(raw1);
        expect(step.u2).toBe(raw2);

        const disc = Math.pow(delta, t);
        expect(step.discounted1).toBeCloseTo(disc * raw1, 10);
        expect(step.discounted2).toBeCloseTo(disc * raw2, 10);
        expectedCum1 += disc * raw1;
        expectedCum2 += disc * raw2;
        expect(step.cum1).toBeCloseTo(expectedCum1, 10);
        expect(step.cum2).toBeCloseTo(expectedCum2, 10);
      });

      // Specific δ=0 check: only round 0 contributes
      if (delta === 0) {
        expect(rounds[0].discounted1).toBe(0);
        expect(rounds[0].discounted2).toBe(5);
        expect(rounds[rounds.length - 1].cum1).toBe(0);
        expect(rounds[rounds.length - 1].cum2).toBe(5);
      }
    }
  });

  it('satisfies exact symmetry for every self-matchup', () => {
    const ids: StrategyId[] = STRATEGY_LIST.map((m) => m.id);
    for (const id of ids) {
      const rounds = runRepeatedGame(id, id, 0.9, 20, 1.2);
      for (const r of rounds) {
        expect(r.a1).toBe(r.a2);
        expect(r.u1).toBeCloseTo(r.u2, 10);
        expect(r.cum1).toBeCloseTo(r.cum2, 10);
      }
    }
  });

  it('verifies swap symmetry across mismatched strategy pairs', () => {
    const ab = runRepeatedGame('titForTat', 'adaptiveSmurfer', 0.85, 20, 1.5);
    const ba = runRepeatedGame('adaptiveSmurfer', 'titForTat', 0.85, 20, 1.5);
    expect(ab).toHaveLength(ba.length);
    for (let i = 0; i < ab.length; i++) {
      expect(ab[i].a1).toBe(ba[i].a2);
      expect(ab[i].a2).toBe(ba[i].a1);
      expect(ab[i].u1).toBeCloseTo(ba[i].u2, 10);
      expect(ab[i].u2).toBeCloseTo(ba[i].u1, 10);
      expect(ab[i].cum1).toBeCloseTo(ba[i].cum2, 10);
      expect(ab[i].cum2).toBeCloseTo(ba[i].cum1, 10);
    }
  });

  it('converges normalized infinite payoff to (3, 3) for mutual cooperators at high δ', () => {
    const rounds = runRepeatedGame('titForTat', 'grimTrigger', 0.9, 120, 1.0);
    const [n1, n2] = infiniteNormalizedPayoff(rounds, 0.9);
    expect(n1).toBeCloseTo(3, 3);
    expect(n2).toBeCloseTo(3, 3);
  });

  it('converges normalized infinite payoff to (1, 1) for mutual defectors at high δ', () => {
    const rounds = runRepeatedGame('alwaysDefect', 'alwaysDefect', 0.9, 120, 1.0);
    const [n1, n2] = infiniteNormalizedPayoff(rounds, 0.9);
    expect(n1).toBeCloseTo(1, 3);
    expect(n2).toBeCloseTo(1, 3);
  });

  it('returns [0, 0] for empty rounds in infiniteNormalizedPayoff', () => {
    expect(infiniteNormalizedPayoff([], 0.9)).toEqual([0, 0]);
  });

  it('applies penaltyMultiplier only to unilateral defection temptation payoff', () => {
    const rounds = runRepeatedGame('alwaysDefect', 'alwaysCooperate', 0.5, 4, 2.0);
    // T = 5 - (2 - 1) * 0.9 = 4.1
    expect(rounds[0].u1).toBeCloseTo(4.1, 10);
    expect(rounds[0].u2).toBe(0);

    // Extreme penalty clamps temptation payoff at floor 0.5
    const highPenalty = runRepeatedGame('alwaysDefect', 'alwaysCooperate', 0.5, 2, 10.0);
    expect(highPenalty[0].u1).toBe(0.5);
  });
});

describe('computeFolkCriticalDelta', () => {
  it('computes exact (T - R) / (T - P) = 0.5 at baseline penalty 1.0', () => {
    expect(computeFolkCriticalDelta(1.0)).toBeCloseTo(0.5, 10);
  });

  it('monotonically decreases as penaltyMultiplier increases, clamped to [0.15, 0.95]', () => {
    const dLowPenalty = computeFolkCriticalDelta(0.5);
    const dBase = computeFolkCriticalDelta(1.0);
    const dHigh = computeFolkCriticalDelta(2.0);
    const dHuge = computeFolkCriticalDelta(20.0);

    expect(dLowPenalty).toBeGreaterThan(dBase);
    expect(dBase).toBeGreaterThan(dHigh);
    expect(dHigh).toBeGreaterThan(dHuge);
    expect(dHuge).toBe(0.15);
    expect(computeFolkCriticalDelta(-50)).toBeLessThanOrEqual(0.95);
  });

  it('makeStrategy factory matches individual constructors', () => {
    for (const meta of STRATEGY_LIST) {
      const s = makeStrategy(meta.id);
      expect(typeof s.step).toBe('function');
      expect(meta.states.some((st) => st.id === s.stateLabel)).toBe(true);
    }
  });
});
