import { describe, expect, it } from 'vitest';
import { runAdversarialFuzzer } from './fuzzer';
import { parseNomosRule, RULE_PRESETS } from './nomosDsl';
import { buildDeepSpaceReportHtml } from './reportExport';
import { computeFolkCriticalDelta, runRepeatedGame } from './strategies';

function makeFixture(presetId: string, useFixed = false) {
  const preset = RULE_PRESETS.find((p) => p.id === presetId)!;
  const source = useFixed ? preset.fixedSource : preset.source;
  const rule = parseNomosRule(source).rule!;
  const fuzz = runAdversarialFuzzer(rule, presetId);
  const delta = 0.85;
  const penalty = 1.0;
  const rounds = runRepeatedGame('titForTat', 'adaptiveSmurfer', delta, 24, penalty);
  const criticalDelta = computeFolkCriticalDelta(penalty);

  return {
    ruleName: rule.name,
    ruleSource: source,
    params: { delta, penalty, structuringThreshold: 10000 },
    fuzz,
    s1: 'titForTat' as const,
    s2: 'adaptiveSmurfer' as const,
    rounds,
    criticalDelta
  };
}

describe('buildDeepSpaceReportHtml', () => {
  it('generates valid HTML/SVG markup with rule name, phase portrait paths, and exploit trace', () => {
    const fixture = makeFixture('structuring', false);
    const html = buildDeepSpaceReportHtml(fixture);

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('</html>');
    expect(html).toContain(fixture.ruleName);
    expect(html).toContain('Exploitable — Counterexample Found');
    expect(html).toContain('Tit-for-Tat vs Adaptive Smurfer');
    expect(html).toContain('0.85');
    expect(html).toContain(fixture.criticalDelta.toFixed(2));
    expect(html).toContain('$7,820');

    // Non-empty phase portrait path (both Pareto frontier and strategy trajectory)
    const pathMatches = [...html.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
    expect(pathMatches.length).toBeGreaterThanOrEqual(2);
    for (const d of pathMatches) {
      expect(d.trim().length).toBeGreaterThan(5);
      expect(d).toMatch(/^M\s+/);
    }

    // Exploit trace contains counterexample TX nodes
    expect(html).toContain('SHRUNK COUNTEREXAMPLE (2 TXs)');
    expect(html).toContain('TX #1');
    expect(html).toContain('TX #2');
    expect(html).toContain('$4,600');
  });

  it('uses clean Paper & Prism Lab light-theme styling with no dark obsidian leftovers', () => {
    const vulnHtml = buildDeepSpaceReportHtml(makeFixture('structuring', false));
    const fixedHtml = buildDeepSpaceReportHtml(makeFixture('structuring', true));

    for (const html of [vulnHtml, fixedHtml]) {
      expect(html).toContain('NOMOS // PAPER &amp; PRISM LAB REPORT');
      expect(html).toContain('background: #F5F7FB');
      expect(html).toContain('color: #0F172A');
      expect(html).toContain('background: #FFFFFF');
      expect(html).toContain('background: #F0F4FA');
      expect(html).not.toContain('#0b0e14');
      expect(html).not.toContain('#101622');
      expect(html).not.toContain('#080b10');
    }

    expect(vulnHtml).toContain('background:#FFF1F2');
    expect(fixedHtml).toContain('background:#ECFDF5');
  });

  it('renders verification proof card when rule is IncentiveCompatible', () => {
    const fixture = makeFixture('structuring', true);
    const html = buildDeepSpaceReportHtml(fixture);

    expect(html).toContain('IncentiveCompatible — Verified');
    expect(html).toContain('PROOF OK');
    expect(html).toContain('0 profitable deviations');
    expect(html).not.toContain('SHRUNK COUNTEREXAMPLE');
  });

  it('escapes XML/HTML special characters in ruleName and ruleSource to prevent markup injection', () => {
    const fixture = makeFixture('structuring', false);
    fixture.ruleName = `<script>alert("xss")</script> & 'rule'`;
    fixture.ruleSource = `rule test: window 10m, flag if count < 3 and sum > 100`;
    const html = buildDeepSpaceReportHtml(fixture);

    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;rule&#39;');
    expect(html).toContain('count &lt; 3 and sum &gt; 100');
    expect(html).toContain('overflow-wrap: anywhere');
  });

  it('dynamically widens exploit tree SVG viewBox for 4 TXs and renders full summary outside SVG', () => {
    const fixture = makeFixture('velocity', false);
    const html = buildDeepSpaceReportHtml(fixture);

    const exploitSection = html.split('<h2>Exploit Tree / Verification Trace</h2>')[1] ?? '';
    const exploitSvgMatch = exploitSection.match(/<svg viewBox="0 0 (\d+) \d+"/);
    expect(exploitSvgMatch).toBeTruthy();
    const width = Number(exploitSvgMatch![1]);
    // TX #4 is centered at x = 76 + 3*140 = 496 with right edge at 544
    expect(width).toBeGreaterThanOrEqual(544);
    expect(exploitSection).toContain(`<p style="margin:10px 0 0;font-family:'JetBrains Mono',monospace;font-size:11px;color:#526074;line-height:1.5;overflow-wrap:anywhere;">${fixture.fuzz.summary}</p>`);
  });
});
