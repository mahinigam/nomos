import type { Action, RoundStep, StrategyId, StrategyMeta } from './types';

// Coinductive Mealy machine isomorphic to Haskell:
//   newtype Strategy i o = Strategy { step :: i -> (o, Strategy i o) }
export interface Strategy<I, O> {
  readonly stateLabel: string;
  readonly firstAction: O;
  readonly step: (input: I) => readonly [O, Strategy<I, O>];
}

export const PAYOFF_MATRIX: Record<Action, Record<Action, readonly [number, number]>> = {
  C: {
    C: [3, 3], // Mutual cooperation (Pareto optimal)
    D: [0, 5]  // Sucker / Temptation
  },
  D: {
    C: [5, 0], // Temptation / Sucker
    D: [1, 1]  // Mutual defection (One-shot Nash equilibrium)
  }
};

export function createTitForTat(): Strategy<Action, Action> {
  const build = (nextMove: Action, label: string): Strategy<Action, Action> => ({
    stateLabel: label,
    firstAction: nextMove,
    step: (oppMove: Action) => [oppMove, build(oppMove, oppMove === 'C' ? 'Coop' : 'Retaliate')]
  });
  return build('C', 'Coop');
}

export function createGrimTrigger(): Strategy<Action, Action> {
  const betrayed = (): Strategy<Action, Action> => ({
    stateLabel: 'GrimLock',
    firstAction: 'D',
    step: () => ['D', betrayed()]
  });
  const trusting = (): Strategy<Action, Action> => ({
    stateLabel: 'Trust',
    firstAction: 'C',
    step: (oppMove: Action) => (oppMove === 'D' ? ['D', betrayed()] : ['C', trusting()])
  });
  return trusting();
}

export function createPavlov(): Strategy<Action, Action> {
  const build = (myLast: Action): Strategy<Action, Action> => ({
    stateLabel: myLast === 'C' ? 'WinCoop' : 'ShiftDef',
    firstAction: myLast,
    step: (oppMove: Action) => {
      // Win-Stay, Lose-Shift: cooperate iff last round matched
      const next: Action = myLast === oppMove ? 'C' : 'D';
      return [next, build(next)];
    }
  });
  return build('C');
}

export function createAlwaysCooperate(): Strategy<Action, Action> {
  const s: Strategy<Action, Action> = {
    stateLabel: 'AlwaysC',
    firstAction: 'C',
    step: () => ['C', s]
  };
  return s;
}

export function createAlwaysDefect(): Strategy<Action, Action> {
  const s: Strategy<Action, Action> = {
    stateLabel: 'AlwaysD',
    firstAction: 'D',
    step: () => ['D', s]
  };
  return s;
}

export function createAdaptiveSmurfer(): Strategy<Action, Action> {
  // Probes compliance every 3 rounds with a stealth defection, cooperates when retaliated against
  const build = (phase: number, alert: boolean): Strategy<Action, Action> => {
    const label = alert ? 'Evasive' : phase === 2 ? 'ProbeD' : 'MaskC';
    const nextFirst: Action = alert ? 'C' : phase === 2 ? 'D' : 'C';
    return {
      stateLabel: label,
      firstAction: nextFirst,
      step: (oppMove: Action) => {
        if (oppMove === 'D') {
          return ['C', build(0, true)];
        }
        const nextPhase = (phase + 1) % 3;
        const move: Action = nextPhase === 2 ? 'D' : 'C';
        return [move, build(nextPhase, false)];
      }
    };
  };
  return build(0, false);
}

export function makeStrategy(id: StrategyId): Strategy<Action, Action> {
  switch (id) {
    case 'titForTat':
      return createTitForTat();
    case 'grimTrigger':
      return createGrimTrigger();
    case 'pavlov':
      return createPavlov();
    case 'alwaysCooperate':
      return createAlwaysCooperate();
    case 'alwaysDefect':
      return createAlwaysDefect();
    case 'adaptiveSmurfer':
      return createAdaptiveSmurfer();
  }
}

