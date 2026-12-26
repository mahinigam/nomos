import { describe, expect, it } from 'vitest';
import { highlightNomosLine, parseNomosRule, RULE_PRESETS } from './nomosDsl';

describe('RULE_PRESETS', () => {
  it('contains all 5 expected presets with unique IDs and titles', () => {
    const titles = RULE_PRESETS.map((p) => p.title);
    expect(titles).toEqual([
      'Disvent Structuring',
      'Velocity Check',
      'Credit Cutoff',
      'VCG Auction',
      'Signaling Cost Game'
    ]);

    const ids = new Set(RULE_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(5);
  });

  it.each(RULE_PRESETS)('parses preset "$title" source and fixedSource cleanly', (preset) => {
    const parsedSource = parseNomosRule(preset.source);
    expect(parsedSource.ok).toBe(true);
    expect(parsedSource.errors).toEqual([]);
    expect(parsedSource.rule).toBeDefined();
    expect(parsedSource.horizon).toBe(preset.horizon);
    expect(parsedSource.payoff).toBe(preset.payoff);

    const parsedFixed = parseNomosRule(preset.fixedSource);
    expect(parsedFixed.ok).toBe(true);
    expect(parsedFixed.errors).toEqual([]);
    expect(parsedFixed.rule).toBeDefined();
    expect(parsedFixed.rule?.name.length).toBeGreaterThan(0);
    expect(parsedFixed.rule?.conditions.length).toBeGreaterThan(0);
  });

  it('produces hardened patch transformations for exploitable presets', () => {
    const structuring = RULE_PRESETS.find((p) => p.id === 'structuring')!;
    const sOrig = parseNomosRule(structuring.source).rule!;
    const sFix = parseNomosRule(structuring.fixedSource).rule!;
    expect(sFix.windowMinutes).toBeGreaterThan(sOrig.windowMinutes);
    expect(sFix.action).toBe('block');
    expect(sFix.conditions.find((c) => c.field === 'count')?.value).toBeLessThan(
      sOrig.conditions.find((c) => c.field === 'count')!.value
    );
    expect(sFix.conditions.find((c) => c.field === 'sum')?.value).toBeLessThan(
      sOrig.conditions.find((c) => c.field === 'sum')!.value
    );

    const velocity = RULE_PRESETS.find((p) => p.id === 'velocity')!;
    const vOrig = parseNomosRule(velocity.source).rule!;
    const vFix = parseNomosRule(velocity.fixedSource).rule!;
    expect(vFix.windowMinutes).toBeGreaterThan(vOrig.windowMinutes);
    expect(vFix.action).toBe('block');
    expect(vFix.conditions.some((c) => c.field === 'sum')).toBe(true);

    const credit = RULE_PRESETS.find((p) => p.id === 'credit')!;
    const cOrig = parseNomosRule(credit.source).rule!;
    const cFix = parseNomosRule(credit.fixedSource).rule!;
    expect(cFix.action).toBe('penalize');
    expect(cFix.conditions.find((c) => c.field === 'utilization')?.value).toBeLessThan(
      cOrig.conditions.find((c) => c.field === 'utilization')!.value
    );
  });

  it('keeps already incentive-compatible presets unchanged when patched', () => {
    const auction = RULE_PRESETS.find((p) => p.id === 'auction')!;
    expect(auction.fixedSource).toBe(auction.source);

    const signaling = RULE_PRESETS.find((p) => p.id === 'signaling')!;
    expect(signaling.fixedSource).toBe(signaling.source);
  });
});

describe('parseNomosRule — valid custom rules & units', () => {
  it('parses seconds, minutes, and hours window durations accurately', () => {
    const secRule = parseNomosRule('rule sec_test: window 90s, flag if count >= 2');
    expect(secRule.ok).toBe(true);
    expect(secRule.rule?.windowMinutes).toBeCloseTo(1.5, 6);

    const minRule = parseNomosRule('rule min_test: window 15m, block if sum > 1000');
    expect(minRule.ok).toBe(true);
    expect(minRule.rule?.windowMinutes).toBe(15);

    const hrRule = parseNomosRule('rule hr_test: window 2h, verify if rate <= 3.5');
    expect(hrRule.ok).toBe(true);
    expect(hrRule.rule?.windowMinutes).toBe(120);

    const unitlessRule = parseNomosRule('rule unitless_test: window 20, award if bid == 100');
    expect(unitlessRule.ok).toBe(true);
    expect(unitlessRule.rule?.windowMinutes).toBe(20);
  });

  it('accepts all valid fields, operators, and actions', () => {
    const src = `rule custom_all:
      window 30m,
      penalize if count >= 1 and sum <= 50000 and max < 10000 and min > 0 and rate != 0 and bid == 42 and signal_cost >= 100 and utilization <= 80`;
    const res = parseNomosRule(src);
    expect(res.ok).toBe(true);
    expect(res.rule?.mechanismKind).toBe('auction'); // bid field classifies as auction
    expect(res.horizon).toBe('OneShot');
    expect(res.rule?.action).toBe('penalize');
    expect(res.rule?.conditions).toHaveLength(8);
  });

  it('classifies mechanism kinds from rule name and condition fields', () => {
    expect(parseNomosRule('rule smurf_guard: window 10m, flag if count >= 2').rule?.mechanismKind).toBe(
      'structuring'
    );
    expect(parseNomosRule('rule rate_shield: window 5m, flag if rate >= 3').rule?.mechanismKind).toBe(
      'velocity'
    );
    expect(parseNomosRule('rule util_guard: window 10m, flag if utilization >= 90').rule?.mechanismKind).toBe(
      'credit'
    );
    expect(parseNomosRule('rule generic_bid: window 1m, award if bid >= 1').rule?.mechanismKind).toBe(
      'auction'
    );
    expect(parseNomosRule('rule generic_sig: window 10m, verify if signal_cost >= 50').rule?.mechanismKind).toBe(
      'signaling'
    );
    expect(parseNomosRule('rule my_custom: window 10m, flag if count >= 5 and sum >= 100').rule?.mechanismKind).toBe(
      'custom'
    );
  });
});

describe('parseNomosRule — edge values', () => {
  it('handles zero thresholds and zero window duration', () => {
    const res = parseNomosRule('rule zero_edge: window 0m, block if count >= 0 and sum >= 0 and max > 0');
    expect(res.ok).toBe(true);
    expect(res.rule?.windowMinutes).toBe(0);
    expect(res.rule?.conditions.map((c) => c.value)).toEqual([0, 0, 0]);
  });

  it('handles huge rolling windows and large decimal thresholds', () => {
    const res = parseNomosRule('rule huge_window: window 100000h, flag if sum >= 999999999.75');
    expect(res.ok).toBe(true);
    expect(res.rule?.windowMinutes).toBe(6_000_000);
    expect(res.rule?.conditions[0].value).toBeCloseTo(999_999_999.75, 2);
  });

  it('handles negative condition values / penalties', () => {
    const res = parseNomosRule('rule negative_edge: window 10m, penalize if sum >= -500 and min < -12.5');
    expect(res.ok).toBe(true);
    expect(res.rule?.conditions[0].value).toBe(-500);
    expect(res.rule?.conditions[1].value).toBe(-12.5);
  });

  it('rejects negative window durations as invalid syntax', () => {
    const res = parseNomosRule('rule bad_win: window -5m, flag if count >= 1');
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.message.includes('window'))).toBe(true);
  });

  it('rejects absurdly large or non-finite window durations', () => {
    const absurd = parseNomosRule('rule absurd_win: window 99999999999999999999999999m, flag if count >= 1');
    expect(absurd.ok).toBe(false);
    expect(absurd.errors.some((e) => e.message.includes('finite'))).toBe(true);
  });
});

