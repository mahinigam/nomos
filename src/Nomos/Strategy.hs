{-# LANGUAGE DataKinds #-}
{-# LANGUAGE KindSignatures #-}

-- | Coinductive Mealy machine strategies and Bayesian signaling types.
module Nomos.Strategy
  ( -- * Coinductive Mealy Machine
    Strategy (..)
  , unfoldStrategy
  , runStrategy
    -- * Canonical Repeated-Game Strategies
  , RepeatedStrategy
  , titForTat
  , grimTrigger
  , pavlov
  , alwaysCooperate
  , alwaysDefect
  , adaptiveSmurfer
  , strategyByName
  , allStrategyNames
    -- * Bayesian Type Wrappers (Signaling Games)
  , AgentType (..)
  , TypedAgent (..)
  , honestAgent
  , fraudsterAgent
  , signalNetUtility
  , separatingEquilibrium
  ) where

import Data.Char (toLower)
import Nomos.Types (Action (..))

-- | A coinductive Mealy machine mapping each input observation to an output
-- action and a continuation strategy.
newtype Strategy i o = Strategy
  { step :: i -> (o, Strategy i o)
  }

-- | Build a Mealy machine from an initial state and a pure transition function.
unfoldStrategy :: s -> (s -> i -> (o, s)) -> Strategy i o
unfoldStrategy s0 trans = go s0
  where
    go s = Strategy $ \inp ->
      let (out, s') = trans s inp
       in (out, go s')

-- | Run a strategy over a list of inputs, collecting outputs.
runStrategy :: Strategy i o -> [i] -> [o]
runStrategy _ [] = []
runStrategy (Strategy f) (x : xs) =
  let (o, next) = f x
   in o : runStrategy next xs

-- | A strategy for repeated 2-player games observing the opponent's previous move
-- ('Nothing' on the opening round).
type RepeatedStrategy = Strategy (Maybe Action) Action

-- | Cooperate first, then mirror the opponent's last move.
titForTat :: RepeatedStrategy
titForTat = Strategy $ \mPrev ->
  case mPrev of
    Nothing -> (Cooperate, titForTat)
    Just a  -> (a, titForTat)

-- | Cooperate until the opponent defects once, then defect forever.
grimTrigger :: RepeatedStrategy
grimTrigger = unfoldStrategy False $ \triggered mPrev ->
  let triggered' = triggered || mPrev == Just Defect
   in if triggered'
        then (Defect, True)
        else (Cooperate, False)

-- | Win-Stay, Lose-Shift (Pavlov): repeat previous move if both players matched,
-- otherwise switch.
pavlov :: RepeatedStrategy
pavlov = unfoldStrategy Cooperate $ \lastSelf mPrev ->
  case mPrev of
    Nothing -> (Cooperate, Cooperate)
    Just opp ->
      let next = if lastSelf == opp then lastSelf else flipAction lastSelf
       in (next, next)
  where
    flipAction Cooperate = Defect
    flipAction Defect    = Cooperate

-- | Always play 'Cooperate' regardless of opponent history.
alwaysCooperate :: RepeatedStrategy
alwaysCooperate = Strategy $ \_ -> (Cooperate, alwaysCooperate)

-- | Always play 'Defect' regardless of opponent history.
alwaysDefect :: RepeatedStrategy
alwaysDefect = Strategy $ \_ -> (Defect, alwaysDefect)

-- | Adaptive smurfer: probes with cooperation to build trust, defects to extract
-- value when the opponent cooperates twice in a row, and temporarily backs off
-- after encountering retaliation.
adaptiveSmurfer :: RepeatedStrategy
adaptiveSmurfer = unfoldStrategy (0 :: Int, False) $ \(coopStreak, cooling) mPrev ->
  case mPrev of
    Nothing -> (Cooperate, (0, False))
    Just Defect ->
      if cooling
        then (Cooperate, (0, False))
        else (Defect, (0, True))
    Just Cooperate ->
      let streak' = coopStreak + 1
       in if streak' >= 2
            then (Defect, (0, False))
            else (Cooperate, (streak', False))

-- | All canonical strategy names accepted by the CLI and arena.
allStrategyNames :: [String]
allStrategyNames =
  [ "tit-for-tat"
  , "grim-trigger"
  , "pavlov"
  , "always-cooperate"
  , "always-defect"
  , "adaptive-smurfer"
  ]

-- | Look up a strategy by canonical or alias name (case-insensitive).
strategyByName :: String -> Maybe RepeatedStrategy
strategyByName raw =
  case map toLower raw of
    "tit-for-tat"      -> Just titForTat
    "titfortat"        -> Just titForTat
    "tft"              -> Just titForTat
    "grim-trigger"     -> Just grimTrigger
    "grimtrigger"      -> Just grimTrigger
    "grim"             -> Just grimTrigger
    "pavlov"           -> Just pavlov
    "wsls"             -> Just pavlov
    "always-cooperate" -> Just alwaysCooperate
    "alwayscooperate"  -> Just alwaysCooperate
    "allc"             -> Just alwaysCooperate
    "always-defect"    -> Just alwaysDefect
    "alwaysdefect"     -> Just alwaysDefect
    "alld"             -> Just alwaysDefect
    "adaptive-smurfer" -> Just adaptiveSmurfer
    "adaptivesmurfer"  -> Just adaptiveSmurfer
    "smurfer"          -> Just adaptiveSmurfer
    _                  -> Nothing

-- | Phantom kind distinguishing honest actors from strategic fraudsters.
data AgentType
  = Honest
  | Fraudster
  deriving (Eq, Ord, Show)

-- | A typed agent carrying its type-dependent signaling cost.
newtype TypedAgent (t :: AgentType) = TypedAgent
  { agentCost :: Double
  }
  deriving (Eq, Show)

honestAgent :: Double -> TypedAgent 'Honest
honestAgent = TypedAgent

fraudsterAgent :: Double -> TypedAgent 'Fraudster
fraudsterAgent = TypedAgent

-- | Net utility from emitting a costly signal for a reward, given an agent's type cost.
signalNetUtility :: Double -> Double -> TypedAgent t -> Double
signalNetUtility reward fee (TypedAgent c) = reward - fee - c

-- | Checks the Spence single-crossing separating equilibrium condition:
-- honest actors strictly profit from signaling while fraudsters strictly lose.
separatingEquilibrium :: Double -> Double -> Double -> Bool
separatingEquilibrium honestCost fraudCost reward =
  honestCost < reward && reward < fraudCost
