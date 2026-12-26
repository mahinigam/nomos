# NOMOS

**Break your own rules before rational attackers do.**

NOMOS is an adversarial mechanism-design and fraud-economics DSL built on a pure functional Haskell engine with an interactive React + Three.js visual lab. You write policy rules in concise `.nomos` syntax, pit coinductive game-theoretic strategies against each other over infinite horizons, and let QuickCheck act as an automated red team that discovers profitable deviations and shrinks them down to minimal exploit traces.

<p align="center">
  <a href="https://nomos-lab.vercel.app/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/manifold-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./assets/manifold-light.svg" />
      <img alt="NOMOS 3D Payoff Manifold — Stacked Isometric Ridge Art showing Pareto Ridge, Nash Equilibrium, Exploit Valley, and Repeated-Game Orbit" src="./assets/manifold-light.svg" width="100%" />
    </picture>
  </a>
</p>

<p align="center">
  <sub>Interactive 3D playground live at <a href="https://nomos-lab.vercel.app/"><strong>nomos-lab.vercel.app</strong></a> · Generated directly from NOMOS&rsquo;s <code>evalManifold</code> equation</sub>
</p>

---

## What It Can Do

- **3D Mechanism Orbit** — An interactive Three.js payoff manifold visualizing the Pareto cooperation ridge, the one-shot Nash equilibrium plateau, and the exploit temptation canyon as you scrub the discount factor (δ), penalty weight, and structuring threshold in real time.
- **`.nomos` DSL Editor & Animated Red-Team Shrinker** — Write or load policy presets (`disvent_structuring`, `credit_cutoff`, `velocity_check`, `vcg_auction`, `signaling_game`), launch the adversarial fuzzer, watch a bloated exploit trace shrink step-by-step down to a minimal smurfing attack, and harden the rule to see its status flip from `Unverified` to `IncentiveCompatible`.
- **Coinductive Mealy Machine Arena** — Step two pure state-machine strategies (`tit-for-tat`, `grim-trigger`, `pavlov`, `always-cooperate`, `always-defect`, `adaptive-smurfer`) against each other round by round, with live SVG state-transition diagrams and Folk Theorem critical discount factor (δ*) checks.
- **Standalone SVG + HTML Report Export** — Generate self-contained Deep Space / Studio verification reports embedding phase portraits, exploit trace charts, and rule metadata directly from the web lab or the Haskell CLI (`nomos export`).
- **Pure-FP Haskell Verification Engine** — A modular library (`Nomos.Types`, `Nomos.Strategy`, `Nomos.Game`, `Nomos.DSL`, `Nomos.Fuzzer`, `Nomos.Report`) and CLI providing Megaparsec parsing, lazy infinite-horizon evaluation, VCG second-price auction checks, Spence signaling separation checks, and deterministic QuickCheck fuzzing.

---

## What It Is Useful For