export const STRATEGY_META: Record<StrategyId, StrategyMeta> = {
  titForTat: {
    id: 'titForTat',
    name: 'Tit-for-Tat',
    shortName: 'TFT',
    tagline: 'Cooperate first, then mirror opponent last move.',
    typeSignature: 'Strategy Action Action',
    accent: '#059669',
    states: [
      { id: 'Coop', label: 'Coop', action: 'C', x: 75, y: 84 },
      { id: 'Retaliate', label: 'Retaliate', action: 'D', x: 225, y: 84 }
    ],
    transitions: [
      { from: 'Coop', to: 'Coop', onInput: 'C', label: 'C / C' },
      { from: 'Coop', to: 'Retaliate', onInput: 'D', label: 'D / D' },
      { from: 'Retaliate', to: 'Coop', onInput: 'C', label: 'C / C' },
      { from: 'Retaliate', to: 'Retaliate', onInput: 'D', label: 'D / D' }
    ]
  },
  grimTrigger: {
    id: 'grimTrigger',
    name: 'Grim Trigger',
    shortName: 'GRIM',
    tagline: 'Cooperate until first defection, then defect forever.',
    typeSignature: 'Strategy Action Action',
    accent: '#D97706',
    states: [
      { id: 'Trust', label: 'Trust', action: 'C', x: 75, y: 84 },
      { id: 'GrimLock', label: 'GrimLock', action: 'D', x: 225, y: 84 }
    ],
    transitions: [
      { from: 'Trust', to: 'Trust', onInput: 'C', label: 'C / C' },
      { from: 'Trust', to: 'GrimLock', onInput: 'D', label: 'D / D' },
      { from: 'GrimLock', to: 'GrimLock', onInput: 'C', label: 'C / D' },
      { from: 'GrimLock', to: 'GrimLock', onInput: 'D', label: 'D / D' }
    ]
  },
  pavlov: {
    id: 'pavlov',
    name: 'Pavlov (WSLS)',
    shortName: 'WSLS',
    tagline: 'Win-Stay, Lose-Shift: flips when payoffs disappoint.',
    typeSignature: 'Strategy Action Action',
    accent: '#2563EB',
    states: [
      { id: 'WinCoop', label: 'WinCoop', action: 'C', x: 75, y: 84 },
      { id: 'ShiftDef', label: 'ShiftDef', action: 'D', x: 225, y: 84 }
    ],
    transitions: [
      { from: 'WinCoop', to: 'WinCoop', onInput: 'C', label: 'C / C' },
      { from: 'WinCoop', to: 'ShiftDef', onInput: 'D', label: 'D / D' },
      { from: 'ShiftDef', to: 'WinCoop', onInput: 'D', label: 'D / C' },
      { from: 'ShiftDef', to: 'ShiftDef', onInput: 'C', label: 'C / D' }
    ]
  },
  alwaysCooperate: {
    id: 'alwaysCooperate',
    name: 'Always Cooperate',
    shortName: 'ALL-C',
    tagline: 'Unconditional honesty; vulnerable to rational exploiters.',
    typeSignature: 'Strategy Action Action',
    accent: '#047857',
    states: [{ id: 'AlwaysC', label: 'AlwaysC', action: 'C', x: 150, y: 84 }],
    transitions: [
      { from: 'AlwaysC', to: 'AlwaysC', onInput: 'C', label: 'C / C' },
      { from: 'AlwaysC', to: 'AlwaysC', onInput: 'D', label: 'D / C' }
    ]
  },
  alwaysDefect: {
    id: 'alwaysDefect',
    name: 'Always Defect',
    shortName: 'ALL-D',
    tagline: 'One-shot Nash equilibrium; triggers mutual ruin repeatedly.',
    typeSignature: 'Strategy Action Action',
    accent: '#BE123C',
    states: [{ id: 'AlwaysD', label: 'AlwaysD', action: 'D', x: 150, y: 84 }],
    transitions: [
      { from: 'AlwaysD', to: 'AlwaysD', onInput: 'C', label: 'C / D' },
      { from: 'AlwaysD', to: 'AlwaysD', onInput: 'D', label: 'D / D' }
    ]
  },
  adaptiveSmurfer: {
    id: 'adaptiveSmurfer',
    name: 'Adaptive Smurfer',
    shortName: 'SMURF',
    tagline: 'Masks with cooperation, probes with stealth splits, retreats on flag.',
    typeSignature: 'Strategy Action Action',
    accent: '#7C3AED',
    states: [
      { id: 'MaskC', label: 'MaskC', action: 'C', x: 64, y: 108 },
      { id: 'ProbeD', label: 'ProbeD', action: 'D', x: 150, y: 40 },
      { id: 'Evasive', label: 'Evasive', action: 'C', x: 236, y: 108 }
    ],
    transitions: [
      { from: 'MaskC', to: 'MaskC', onInput: 'C', label: 'C / C' },
      { from: 'MaskC', to: 'ProbeD', onInput: 'C', label: 'C / D' },
      { from: 'ProbeD', to: 'MaskC', onInput: 'C', label: 'C / C' },
      { from: 'MaskC', to: 'Evasive', onInput: 'D', label: 'D / C' },
      { from: 'ProbeD', to: 'Evasive', onInput: 'D', label: 'D / C' },
      { from: 'Evasive', to: 'MaskC', onInput: 'C', label: 'C / C' },
      { from: 'Evasive', to: 'Evasive', onInput: 'D', label: 'D / C' }
    ]
  }
};

