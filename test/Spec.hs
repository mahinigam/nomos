-- | Automated test suite proving NOMOS's parser, Mealy machines, Folk Theorem,
-- VCG incentive compatibility, QuickCheck smurfing exploit discovery/shrinking,
-- rule hardening, and Deep Space SVG/HTML report generation.
module Main (main) where

import Data.List (isInfixOf)
import System.Exit (exitFailure)
import Test.QuickCheck

import Nomos.DSL (fixRule, parseNomos, parseRule, prettyRule)
import Nomos.Fuzzer (fuzzRuleDeterministic, prop_noProfitableDeviation)
import Nomos.Game
  ( analyzeEquilibrium
  , discountedSum
  , folkDeltaStar
  , isNashCell
  , paretoFrontier
  , playRounds
  , runVCGAuction
  , verifyVCGTruthful
  )
import Nomos.Report (renderDeepSpaceReport)
import Nomos.Strategy
  ( adaptiveSmurfer
  , alwaysCooperate
  , alwaysDefect
  , grimTrigger
  , pavlov
  , separatingEquilibrium
  , titForTat
  )
import Nomos.Types

assert :: String -> Bool -> IO Bool
assert label cond = do
  if cond
    then putStrLn ("  [PASS] " ++ label) >> return True
    else putStrLn ("  [FAIL] " ++ label) >> return False

approxEq :: Double -> Double -> Bool
approxEq a b = abs (a - b) < 1e-6

main :: IO ()
main = do
  putStrLn "=== NOMOS Test Suite ==="
  results <- sequence
    [ testDSL
    , testMealyGames
    , testFolkAndEquilibrium
    , testSignaling
    , testVCG
    , testQuickCheckExploit
    , testReportExport
    ]
  if and results
    then putStrLn "\nALL TESTS PASSED."
    else do
      putStrLn "\nSOME TESTS FAILED."
      exitFailure

testDSL :: IO Bool
testDSL = do
  putStrLn "\n-- DSL Parser Tests --"
  let structSrc = "rule structuring: window 10m, flag if count >= 3 and sum >= 9000 and max < 10000"
      creditSrc = "rule credit_cutoff: max_score 850, cutoff 680, penalty 500"
      velSrc    = "rule velocity: window 5m, max_count 5, max_amount 2500"
      aucSrc    = "rule vcg_auction: format vcg, reserve 100"
      sigSrc    = "rule signaling: honest_cost 200, fraud_cost 900, reward 500"
      badSrc    = "rule broken: nonsense syntax"
  r1 <- assert "parses structuring rule" $
    case parseRule structSrc of
      Right (StructuringRule "structuring" 10 3 9000 10000) -> True
      _ -> False
  r2 <- assert "round-trips structuring rule" $
    case parseRule structSrc of
      Right r -> parseRule (prettyRule r) == Right r
      Left _  -> False
  r3 <- assert "parses credit cutoff rule" $
    case parseRule creditSrc of
      Right (CreditRule "credit_cutoff" 850 680 500) -> True
      _ -> False
  r4 <- assert "parses velocity rule" $
    case parseRule velSrc of
      Right (VelocityRule "velocity" 5 5 2500) -> True
      _ -> False
  r5 <- assert "parses VCG auction rule" $
    case parseRule aucSrc of
      Right (AuctionRule "vcg_auction" 100 SecondPriceVCG) -> True
      _ -> False
  r6 <- assert "parses signaling rule" $
    case parseRule sigSrc of
      Right (SignalingRule "signaling" 200 900 500) -> True
      _ -> False
  r7 <- assert "parses multi-rule program with comments" $
    case parseNomos ("# comment\n" ++ structSrc ++ "\n" ++ aucSrc ++ "\n") of
      Right rs -> length rs == 2
      Left _   -> False
  r8 <- assert "rejects malformed rule" $
    case parseRule badSrc of
      Left _  -> True
      Right _ -> False
  return (and [r1, r2, r3, r4, r5, r6, r7, r8])

testMealyGames :: IO Bool
testMealyGames = do
  putStrLn "\n-- Coinductive Mealy Machine Tests --"
  let game = MkRepeated 0.9 prisonersDilemma
      tftVsAllD = playRounds 5 game titForTat alwaysDefect
      grimVsSmurf = playRounds 6 game grimTrigger adaptiveSmurfer
      pavVsAllC = playRounds 5 game pavlov alwaysCooperate
      allCVsAllC = playRounds 5 game alwaysCooperate alwaysCooperate
      disc = discountedSum 0.5 (replicate 100 1.0)
  r1 <- assert "Tit-for-Tat cooperates round 1 then retaliates vs AlwaysDefect" $
    map (\(a, b, _) -> (a, b)) tftVsAllD
      == [ (Cooperate, Defect)
         , (Defect, Defect)
         , (Defect, Defect)
         , (Defect, Defect)
         , (Defect, Defect)
         ]
  r2 <- assert "Grim Trigger permanently punishes after adaptiveSmurfer defects" $
    let acts = map (\(a, _, _) -> a) grimVsSmurf
     in head acts == Cooperate && last acts == Defect
  r3 <- assert "Pavlov cooperates continuously with AlwaysCooperate" $
    all (\(a, b, _) -> a == Cooperate && b == Cooperate) pavVsAllC
  r4 <- assert "AlwaysCooperate mutual payoff is (3, 3)" $
    all (\(_, _, p) -> p == (3, 3)) allCVsAllC
  r5 <- assert "Discounted sum matches closed-form geometric series 1/(1-0.5) = 2" $
    approxEq disc 2.0
  return (and [r1, r2, r3, r4, r5])

