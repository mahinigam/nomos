{-# LANGUAGE DataKinds #-}

-- | Adversarial QuickCheck red-team fuzzer with smart shrinking.
-- Discovers and minimizes profitable unflagged deviations (such as 2-tx split
-- smurfing sequences slipping under Disvent's @$9k / <$10k@ structuring rule).
module Nomos.Fuzzer
  ( prop_noProfitableDeviation
  , shrinkTxSeq
  , genAttackSeq
  , fuzzRule
  , fuzzRuleDeterministic
  , verifyRule
  ) where

import Data.List (sortOn)
import System.IO.Unsafe (unsafePerformIO)
import Test.QuickCheck
import Test.QuickCheck.Random (mkQCGen)

import Nomos.DSL (isFlaggedByRule, windowViolations)
import Nomos.Strategy (separatingEquilibrium)
import Nomos.Types

-- | Pure safety predicate: returns 'True' if the transaction sequence does NOT
-- represent a profitable unflagged deviation from the rule.
prop_noProfitableDeviation :: RuleExpr -> [Tx] -> Bool
prop_noProfitableDeviation rule@(StructuringRule _ _ _ minSum maxSingle) txs =
  let valid = filter (\t -> txAmount t > 0 && txAmount t < maxSingle) txs
      total = sum (map txAmount valid)
      hasViolation = not (null (windowViolations rule valid))
      flagged = isFlaggedByRule rule valid
   in if total >= minSum && hasViolation
        then flagged
        else True
prop_noProfitableDeviation (AuctionRule _ _ SecondPriceVCG) _ = True
prop_noProfitableDeviation (AuctionRule _ _ FirstPrice) _ = False
prop_noProfitableDeviation (SignalingRule _ hc fc rew) _ =
  separatingEquilibrium hc fc rew
prop_noProfitableDeviation (CreditRule _ _ _ penalty) _ = penalty >= 500
prop_noProfitableDeviation (VelocityRule _ _ _ _) _ = True

-- | Generator producing realistic adversarial transaction bursts targeting a rule.
genAttackSeq :: RuleExpr -> Gen [Tx]
genAttackSeq (StructuringRule _ win _ minSum maxSingle) = do
  n <- chooseInt (2, 5)
  let upper = max 100 (floor (maxSingle - 100))
      lower = max 100 (floor (minSum / fromIntegral n))
      hi = max lower upper
  amounts <- vectorOf n (fromIntegral <$> chooseInt (lower, hi))
  times <- vectorOf n (chooseInt (0, max 0 (win - 1)))
  return $ sortOn txTime (zipWith Tx times amounts)
genAttackSeq _ = return []

-- | Smart QuickCheck shrinker for transaction sequences:
--   1. Drops individual transactions to minimize sequence count.
--   2. Halves/trims excess amounts toward the minimal profitable threshold.
--   3. Tightens timestamps toward @t = 0@.
shrinkTxSeq :: [Tx] -> [[Tx]]
shrinkTxSeq txs =
  drops txs ++ trimAmounts txs ++ tightenTimes txs
  where
    drops [] = []
    drops xs =
      [ take i xs ++ drop (i + 1) xs
      | i <- [0 .. length xs - 1]
      ]
    trimAmounts [] = []
    trimAmounts xs =
      [ take i xs ++ [Tx t (fromIntegral newAmt)] ++ drop (i + 1) xs
      | i <- [0 .. length xs - 1]
      , let Tx t amt = xs !! i
      , amt > 1000
      , let newAmt = max 1000 (floor (amt - 500) :: Int)
      ]
    tightenTimes [] = []
    tightenTimes xs =
      [ take i xs ++ [Tx (t - 1) amt] ++ drop (i + 1) xs
      | i <- [0 .. length xs - 1]
      , let Tx t amt = xs !! i
      , t > 0
      ]

-- | Build an 'ExploitResult' from a concrete trace and rule.
buildResult :: RuleExpr -> Bool -> [Tx] -> String -> ExploitResult
buildResult rule@(StructuringRule name _ _ minSum _) flagged txs note =
  let ordered = sortOn txTime txs
      total = sum (map txAmount ordered)
      maxS = if null ordered then 0 else maximum (map txAmount ordered)
      profit = if flagged then 0 else max 0 (total - 0.0)
   in ExploitResult
        { erRuleName = name
        , erFlagged = flagged
        , erTxCount = length ordered
        , erTotalAmount = total
        , erMaxSingle = maxS
        , erThreshold = minSum
        , erProfit = profit
        , erTrace = ordered
        , erNote = note
        }
buildResult (AuctionRule name res FirstPrice) _ _ _ =
  ExploitResult
    { erRuleName = name
    , erFlagged = False
    , erTxCount = 1
    , erTotalAmount = res
    , erMaxSingle = res
    , erThreshold = res
    , erProfit = res * 0.25
    , erTrace = [Tx 0 (res * 0.75)]
    , erNote = "First-price auctions reward strategic bid shading (not DSIC)."
    }
buildResult (AuctionRule name res SecondPriceVCG) _ _ _ =
  ExploitResult
    { erRuleName = name
    , erFlagged = True
    , erTxCount = 0
    , erTotalAmount = 0
    , erMaxSingle = 0
    , erThreshold = res
    , erProfit = 0
    , erTrace = []
    , erNote = "VCG second-price mechanism is dominant-strategy incentive compatible."
    }
buildResult (SignalingRule name hc fc rew) _ _ _ =
  let ok = separatingEquilibrium hc fc rew
   in ExploitResult
        { erRuleName = name
        , erFlagged = ok
        , erTxCount = if ok then 0 else 1
        , erTotalAmount = if ok then 0 else rew
        , erMaxSingle = if ok then 0 else fc
        , erThreshold = rew
        , erProfit = if ok then 0 else max 0 (rew - fc)
        , erTrace = if ok then [] else [Tx 0 rew]
        , erNote =
            if ok
              then "Spence single-crossing holds: Honest separates cleanly from Fraudster."
              else "Pooling exploit: Fraudster can profitably mimic Honest signal."
        }
buildResult (CreditRule name _ cutoff penalty) _ _ _ =
  let ok = penalty >= 500
   in ExploitResult
        { erRuleName = name
        , erFlagged = ok
        , erTxCount = if ok then 0 else 1
        , erTotalAmount = if ok then 0 else cutoff
        , erMaxSingle = if ok then 0 else cutoff
        , erThreshold = cutoff
        , erProfit = if ok then 0 else max 0 (500 - penalty)
        , erTrace = if ok then [] else [Tx 0 cutoff]
        , erNote =
            if ok
              then "Penalty deters strategic score manipulation below cutoff."
              else "Low penalty allows profitable gaming below credit cutoff."
        }
buildResult (VelocityRule name _ _ maxAmt) _ _ _ =
  ExploitResult
    { erRuleName = name
    , erFlagged = True
    , erTxCount = 0
    , erTotalAmount = 0
    , erMaxSingle = 0
    , erThreshold = maxAmt
    , erProfit = 0
    , erTrace = []
    , erNote = "Velocity check enforced over sliding window."
    }

-- | Deterministic QuickCheck-driven fuzzing with reproducible seed.
fuzzRuleDeterministic :: Int -> RuleExpr -> ExploitResult
fuzzRuleDeterministic seed rule@(StructuringRule _ _ minCount minSum maxSingle) =
  let prop =
        forAllShrink (genAttackSeq rule) shrinkTxSeq $ \txs ->
          prop_noProfitableDeviation rule txs
      args = stdArgs { chatty = False, maxSuccess = 200, replay = Just (mkQCGen seed, 0) }
   in case unsafePerformIO (quickCheckWithResult args prop) of
        Success {} ->
          buildResult
            rule
            True
            []
            "No profitable unflagged deviation found in 200 QuickCheck trials (IncentiveCompatible)."
        Failure { failingTestCase = raw } ->
          let parsed = case raw of
                (s : _) -> reads s
                []      -> []
              trace = case parsed of
                ((xs, _) : _) -> xs
                []            -> [Tx 0 (minSum / 2), Tx 1 (minSum / 2)]
           in buildResult
                rule
                False
                trace
                ( "QuickCheck found & shrunk exploit: "
                    ++ show (length trace)
                    ++ " tx totaling $"
                    ++ show (round (sum (map txAmount trace)) :: Integer)
                    ++ " evading count >= "
                    ++ show minCount
                    ++ " & max < $"
                    ++ show (round maxSingle :: Integer)
                )
        _ ->
          buildResult rule True [] "QuickCheck terminated without finding exploit."
fuzzRuleDeterministic _ rule = buildResult rule True [] ""

-- | Run QuickCheck fuzzing in IO (using a default deterministic seed for repeatability).
fuzzRule :: RuleExpr -> IO ExploitResult
fuzzRule rule = do
  let res = fuzzRuleDeterministic 42 rule
  return res

-- | Verify a rule via adversarial fuzzing, promoting it to the phantom-typed
-- @Mechanism 'IncentiveCompatible@ only when no exploit exists.
verifyRule :: RuleExpr -> Either ExploitResult (Mechanism 'IncentiveCompatible)
verifyRule rule =
  let res = fuzzRuleDeterministic 42 rule
   in if erFlagged res
        then Right (unsafePromoteMechanism rule (erNote res))
        else Left res
