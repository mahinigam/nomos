import type { Condition, NomosRule, ParseResult, PresetDefinition } from './types';

export const RULE_PRESETS: PresetDefinition[] = [
  {
    id: 'structuring',
    title: 'Disvent Structuring',
    subtitle: '$9k / <$10k smurfing window',
    horizon: 'Repeated',
    payoff: 'GeneralSum',
    defaultStatus: 'Exploitable',
    source: `rule structuring:
  window 10m,
  flag if count >= 3 and sum >= 9000 and max < 10000`,
    fixedSource: `rule structuring_ic:
  window 60m,
  block if count >= 2 and sum >= 8500 and max < 10000`,
    explanation:
      'Classic AML smurfing gap: requiring count >= 3 inside a tight 10m window lets a rational attacker split $9,200 into 2 transfers of $4,600 (or stagger across 11m) and slip under the $10,000 reporting ceiling with zero flag.',
    fixExplanation:
      'Widening the rolling window to 60m, lowering count >= 2, and enforcing block below the $8,500 cumulative threshold closes both split-count and time-staggered structuring deviations.'
  },
  {
    id: 'velocity',
    title: 'Velocity Check',
    subtitle: 'Burst transfer rate limiter',
    horizon: 'Repeated',
    payoff: 'GeneralSum',
    defaultStatus: 'Exploitable',
    source: `rule velocity_burst:
  window 5m,
  flag if count >= 6 and rate >= 2`,
    fixedSource: `rule velocity_ic:
  window 15m,
  block if count >= 3 and sum >= 5000`,
    explanation:
      'Pure count/rate limits ignore transaction value. An attacker paces 5 high-value transfers at 1.1/min to stay strictly below the rate >= 2 trigger while draining the account.',
    fixExplanation:
      'Combining a 15m cumulative value cap with a tighter count >= 3 gate eliminates low-frequency pacing attacks.'
  },
  {
    id: 'credit',
    title: 'Credit Cutoff',
    subtitle: 'Strategic utilization gaming',
    horizon: 'Repeated',
    payoff: 'GeneralSum',
    defaultStatus: 'Exploitable',
    source: `rule credit_cutoff:
  window 30m,
  flag if utilization >= 95 and sum >= 12000`,
    fixedSource: `rule credit_cutoff_ic:
  window 60m,
  penalize if utilization >= 80 and sum >= 8000`,
    explanation:
      'High cutoff thresholds encourage rational borrowers to run utilization up to 94% across rapid cycles before strategic default.',
    fixExplanation:
      'Penalty escalation at 80% utilization shifts the Nash equilibrium back below the sustainable repayment ridge.'
  },
  {
    id: 'auction',
    title: 'VCG Auction',
    subtitle: 'Second-price truthful bidding',
    horizon: 'OneShot',
    payoff: 'GeneralSum',
    defaultStatus: 'IncentiveCompatible',
    source: `rule vcg_second_price:
  window 1m,
  award if bid >= 1 and min >= 0`,
    fixedSource: `rule vcg_second_price:
  window 1m,
  award if bid >= 1 and min >= 0`,
    explanation:
      'Vickrey-Clarke-Groves pricing charges the winner the second-highest bid. Bidding truthfully is a weakly dominant strategy: zero profitable deviation exists.',
    fixExplanation:
      'Already dominant-strategy incentive compatible (DSIC). Verified across all unilateral bid deviations.'
  },
  {
    id: 'signaling',
    title: 'Signaling Cost Game',
    subtitle: 'Bayesian Honest vs Fraudster',
    horizon: 'Repeated',
    payoff: 'GeneralSum',
    defaultStatus: 'IncentiveCompatible',
    source: `rule bayesian_signal:
  window 60m,
  verify if signal_cost >= 250 and sum >= 1000`,
    fixedSource: `rule bayesian_signal:
  window 60m,
  verify if signal_cost >= 250 and sum >= 1000`,
    explanation:
      'Single-crossing signaling cost makes mimicking honest actors strictly unprofitable for fraudsters while remaining cheap for legitimate participants.',
    fixExplanation:
      'Separating Perfect Bayesian Equilibrium confirmed: honest types clear, fraudster types self-select out.'
  }
];

const VALID_FIELDS = new Set([
  'count',
  'sum',
  'max',
  'min',
  'rate',
  'bid',
  'signal_cost',
  'utilization'
]);

const VALID_OPS = new Set(['>=', '<=', '>', '<', '==', '!=']);
const VALID_ACTIONS = new Set(['flag', 'block', 'verify', 'award', 'penalize']);

function detectMechanismKind(name: string, conditions: Condition[]): NomosRule['mechanismKind'] {
  const lower = name.toLowerCase();
  if (lower.includes('structur') || lower.includes('smurf')) return 'structuring';
  if (lower.includes('veloc') || lower.includes('rate')) return 'velocity';
  if (lower.includes('credit') || lower.includes('util')) return 'credit';
  if (lower.includes('vcg') || lower.includes('auction') || conditions.some((c) => c.field === 'bid'))
    return 'auction';
  if (lower.includes('signal') || conditions.some((c) => c.field === 'signal_cost'))
    return 'signaling';
  return 'custom';
}

