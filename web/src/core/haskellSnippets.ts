export interface HaskellSnippet {
  id: string;
  moduleName: string;
  filename: string;
  description: string;
  code: string;
}

export const HASKELL_SNIPPETS: HaskellSnippet[] = [
  {
    id: 'types',
    moduleName: 'Nomos.Types',
    filename: 'src/Nomos/Types.hs',
    description: 'GADTs & phantom types enforce horizon, payoff class, and verification status at compile time.',
    code: `{-# LANGUAGE DataKinds, GADTs, KindSignatures #-}
module Nomos.Types where

data Horizon = OneShot | Repeated
data Payoff  = ZeroSum | GeneralSum
data Proof   = Unverified | IncentiveCompatible

data Mechanism (h :: Horizon) (p :: Payoff) (v :: Proof) where
  StageGame    :: PayoffMatrix -> Mechanism 'OneShot p 'Unverified
  RepeatedGame :: Double -> Mechanism 'OneShot p v
               -> Mechanism 'Repeated p v
  VerifiedRule :: Rule -> ProofCertificate
               -> Mechanism h 'GeneralSum 'IncentiveCompatible`
  },
  {
    id: 'strategy',
    moduleName: 'Nomos.Strategy',
    filename: 'src/Nomos/Strategy.hs',
    description: 'Coinductive Mealy machines model infinite repeated-game strategies with zero mutable state.',
    code: `module Nomos.Strategy where

newtype Strategy i o = Strategy
  { step :: i -> (o, Strategy i o) }

titForTat :: Strategy Action Action
titForTat = Strategy $ \\opp -> (opp, titForTat)

grimTrigger :: Strategy Action Action
grimTrigger = trust
  where
    trust = Strategy $ \\case
      Defect    -> (Defect, betrayed)
      Cooperate -> (Cooperate, trust)
    betrayed = Strategy $ \\_ -> (Defect, betrayed)

discountedSum :: Double -> [Double] -> Double
discountedSum delta =
  sum . zipWith (\\t u -> (delta ** t) * u) [0..]`
  },
  {
    id: 'dsl',
    moduleName: 'Nomos.DSL',
    filename: 'src/Nomos/DSL.hs',
    description: 'Megaparsec combinator grammar parses .nomos compliance rules into typed AST nodes.',
    code: `module Nomos.DSL where

-- rule structuring:
--   window 10m,
--   flag if count >= 3 and sum >= 9000 and max < 10000

ruleParser :: Parser Rule
ruleParser = do
  symbol "rule"
  name   <- identifier <* symbol ":"
  win    <- symbol "window" *> duration <* symbol ","
  action <- actionParser <* symbol "if"
  conds  <- conditionParser \`sepBy1\` symbol "and"
  pure (Rule name win conds action)`
  },
  {
    id: 'fuzzer',
    moduleName: 'Nomos.Fuzzer',
    filename: 'src/Nomos/Fuzzer.hs',
    description: 'QuickCheck generates rational split-transaction sequences and shrinks exploits to minimal traces.',
    code: `module Nomos.Fuzzer where

prop_noProfitableDeviation :: Rule -> TxSequence -> Property
prop_noProfitableDeviation rule seq@(TxSequence txs) =
  let total   = sum (map txAmount txs)
      flagged = evaluateRule rule txs
  in  (total >= 9000 && all (< 10000) (map txAmount txs))
        ==> counterexample (renderExploit seq) flagged

-- Smart shrinker collapses 6-tx noise into:
--   [ Tx $4600 @ 0m, Tx $4600 @ 8m ]`
  }
];
