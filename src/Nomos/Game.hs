{-# LANGUAGE DataKinds #-}
{-# LANGUAGE GADTs #-}

-- | Repeated-game stream evaluation, discounted payoffs, Folk Theorem critical
-- discount factors, Nash vs Pareto analysis, and VCG second-price auctions.
module Nomos.Game
  ( -- * Lazy Repeated-Game Streams
    playStream
  , playRounds
    -- * Discounted Payoffs
  , discountedSum
  , discountedSumTol
  , discountedPairSum
  , normalizedDiscountedPair
    -- * Folk Theorem & Equilibrium Analysis
  , folkDeltaStar
  , isCooperationSustainable
  , isNashCell
  , nashEquilibria
  , paretoFrontier
  , analyzeEquilibrium
  , phasePortraitSamples
    -- * Auctions (VCG & First-Price)
  , runVCGAuction
  , runFirstPriceAuction
  , verifyVCGTruthful
  , vcgMechanism
  ) where

import Data.List (sortBy)
import Data.Ord (Down (..), comparing)
import Nomos.Strategy (RepeatedStrategy, Strategy (..), allStrategyNames, strategyByName)
import Nomos.Types

-- | Lazy infinite stream of repeated-game rounds produced by stepping two
-- coinductive Mealy machines against each other.
playStream ::
  Game 'Repeated p ->
  RepeatedStrategy ->
  RepeatedStrategy ->
  [(Action, Action, PayoffPair)]
playStream (MkRepeated _ stage) s1_0 s2_0 = go Nothing Nothing s1_0 s2_0
  where
    go prev1 prev2 s1 s2 =
      let (a1, s1') = step s1 prev2
          (a2, s2') = step s2 prev1
          pay = stagePayoffs stage a1 a2
       in (a1, a2, pay) : go (Just a1) (Just a2) s1' s2'

-- | Take a finite prefix of rounds from a repeated-game stream.
playRounds ::
  Int ->
  Game 'Repeated p ->
  RepeatedStrategy ->
  RepeatedStrategy ->
  [(Action, Action, PayoffPair)]
playRounds n game s1 s2 = take (max 0 n) (playStream game s1 s2)

-- | Exact discounted payoff sum over a finite list (or bounded stream).
discountedSum :: Double -> [Payoff] -> Payoff
discountedSum delta payoffs =
  sum (zipWith (\t u -> delta ^ t * u) [(0 :: Int) ..] payoffs)

-- | Lazy discounted payoff sum that terminates once the discount tail falls
-- below the requested tolerance or reaches a hard safety cap.
discountedSumTol :: Double -> Double -> [Payoff] -> Payoff
discountedSumTol delta tol payoffs
  | delta <= 0 = case payoffs of
      []      -> 0
      (u : _) -> u
  | otherwise = go (0 :: Int) 1.0 0.0 payoffs
  where
    maxSteps = 2000 :: Int
    go _ _ acc [] = acc
    go t weight acc (u : us)
      | t >= maxSteps = acc
      | weight < tol && abs (u * weight) < tol = acc
      | otherwise = go (t + 1) (weight * delta) (acc + weight * u) us

-- | Discounted payoff pair over the first @n@ rounds.
discountedPairSum :: Double -> Int -> [PayoffPair] -> PayoffPair
discountedPairSum delta n pairs =
  let xs = take (max 0 n) pairs
   in ( discountedSum delta (map fst xs)
      , discountedSum delta (map snd xs)
      )

-- | Normalized discounted payoff pair (multiplied by @1 - delta@) so scores
-- lie on the same scale as single-round stage payoffs.
normalizedDiscountedPair :: Double -> Int -> [PayoffPair] -> PayoffPair
normalizedDiscountedPair delta n pairs =
  let (u1, u2) = discountedPairSum delta n pairs
      scale = if delta >= 1.0 then 1.0 / fromIntegral (max 1 n) else 1.0 - delta
   in (u1 * scale, u2 * scale)

-- | Folk Theorem critical discount factor @delta* = (T - R) / (T - P)@ required
-- for Grim Trigger to sustain mutual cooperation in a symmetric Prisoner's Dilemma.
folkDeltaStar :: StageGame 'GeneralSum -> Double
folkDeltaStar stage =
  let r = fst (stagePayoffs stage Cooperate Cooperate)
      t = fst (stagePayoffs stage Defect Cooperate)
      p = fst (stagePayoffs stage Defect Defect)
      denom = t - p
   in if denom <= 0
        then 0.0
        else max 0.0 (min 1.0 ((t - r) / denom))

-- | Check whether mutual cooperation is sustainable at discount factor @delta@.
isCooperationSustainable :: Double -> StageGame 'GeneralSum -> Bool
isCooperationSustainable delta stage = delta >= folkDeltaStar stage

-- | Check whether a strategy profile @(a1, a2)@ is a pure-strategy Nash equilibrium.
isNashCell :: StageGame 'GeneralSum -> Action -> Action -> Bool
isNashCell stage a1 a2 =
  let (u1, u2) = stagePayoffs stage a1 a2
      alt1 = if a1 == Cooperate then Defect else Cooperate
      alt2 = if a2 == Cooperate then Defect else Cooperate
      u1Alt = fst (stagePayoffs stage alt1 a2)
      u2Alt = snd (stagePayoffs stage a1 alt2)
   in u1 >= u1Alt && u2 >= u2Alt

-- | Enumerate all pure-strategy Nash equilibria of a 2x2 stage game.
nashEquilibria :: StageGame 'GeneralSum -> [(Action, Action, PayoffPair)]
nashEquilibria stage =
  [ (a1, a2, stagePayoffs stage a1 a2)
  | a1 <- [Cooperate, Defect]
  , a2 <- [Cooperate, Defect]
  , isNashCell stage a1 a2
  ]

-- | Compute the non-dominated Pareto frontier from a list of payoff pairs.
paretoFrontier :: [PayoffPair] -> [PayoffPair]
paretoFrontier pts =
  let dominates (a1, a2) (b1, b2) =
        a1 >= b1 && a2 >= b2 && (a1 > b1 || a2 > b2)
      undominated =
        filter (\p -> not (any (`dominates` p) pts)) pts
   in dedup (sortBy (comparing fst) undominated)
  where
    dedup [] = []
    dedup [x] = [x]
    dedup (x : y : rest)
      | abs (fst x - fst y) < 1e-6 && abs (snd x - snd y) < 1e-6 = dedup (x : rest)
      | otherwise = x : dedup (y : rest)

-- | Full equilibrium summary comparing Nash stability against the Pareto frontier.
analyzeEquilibrium :: StageGame 'GeneralSum -> EquilibriumInfo
analyzeEquilibrium stage =
  let allCells =
        [ stagePayoffs stage a1 a2
        | a1 <- [Cooperate, Defect]
        , a2 <- [Cooperate, Defect]
        ]
      r = fst (stagePayoffs stage Cooperate Cooperate)
      t = fst (stagePayoffs stage Defect Cooperate)
      p = fst (stagePayoffs stage Defect Defect)
      s = fst (stagePayoffs stage Cooperate Defect)
      isPD = t > r && r > p && p > s && 2 * r > t + s
      nashPt = case nashEquilibria stage of
        ((_, _, pt) : _) -> pt
        []               -> stagePayoffs stage Defect Defect
   in EquilibriumInfo
        { eiName = if isPD then "Prisoner's Dilemma" else "General-Sum Stage Game"
        , eiNash = nashPt
        , eiPareto = paretoFrontier allCells
        , eiDeltaStar = folkDeltaStar stage
        , eiIsPrisonersDilemma = isPD
        }

-- | Sample normalized discounted outcomes across all pairs of canonical strategies.
phasePortraitSamples ::
  StageGame 'GeneralSum ->
  Double ->
  [(String, Double, Double, Double, Bool)]
phasePortraitSamples stage delta =
  let game = MkRepeated delta stage
      dStar = folkDeltaStar stage
      named =
        [ (name, strat)
        | name <- allStrategyNames
        , Just strat <- [strategyByName name]
        ]
      raw =
        [ ( n1 ++ " vs " ++ n2
          , u1
          , u2
          )
        | (n1, s1) <- named
        , (n2, s2) <- named
        , let trace = playRounds 40 game s1 s2
        , let (u1, u2) = normalizedDiscountedPair delta 40 (map (\(_, _, pay) -> pay) trace)
        ]
      frontier = paretoFrontier (map (\(_, u1, u2) -> (u1, u2)) raw)
      onFrontier u1 u2 =
        any (\(f1, f2) -> abs (u1 - f1) < 1e-4 && abs (u2 - f2) < 1e-4) frontier
   in map (\(lbl, u1, u2) -> (lbl, u1, u2, dStar, onFrontier u1 u2)) raw

-- | Execute a Vickrey-Clarke-Groves (second-price sealed-bid) auction.
-- The highest eligible bidder wins and pays the maximum of the reserve price
-- and the second-highest bid.
runVCGAuction :: Double -> [Bid] -> Maybe AuctionOutcome
runVCGAuction reserve bids =
  let eligible = filter (\b -> bidAmount b >= reserve) bids
      ranked = sortBy (comparing (Down . bidAmount)) eligible
   in case ranked of
        [] -> Nothing
        [winner] ->
          let price = reserve
           in Just AuctionOutcome
                { aoWinner = bidBidder winner
                , aoPricePaid = price
                , aoWinnerUtility = bidValuation winner - price
                , aoRevenue = price
                , aoFormat = SecondPriceVCG
                }
        (winner : second : _) ->
          let price = max reserve (bidAmount second)
           in Just AuctionOutcome
                { aoWinner = bidBidder winner
                , aoPricePaid = price
                , aoWinnerUtility = bidValuation winner - price
                , aoRevenue = price
                , aoFormat = SecondPriceVCG
                }

-- | Execute a first-price sealed-bid auction (not dominant-strategy truthful).
runFirstPriceAuction :: Double -> [Bid] -> Maybe AuctionOutcome
runFirstPriceAuction reserve bids =
  let eligible = filter (\b -> bidAmount b >= reserve) bids
      ranked = sortBy (comparing (Down . bidAmount)) eligible
   in case ranked of
        [] -> Nothing
        (winner : _) ->
          let price = bidAmount winner
           in Just AuctionOutcome
                { aoWinner = bidBidder winner
                , aoPricePaid = price
                , aoWinnerUtility = bidValuation winner - price
                , aoRevenue = price
                , aoFormat = FirstPrice
                }

-- | Compute a specific bidder's utility under a VCG auction outcome.
bidderUtility :: Double -> [Bid] -> BidderId -> Double
bidderUtility reserve bids bidder =
  case runVCGAuction reserve bids of
    Just out | aoWinner out == bidder -> aoWinnerUtility out
    _                                 -> 0.0

-- | Verify dominant-strategy incentive compatibility (truthfulness) for every
-- bidder across a grid of unilateral deviating bids in a VCG auction.
verifyVCGTruthful :: Double -> [Bid] -> Bool
verifyVCGTruthful reserve bids =
  let truthfulBids = map (\b -> b { bidAmount = bidValuation b }) bids
      allValuations = map bidValuation bids
      probeAmounts =
        [0.0, reserve]
          ++ concatMap (\v -> [max 0 (v - 25), max 0 (v - 1), v + 1, v + 25]) allValuations
   in all (noGain truthfulBids probeAmounts) truthfulBids
  where
    noGain truthful probes target =
      let baseUtil = bidderUtility reserve truthful (bidBidder target)
          deviates alt =
            let modified =
                  map
                    (\b -> if bidBidder b == bidBidder target then b { bidAmount = alt } else b)
                    truthful
             in bidderUtility reserve modified (bidBidder target) > baseUtil + 1e-9
       in not (any deviates probes)

-- | Construct a statically verified VCG auction mechanism when format is 'SecondPriceVCG'.
vcgMechanism :: RuleExpr -> Maybe (Mechanism 'IncentiveCompatible)
vcgMechanism r@(AuctionRule _ _ SecondPriceVCG) =
  Just (unsafePromoteMechanism r "VCG second-price dominant-strategy incentive compatible")
vcgMechanism _ = Nothing