export function parseNomosRule(source: string): ParseResult {
  const errors: ParseResult['errors'] = [];
  const trimmed = source.trim();

  if (!trimmed) {
    return {
      ok: false,
      errors: [{ line: 1, col: 1, message: 'Empty rule specification.' }],
      horizon: 'Repeated',
      payoff: 'GeneralSum'
    };
  }

  const normalized = trimmed.replace(/\n/g, ' ').replace(/\s+/g, ' ');
  const headerMatch = normalized.match(/^rule\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.*)$/);
  if (!headerMatch) {
    return {
      ok: false,
      errors: [{ line: 1, col: 1, message: 'Expected `rule <name>: window <Nm>, <action> if <cond>`' }],
      horizon: 'Repeated',
      payoff: 'GeneralSum'
    };
  }

  const name = headerMatch[1];
  const body = headerMatch[2];

  const windowMatch = body.match(/window\s+(\d+(?:\.\d+)?)\s*(m|s|h)?\s*,/i);
  if (!windowMatch) {
    errors.push({ line: 2, col: 3, message: 'Missing `window <duration>m,` clause.' });
  }
  const rawNum = windowMatch ? parseFloat(windowMatch[1]) : 10;
  const unit = (windowMatch?.[2] ?? 'm').toLowerCase();
  const windowMinutes = unit === 'h' ? rawNum * 60 : unit === 's' ? rawNum / 60 : rawNum;
  if (windowMatch && (!Number.isFinite(windowMinutes) || windowMinutes < 0 || windowMinutes > 10_000_000)) {
    errors.push({
      line: 2,
      col: 3,
      message: 'Window duration must be finite and at most 10,000,000 minutes.'
    });
  }

  const actionMatch = body.match(/\b(flag|block|verify|award|penalize)\s+if\s+(.+)$/i);
  if (!actionMatch) {
    errors.push({
      line: 3,
      col: 3,
      message: 'Missing `<flag|block|verify|award|penalize> if <conditions>` clause.'
    });
  }

  const action = (actionMatch?.[1]?.toLowerCase() ?? 'flag') as NomosRule['action'];
  if (!VALID_ACTIONS.has(action)) {
    errors.push({ line: 3, col: 3, message: `Unknown action '${action}'.` });
  }

  const conditions: Condition[] = [];
  if (actionMatch) {
    const parts = actionMatch[2].split(/\s+and\s+/i);
    for (const part of parts) {
      const m = part.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(>=|<=|>|<|==|!=)\s*(-?\d+(?:\.\d+)?)$/);
      if (!m) {
        errors.push({ line: 3, col: 10, message: `Invalid condition syntax: \`${part.trim()}\`` });
        continue;
      }
      const field = m[1].toLowerCase();
      const op = m[2];
      const value = parseFloat(m[3]);
      if (!VALID_FIELDS.has(field)) {
        errors.push({
          line: 3,
          col: 10,
          message: `Unknown telemetry field \`${field}\` (expected count, sum, max, min, rate, bid, signal_cost, utilization).`
        });
      }
      if (!VALID_OPS.has(op)) {
        errors.push({ line: 3, col: 10, message: `Unsupported operator \`${op}\`.` });
      }
      conditions.push({
        field: field as Condition['field'],
        op: op as Condition['op'],
        value
      });
    }
  }

  const mechanismKind = detectMechanismKind(name, conditions);
  const horizon = mechanismKind === 'auction' ? 'OneShot' : 'Repeated';

  if (errors.length > 0) {
    return { ok: false, errors, horizon, payoff: 'GeneralSum' };
  }

  return {
    ok: true,
    errors: [],
    horizon,
    payoff: 'GeneralSum',
    rule: {
      name,
      windowMinutes,
      conditions,
      action,
      raw: source,
      mechanismKind
    }
  };
}

export function highlightNomosLine(line: string): Array<{ text: string; color: string }> {
  const tokens: Array<{ text: string; color: string }> = [];
  const regex =
    /(\brule\b|\bwindow\b|\bif\b|\band\b|\bflag\b|\bblock\b|\bverify\b|\baward\b|\bpenalize\b|\bcount\b|\bsum\b|\bmax\b|\bmin\b|\brate\b|\bbid\b|\bsignal_cost\b|\butilization\b|>=|<=|==|!=|>|<|:|,|\d+(?:\.\d+)?[msh]?|[a-zA-Z_][a-zA-Z0-9_]*|\s+|.)/g;

  let m: RegExpExecArray | null;
  while ((m = regex.exec(line)) !== null) {
    const t = m[0];
    let color = '#0F172A';
    if (/^(rule|window|if|and)$/.test(t)) color = '#7C3AED';
    else if (/^(flag|block|verify|award|penalize)$/.test(t)) color = '#B45309';
    else if (/^(count|sum|max|min|rate|bid|signal_cost|utilization)$/.test(t)) color = '#0284C7';
    else if (/^(>=|<=|==|!=|>|<)$/.test(t)) color = '#BE123C';
    else if (/^\d+(?:\.\d+)?[msh]?$/.test(t)) color = '#047857';
    else if (t === ':' || t === ',') color = '#64748B';
    tokens.push({ text: t, color });
  }
  return tokens;
}
