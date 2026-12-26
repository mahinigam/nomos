// Isomorphic TypeScript mirror of Haskell's Nomos.Types
// Phantom-style type tags distinguish game horizons, payoff regimes, and verification proofs.

export type HorizonTag = 'OneShot' | 'Repeated';
export type PayoffTag = 'ZeroSum' | 'GeneralSum';
export type VerificationTag = 'Unverified' | 'IncentiveCompatible' | 'Exploitable';

export type Action = 'C' | 'D';

export type StrategyId =
  | 'titForTat'
  | 'grimTrigger'
  | 'pavlov'
  | 'alwaysCooperate'
  | 'alwaysDefect'
  | 'adaptiveSmurfer';

export interface Condition {
  field: 'count' | 'sum' | 'max' | 'min' | 'rate' | 'bid' | 'signal_cost' | 'utilization';
  op: '>=' | '<=' | '>' | '<' | '==' | '!=';
  value: number;
}

export interface NomosRule {
  name: string;
  windowMinutes: number;
  conditions: Condition[];
  action: 'flag' | 'block' | 'verify' | 'award' | 'penalize';
  raw: string;
  mechanismKind: 'structuring' | 'velocity' | 'credit' | 'auction' | 'signaling' | 'custom';
}

export interface ParseResult {
  ok: boolean;
  rule?: NomosRule;
  errors: Array<{ line: number; col: number; message: string }>;
  horizon: HorizonTag;
  payoff: PayoffTag;
}

export interface TxEvent {
  id: number;
  amount: number;
  timestampMin: number;
  actor: 'honest' | 'smurfer';
  flagged: boolean;
}

export interface ShrinkStep {
  stepIndex: number;
  label: string;
  transactions: TxEvent[];
  totalAmount: number;
  maxSingle: number;
  triggeredRule: boolean;
  exploitProfit: number;
  note: string;
}

export interface FuzzResult {
  presetId: string;
  status: VerificationTag;
  vulnerable: boolean;
  iterations: number;
  shrinkSteps: ShrinkStep[];
  minimalCounterexample: TxEvent[];
  deviationGain: number;
  summary: string;
}

export interface StrategyMeta {
  id: StrategyId;
  name: string;
  shortName: string;
  tagline: string;
  typeSignature: string;
  states: Array<{ id: string; label: string; action: Action; x: number; y: number }>;
  transitions: Array<{
    from: string;
    to: string;
    onInput: Action;
    label: string;
  }>;
  accent: string;
}

export interface RoundStep {
  round: number;
  a1: Action;
  a2: Action;
  s1State: string;
  s2State: string;
  s1NextState: string;
  s2NextState: string;
  u1: number;
  u2: number;
  discounted1: number;
  discounted2: number;
  cum1: number;
  cum2: number;
}

export interface SimulationParams {
  delta: number; // Shadow of the Future ∈ [0.1, 0.99]
  penalty: number; // Regulatory/deviation penalty multiplier ∈ [0.5, 5.0]
  structuringThreshold: number; // Structuring detection ceiling ($) ∈ [5000, 15000]
}

export type ActiveTab = 'orbit' | 'studio' | 'arena';

export interface PresetDefinition {
  id: string;
  title: string;
  subtitle: string;
  horizon: HorizonTag;
  payoff: PayoffTag;
  defaultStatus: VerificationTag;
  source: string;
  fixedSource: string;
  explanation: string;
  fixExplanation: string;
}