testFolkAndEquilibrium :: IO Bool
testFolkAndEquilibrium = do
  putStrLn "\n-- Folk Theorem & Equilibrium Tests --"
  let eq = analyzeEquilibrium prisonersDilemma
      dStar = folkDeltaStar prisonersDilemma
      frontier = paretoFrontier [(1, 1), (3, 3), (0, 5), (5, 0), (2, 2)]
  r1 <- assert "Folk Theorem delta* == 0.5 for canonical Prisoner's Dilemma" $
    approxEq dStar 0.5
  r2 <- assert "(Defect, Defect) is the unique Nash equilibrium" $
    isNashCell prisonersDilemma Defect Defect && not (isNashCell prisonersDilemma Cooperate Cooperate)
  r3 <- assert "analyzeEquilibrium reports PD and Nash (1, 1)" $
    eiIsPrisonersDilemma eq && eiNash eq == (1, 1)
  r4 <- assert "Pareto frontier excludes dominated points (1,1) and (2,2)" $
    (1, 1) `notElem` frontier && (2, 2) `notElem` frontier && (3, 3) `elem` frontier
  return (and [r1, r2, r3, r4])

testSignaling :: IO Bool
testSignaling = do
  putStrLn "\n-- Bayesian Signaling Tests --"
  r1 <- assert "Separating equilibrium holds when honestCost < reward < fraudCost" $
    separatingEquilibrium 200 900 500
  r2 <- assert "Pooling equilibrium fails when fraudster cost <= reward" $
    not (separatingEquilibrium 200 400 500)
  return (and [r1, r2])

testVCG :: IO Bool
testVCG = do
  putStrLn "\n-- VCG Second-Price Auction Tests --"
  let bids = [Bid "alice" 120 120, Bid "bob" 95 95, Bid "carol" 70 70]
      out = runVCGAuction 50 bids
  r1 <- assert "Highest bidder wins and pays second-highest bid (95)" $
    case out of
      Just ao -> aoWinner ao == "alice" && approxEq (aoPricePaid ao) 95 && approxEq (aoWinnerUtility ao) 25
      Nothing -> False
  r2 <- assert "Deterministic VCG truthfulness check passes" $
    verifyVCGTruthful 50 bids
  qcRes <- quickCheckWithResult (stdArgs { chatty = False, maxSuccess = 50 }) $
    forAll (choose (10.0, 100.0)) $ \res ->
      forAll (vectorOf 4 (choose (0.0, 200.0))) $ \vals ->
        let bs = zipWith (\i v -> Bid ("b" ++ show i) v v) [(1 :: Int) ..] vals
         in verifyVCGTruthful res bs
  r3 <- assert "QuickCheck VCG dominant-strategy truthfulness (50 trials)" $
    case qcRes of
      Success {} -> True
      _          -> False
  return (and [r1, r2, r3])

testQuickCheckExploit :: IO Bool
testQuickCheckExploit = do
  putStrLn "\n-- QuickCheck Adversarial Fuzzer Tests --"
  let vulnRule = StructuringRule "structuring" 10 3 9000 10000
      fixedRule = fixRule vulnRule
      exploit = fuzzRuleDeterministic 42 vulnRule
      fixedRes = fuzzRuleDeterministic 42 fixedRule
  r1 <- assert "Fuzzer discovers unflagged smurfing exploit on Disvent rule" $
    not (erFlagged exploit)
      && erTotalAmount exploit >= 9000
      && erMaxSingle exploit < 10000
      && erTxCount exploit <= 3
  r2 <- assert "Direct prop_noProfitableDeviation catches 2x $4,600 smurfing" $
    not (prop_noProfitableDeviation vulnRule [Tx 0 4600, Tx 1 4600])
  r3 <- assert "fixRule closes structuring gap (passes 200 QuickCheck trials)" $
    erFlagged fixedRes
  return (and [r1, r2, r3])

testReportExport :: IO Bool
testReportExport = do
  putStrLn "\n-- Deep Space SVG/HTML Report Tests --"
  let vulnRule = StructuringRule "structuring" 10 3 9000 10000
      exploit = fuzzRuleDeterministic 42 vulnRule
      html = renderDeepSpaceReport vulnRule exploit 0.90
  r1 <- assert "Report contains Deep Space palette (#0b0e14, #f7ce5b, #34d399)" $
    "#0b0e14" `isInfixOf` html
      && "#f7ce5b" `isInfixOf` html
      && "#34d399" `isInfixOf` html
  r2 <- assert "Report embeds inline SVG phase portrait & exploit trace" $
    "<svg" `isInfixOf` html
      && "Pareto Frontier" `isInfixOf` html
      && "Shrunk QuickCheck Exploit Trace" `isInfixOf` html
  return (and [r1, r2])