- **Stress-testing AML / fraud structuring rules before attackers do** — Catch split-transaction smurfing gaps (e.g., Disvent's `count >= 3 and sum >= 9000 and max < 10000` rule allowing two `$4,500` transfers to slip under the wire unflagged).
- **Auditing credit cutoffs & velocity limits** — Test whether penalties and window caps actually deter strategic manipulation rather than rewarding threshold gaming.
- **Verifying auction incentive compatibility** — Compare first-price auctions (which reward strategic bid shading) against Vickrey-Clarke-Groves (VCG) second-price auctions (where truthful bidding is a dominant strategy).
- **Teaching game theory interactively** — Turn static payoff matrices into manipulable 3D terrain, animated state machines, and live δ vs. δ* cooperation thresholds.
- **Separating Nash stability from Pareto optimality** — Make it impossible to mistake a stable-but-miserable equilibrium (mutual defection) for a socially efficient outcome (mutual cooperation).

---

## Why Haskell — and Why *Only* Haskell

NOMOS could have been written as a pile of scripts in any language. It wouldn't be the same abstraction. Every core feature of NOMOS maps 1-to-1 to a property of Haskell's semantics and type system that collapses into brittle workarounds elsewhere.

### 1. Coinductive Mealy machines as pure infinite-memory strategies

In `Nomos.Strategy`, a strategy is a single `newtype`:

```haskell
newtype Strategy i o = Strategy
  { step :: i -> (o, Strategy i o)
  }
```

A strategy takes an observation `i` and returns an action `o` *alongside its own continuation*. Memory lives in the closure returned by `step`, with **zero mutable global state**. You can fork a strategy mid-game, replay it against ten opponents in parallel, inspect its counterfactual branches, or pass `titForTat` and `grimTrigger` around as ordinary values without ever worrying about a forgotten `.reset()` call corrupting round 14.

### 2. Laziness makes infinite games first-class values

Game theory is full of genuinely infinite objects: infinitely repeated Prisoner's Dilemmas and discounted payoff sums $\sum_{t=0}^{\infty} \delta^t u_i(a_t)$. In `Nomos.Game`, `playStream` produces a literally infinite list of rounds:

```haskell
playStream :: Game 'Repeated p
           -> RepeatedStrategy
           -> RepeatedStrategy
           -> [(Action, Action, PayoffPair)]
```

Because Haskell is non-strict, `playStream` never loops or allocates an arbitrary horizon upfront. `playRounds` simply takes a finite prefix, and `discountedSumTol` consumes the stream lazily until the discount tail $\delta^t$ drops below a tolerance. The mathematical definition *is* the executable program.

### 3. QuickCheck as an automated Nash-equilibrium fuzzer

Unit tests check the attacks you already thought of. Property-based testing searches for the ones you missed. In `Nomos.Fuzzer`, `prop_noProfitableDeviation` states the safety invariant, `genAttackSeq` synthesizes adversarial transaction bursts, and `shrinkTxSeq` aggressively drops transactions, trims dollar amounts, and tightens timestamps toward `t = 0`. Instead of handing you a noisy 5-transaction failure dump, QuickCheck *invents* a rational deviation and shrinks it down to the minimal smurfing exploit that still breaks your rule.

### 4. Megaparsec turns policy prose directly into typed ASTs

`Nomos.DSL` uses composable Megaparsec parser combinators to parse human-readable rules like:

```nomos
rule structuring: window 10m, flag if count >= 3 and sum >= 9000 and max < 10000
```

straight into the typed `RuleExpr` ADT—complete with precise source-span error messages, round-trip pretty-printing (`prettyRule`), and automated rule hardening (`fixRule`). There is no fragile regex layer between what a compliance analyst writes and what the fuzzer executes.

### 5. GADTs & phantom types make category errors uncompilable

In `Nomos.Types`, `DataKinds` and `GADTs` encode core game-theoretic distinctions right into the type checker:

- `Horizon`: `'OneShot` vs. `'Repeated`
- `PayoffClass`: `'ZeroSum` vs. `'GeneralSum`
- `VerificationStatus`: `'Unverified` vs. `'IncentiveCompatible`
- `AgentType` (in `Nomos.Strategy`): `'Honest` vs. `'Fraudster`

```haskell
data Mechanism (v :: VerificationStatus) where
  RawMechanism      :: RuleExpr -> Mechanism 'Unverified
  VerifiedMechanism :: RuleExpr -> String -> Mechanism 'IncentiveCompatible
```

A function that expects a `Game 'Repeated 'GeneralSum` or a `Mechanism 'IncentiveCompatible` literally **cannot** be called with a one-shot matrix or an unverified rule. You cannot conflate Nash stability with Pareto optimality—or ship an unverified policy where a verified one is required—because GHC rejects the program before it runs.

### 6. Purity & referential transparency make exploits reproducible

Adversarial security findings are worthless if you can't replay them. Because every strategy transition, payoff calculation, parser run, and deterministic fuzzing pass (`fuzzRuleDeterministic seed`) is pure and referentially transparent, identical inputs always yield the exact same counterexample trace, the exact same shrunk exploit, and the exact same SVG report. No hidden clocks, no ambient RNG drift, no side effects.

### Why Python / JS / Java / Go fall short here

| Requirement | Python / JS | Java / Go | Haskell |
| :--- | :--- | :--- | :--- |
| **Infinite repeated games** | Eager evaluation forces hardcoded `for _ in range(N)` truncation hacks. | Same eager loops and manual buffer caps. | Lazy infinite streams (`playStream`) evaluated strictly on demand. |
| **Stateful strategies** | Mutable `self.triggered` flags leak across replays and counterfactual branches. | Boilerplate classes/structs with manual `.clone()` or `.reset()`. | Coinductive `Strategy i o` continuations; zero mutable state. |
| **Exploit discovery** | Hand-written unit tests miss strategic deviations you didn't anticipate. | Fuzzers rarely come with domain-aware trace shrinking built in. | QuickCheck generates adversarial bursts and shrinks them to minimal counterexamples. |
| **Type-level separation** | Weak/dynamic typing easily blurs `OneShot` vs `Repeated` or Nash vs Pareto. | No native GADTs/DataKinds; status degrades to runtime strings or booleans. | GADTs + phantom types enforce `Unverified` vs `IncentiveCompatible` at compile time. |

---

## Quickstart

### Interactive Web Lab

```bash
npm --prefix web install
npm --prefix web run dev
```

Build the production bundle:

```bash
npm --prefix web run build
```

Run the web test suite (Vitest, when configured in `web/`):

```bash
npx --prefix web vitest run
```

### Haskell Engine & CLI

Build the library, CLI executable, and run the automated QuickCheck/unit test suite (`test/Spec.hs`):

```bash
cabal build
cabal test
```

Run NOMOS CLI commands against the included `.nomos` examples:

```bash
# Parse a policy rule (add --json for machine-readable output)
cabal run nomos -- parse examples/disvent_structuring.nomos

# Fuzz a rule deterministically and print the shrunk exploit trace
cabal run nomos -- fuzz examples/disvent_structuring.nomos --seed 42

# Pit two coinductive Mealy machine strategies against each other
cabal run nomos -- play tit-for-tat adaptive-smurfer --rounds 20 --delta 0.90

# Compare VCG (second-price) vs first-price auctions
cabal run nomos -- auction --format vcg --reserve 100 --bids "alice:120,bob:95,carol:70"

# Export a standalone SVG + HTML report
cabal run nomos -- export examples/disvent_structuring.nomos report.html --delta 0.90
```

Available strategies: `tit-for-tat`, `grim-trigger`, `pavlov`, `always-cooperate`, `always-defect`, `adaptive-smurfer`.

---

## Project Structure

```text
nomos.cabal                # Package, library, executable, and test-suite definitions
src/Nomos/
  Types.hs                 # GADTs, phantom kinds, RuleExpr AST, Mechanism types
  Strategy.hs              # Coinductive Mealy machines & Bayesian signaling types
  Game.hs                  # Lazy repeated-game streams, Folk Theorem δ*, VCG auctions
  DSL.hs                   # Megaparsec parser, pretty-printer, evaluator, fixRule
  Fuzzer.hs                # QuickCheck adversarial generator & smart trace shrinker
  Report.hs                # Standalone SVG + HTML report generator & JSON formatters
app/Main.hs                # CLI entry point (parse, fuzz, play, auction, export)
test/Spec.hs               # Automated Haskell & QuickCheck test suite
examples/*.nomos           # Sample policy rules (Disvent, credit, velocity, VCG, signaling)
web/                       # React + TypeScript + Three.js interactive lab
```