describe('parseNomosRule — invalid syntax diagnostics', () => {
  it('returns clear diagnostic for empty or whitespace input', () => {
    const res = parseNomosRule('   \n\t  ');
    expect(res.ok).toBe(false);
    expect(res.errors).toEqual([{ line: 1, col: 1, message: 'Empty rule specification.' }]);
  });

  it('returns clear diagnostic for missing rule header', () => {
    const res = parseNomosRule('window 10m, flag if count >= 3');
    expect(res.ok).toBe(false);
    expect(res.errors[0].line).toBe(1);
    expect(res.errors[0].message).toContain('Expected `rule <name>:');
  });

  it('returns diagnostic for missing window clause', () => {
    const res = parseNomosRule('rule missing_win: flag if count >= 3');
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.message.includes('Missing `window'))).toBe(true);
  });

  it('returns diagnostic for missing or unknown action clause', () => {
    const res = parseNomosRule('rule bad_action: window 10m, explode if count >= 3');
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.message.includes('Missing `<flag|block|verify|award|penalize>'))).toBe(true);
  });

  it('returns diagnostic for malformed condition syntax', () => {
    const res = parseNomosRule('rule bad_cond: window 10m, flag if count === 3');
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.message.includes('Invalid condition syntax'))).toBe(true);
  });

  it('returns diagnostic for unknown telemetry field', () => {
    const res = parseNomosRule('rule unknown_field: window 10m, flag if latency >= 250');
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.message.includes('Unknown telemetry field `latency`'))).toBe(true);
  });

  it('accumulates multiple errors when both window and condition are invalid', () => {
    const res = parseNomosRule('rule multi_err: flag if bogus >= abc');
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('highlightNomosLine', () => {
  it('losslessly tokenizes lines so joined tokens equal original input', () => {
    const lines = [
      'rule structuring:',
      '  window 10m,',
      '  flag if count >= 3 and sum >= 9000 and max < 10000'
    ];
    for (const line of lines) {
      const tokens = highlightNomosLine(line);
      expect(tokens.map((t) => t.text).join('')).toBe(line);
      expect(tokens.every((t) => t.color.startsWith('#'))).toBe(true);
    }
  });
});