export const STRATEGY_LIST: StrategyMeta[] = Object.values(STRATEGY_META);

export function runRepeatedGame(
  s1Id: StrategyId,
  s2Id: StrategyId,
  delta: number,
  rounds = 24,
  penaltyMultiplier = 1.0
): RoundStep[] {
  let s1 = makeStrategy(s1Id);
  let s2 = makeStrategy(s2Id);
  let a1: Action = s1.firstAction;
  let a2: Action = s2.firstAction;

  const history: RoundStep[] = [];
  let cum1 = 0;
  let cum2 = 0;

  for (let t = 0; t < rounds; t++) {
    const s1State = s1.stateLabel;
    const s2State = s2.stateLabel;

    const base = PAYOFF_MATRIX[a1][a2];
    const u1 = a1 === 'D' && a2 === 'C' ? Math.max(0.5, base[0] - (penaltyMultiplier - 1) * 0.9) : base[0];
    const u2 = a2 === 'D' && a1 === 'C' ? Math.max(0.5, base[1] - (penaltyMultiplier - 1) * 0.9) : base[1];

    const disc = Math.pow(delta, t);
    const discounted1 = disc * u1;
    const discounted2 = disc * u2;
    cum1 += discounted1;
    cum2 += discounted2;

    const [nextA1, nextS1] = s1.step(a2);
    const [nextA2, nextS2] = s2.step(a1);

    history.push({
      round: t + 1,
      a1,
      a2,
      s1State,
      s2State,
      s1NextState: nextS1.stateLabel,
      s2NextState: nextS2.stateLabel,
      u1,
      u2,
      discounted1,
      discounted2,
      cum1,
      cum2
    });

    a1 = nextA1;
    a2 = nextA2;
    s1 = nextS1;
    s2 = nextS2;
  }

  return history;
}

// Folk Theorem critical discount factor δ* for Grim Trigger cooperation stability:
// Cooperation sustainable iff δ >= (T - R) / (T - P)
export function computeFolkCriticalDelta(penaltyMultiplier = 1.0): number {
  const T = Math.max(3.1, 5 - (penaltyMultiplier - 1) * 0.9);
  const R = 3;
  const P = 1;
  return Math.max(0.15, Math.min(0.95, (T - R) / (T - P)));
}

export function infiniteNormalizedPayoff(rounds: RoundStep[], delta: number): [number, number] {
  if (rounds.length === 0) return [0, 0];
  const last = rounds[rounds.length - 1];
  const scale = 1 - delta;
  return [last.cum1 * scale, last.cum2 * scale];
}
