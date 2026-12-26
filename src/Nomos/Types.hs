{-# LANGUAGE DataKinds #-}
{-# LANGUAGE GADTs #-}
{-# LANGUAGE KindSignatures #-}
{-# LANGUAGE StandaloneDeriving #-}

-- | Core type-level game theory and mechanism design primitives for NOMOS.
-- Uses GADTs and phantom data kinds to statically separate:
--   * 'OneShot' vs 'Repeated' game horizons
--   * 'ZeroSum' vs 'GeneralSum' payoff structures
--   * 'Unverified' vs 'IncentiveCompatible' mechanisms
module Nomos.Types
  ( -- * Phantom Kinds
    Horizon (..)
  , PayoffClass (..)
  , VerificationStatus (..)
    -- * Actions & Payoffs
  , Action (..)
  , Payoff
  , PayoffPair
    -- * Stage & Full Games
  , StageGame (..)
  , Game (..)
  , stagePayoffs
  , prisonersDilemma
  , matchingPennies
    -- * Transactions & Policy Rules
  , Tx (..)
  , AuctionFormat (..)
  , RuleExpr (..)
  , getRuleName
    -- * Mechanisms
  , Mechanism (..)
  , unsafePromoteMechanism
  , mechanismRule
  , mechanismStatus
    -- * Auctions
  , BidderId
  , Bid (..)
  , AuctionOutcome (..)
    -- * Verification & Equilibrium Results
  , ExploitResult (..)
  , EquilibriumInfo (..)
  ) where

-- | Phantom kind distinguishing single-shot games from infinitely repeated games.
data Horizon
  = OneShot
  | Repeated
  deriving (Eq, Ord, Show)

-- | Phantom kind distinguishing zero-sum from general-sum payoff matrices.
data PayoffClass
  = ZeroSum
  | GeneralSum
  deriving (Eq, Ord, Show)

-- | Phantom kind tracking whether a mechanism has passed adversarial verification.
data VerificationStatus
  = Unverified
  | IncentiveCompatible
  deriving (Eq, Ord, Show)

-- | Binary strategic action for 2-player normal-form stage games.
data Action
  = Cooperate
  | Defect
  deriving (Eq, Ord, Show, Read, Enum, Bounded)

type Payoff = Double
type PayoffPair = (Payoff, Payoff)

-- | A 2-player stage game indexed by its 'PayoffClass'.
data StageGame (p :: PayoffClass) where
  ZeroSumStage ::
    { zsMatrix :: Action -> Action -> Payoff
    } ->
    StageGame 'ZeroSum
  GeneralSumStage ::
    { gsMatrix :: Action -> Action -> PayoffPair
    } ->
    StageGame 'GeneralSum

-- | A game indexed by both its 'Horizon' and 'PayoffClass'.
data Game (h :: Horizon) (p :: PayoffClass) where
  MkOneShot :: StageGame p -> Game 'OneShot p
  MkRepeated ::
    { repDiscount :: Double
    , repStage :: StageGame p
    } ->
    Game 'Repeated p

-- | Extract a symmetric payoff pair from any 'StageGame'.
stagePayoffs :: StageGame p -> Action -> Action -> PayoffPair
stagePayoffs (ZeroSumStage f) a b =
  let u = f a b
   in (u, -u)
stagePayoffs (GeneralSumStage f) a b = f a b

-- | Canonical Prisoner's Dilemma: T=5 > R=3 > P=1 > S=0, with 2R > T+S.
prisonersDilemma :: StageGame 'GeneralSum
prisonersDilemma = GeneralSumStage $ \a b ->
  case (a, b) of
    (Cooperate, Cooperate) -> (3, 3)
    (Cooperate, Defect)    -> (0, 5)
    (Defect, Cooperate)    -> (5, 0)
    (Defect, Defect)       -> (1, 1)

-- | Canonical Zero-Sum Matching Pennies game.
matchingPennies :: StageGame 'ZeroSum
matchingPennies = ZeroSumStage $ \a b ->
  if a == b then 1 else -1

-- | A timestamped financial transaction (time in minutes since window start).
data Tx = Tx
  { txTime   :: !Int
  , txAmount :: !Double
  }
  deriving (Eq, Ord, Show, Read)

-- | Supported auction pricing formats.
data AuctionFormat
  = FirstPrice
  | SecondPriceVCG
  deriving (Eq, Ord, Show)

-- | AST for rules parsed from `.nomos` policy specifications.
data RuleExpr
  = StructuringRule
      { srName       :: String
      , srWindowMins :: Int
      , srMinCount   :: Int
      , srMinSum     :: Double
      , srMaxSingle  :: Double
      }
  | CreditRule
      { crName     :: String
      , crMaxScore :: Double
      , crCutoff   :: Double
      , crPenalty  :: Double
      }
  | AuctionRule
      { arName    :: String
      , arReserve :: Double
      , arFormat  :: AuctionFormat
      }
  | VelocityRule
      { vrName       :: String
      , vrWindowMins :: Int
      , vrMaxCount   :: Int
      , vrMaxAmount  :: Double
      }
  | SignalingRule
      { sgName       :: String
      , sgHonestCost :: Double
      , sgFraudCost  :: Double
      , sgReward     :: Double
      }
  deriving (Eq, Show)

-- | Extract the declared identifier name from any 'RuleExpr'.
getRuleName :: RuleExpr -> String
getRuleName (StructuringRule n _ _ _ _) = n
getRuleName (CreditRule n _ _ _)        = n
getRuleName (AuctionRule n _ _)         = n
getRuleName (VelocityRule n _ _ _)      = n
getRuleName (SignalingRule n _ _ _)     = n

-- | A policy mechanism tagged with its static 'VerificationStatus'.
data Mechanism (v :: VerificationStatus) where
  RawMechanism      :: RuleExpr -> Mechanism 'Unverified
  VerifiedMechanism :: RuleExpr -> String -> Mechanism 'IncentiveCompatible

deriving instance Show (Mechanism v)

-- | Internal promotion used by verifiers after checking incentive compatibility.
unsafePromoteMechanism :: RuleExpr -> String -> Mechanism 'IncentiveCompatible
unsafePromoteMechanism = VerifiedMechanism

-- | Extract the underlying rule expression from any mechanism.
mechanismRule :: Mechanism v -> RuleExpr
mechanismRule (RawMechanism r)        = r
mechanismRule (VerifiedMechanism r _) = r

-- | Human-readable verification label for a mechanism.
mechanismStatus :: Mechanism v -> String
mechanismStatus (RawMechanism _)        = "Unverified"
mechanismStatus (VerifiedMechanism _ _) = "IncentiveCompatible"

type BidderId = String

-- | A sealed bid pairing a bidder's true private valuation with their submitted bid.
data Bid = Bid
  { bidBidder    :: BidderId
  , bidValuation :: Double
  , bidAmount    :: Double
  }
  deriving (Eq, Show)

-- | Result of running an auction mechanism.
data AuctionOutcome = AuctionOutcome
  { aoWinner        :: BidderId
  , aoPricePaid     :: Double
  , aoWinnerUtility :: Double
  , aoRevenue       :: Double
  , aoFormat        :: AuctionFormat
  }
  deriving (Eq, Show)

-- | Summary of an adversarial fuzzing run against a rule.
data ExploitResult = ExploitResult
  { erRuleName    :: String
  , erFlagged     :: Bool
  , erTxCount     :: Int
  , erTotalAmount :: Double
  , erMaxSingle   :: Double
  , erThreshold   :: Double
  , erProfit      :: Double
  , erTrace       :: [Tx]
  , erNote        :: String
  }
  deriving (Eq, Show)

-- | Game-theoretic equilibrium summary for a stage game.
data EquilibriumInfo = EquilibriumInfo
  { eiName               :: String
  , eiNash               :: PayoffPair
  , eiPareto             :: [PayoffPair]
  , eiDeltaStar          :: Double
  , eiIsPrisonersDilemma :: Bool
  }
  deriving (Eq, Show)
