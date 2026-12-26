{-# LANGUAGE OverloadedStrings #-}

-- | Megaparsec parser, pretty-printer, evaluator, and rule hardener for `.nomos`
-- policy specifications.
--
-- Example syntax:
-- @
-- rule structuring: window 10m, flag if count >= 3 and sum >= 9000 and max < 10000
-- rule credit_cutoff: max_score 850, cutoff 680, penalty 500
-- rule velocity: window 5m, max_count 5, max_amount 2500
-- rule vcg_auction: format vcg, reserve 100
-- rule signaling: honest_cost 200, fraud_cost 900, reward 500
-- @
module Nomos.DSL
  ( parseNomosFile
  , parseNomos
  , parseRule
  , prettyRule
  , isFlaggedByRule
  , windowViolations
  , fixRule
  ) where

import Control.Applicative ((<|>))
import Data.Void (Void)
import Text.Megaparsec
import Text.Megaparsec.Char
import qualified Text.Megaparsec.Char.Lexer as L

import Nomos.Types

type Parser = Parsec Void String

sc :: Parser ()
sc =
  L.space
    space1
    (L.skipLineComment "#" <|> L.skipLineComment "--")
    empty

lexeme :: Parser a -> Parser a
lexeme = L.lexeme sc

symbol :: String -> Parser String
symbol = L.symbol sc

pIdent :: Parser String
pIdent = lexeme $ do
  c <- letterChar <|> char '_'
  cs <- many (alphaNumChar <|> char '_' <|> char '-')
  return (c : cs)

pInt :: Parser Int
pInt = lexeme L.decimal

pDouble :: Parser Double
pDouble = lexeme (try L.float <|> (fromIntegral <$> (L.decimal :: Parser Int)))

pDurationMins :: Parser Int
pDurationMins = lexeme $ do
  n <- L.decimal
  unit <- char 'm' <|> char 'h' <|> pure 'm'
  return $ case unit of
    'h' -> n * 60
    _   -> n

pStructuringBody :: String -> Parser RuleExpr
pStructuringBody name = do
  _ <- symbol "window"
  win <- pDurationMins
  _ <- symbol ","
  _ <- symbol "flag"
  _ <- symbol "if"
  _ <- symbol "count"
  _ <- symbol ">="
  minCount <- pInt
  _ <- symbol "and"
  _ <- symbol "sum"
  _ <- symbol ">="
  minSum <- pDouble
  _ <- symbol "and"
  _ <- symbol "max"
  _ <- symbol "<"
  maxSingle <- pDouble
  return (StructuringRule name win minCount minSum maxSingle)

pCreditBody :: String -> Parser RuleExpr
pCreditBody name = do
  _ <- symbol "max_score"
  maxScore <- pDouble
  _ <- symbol ","
  _ <- symbol "cutoff"
  cutoff <- pDouble
  _ <- symbol ","
  _ <- symbol "penalty"
  penalty <- pDouble
  return (CreditRule name maxScore cutoff penalty)

pVelocityBody :: String -> Parser RuleExpr
pVelocityBody name = do
  _ <- symbol "window"
  win <- pDurationMins
  _ <- symbol ","
  _ <- symbol "max_count"
  maxCount <- pInt
  _ <- symbol ","
  _ <- symbol "max_amount"
  maxAmt <- pDouble
  return (VelocityRule name win maxCount maxAmt)

pAuctionBody :: String -> Parser RuleExpr
pAuctionBody name = do
  _ <- symbol "format"
  fmt <-
    (SecondPriceVCG <$ (try (symbol "vcg") <|> symbol "second_price"))
      <|> (FirstPrice <$ symbol "first_price")
  _ <- symbol ","
  _ <- symbol "reserve"
  res <- pDouble
  return (AuctionRule name res fmt)

pSignalingBody :: String -> Parser RuleExpr
pSignalingBody name = do
  _ <- symbol "honest_cost"
  hc <- pDouble
  _ <- symbol ","
  _ <- symbol "fraud_cost"
  fc <- pDouble
  _ <- symbol ","
  _ <- symbol "reward"
  rew <- pDouble
  return (SignalingRule name hc fc rew)

pRuleExpr :: Parser RuleExpr
pRuleExpr = do
  _ <- symbol "rule"
  name <- pIdent
  _ <- symbol ":"
  try (pStructuringBody name)
    <|> try (pCreditBody name)
    <|> try (pVelocityBody name)
    <|> try (pAuctionBody name)
    <|> pSignalingBody name

pProgram :: Parser [RuleExpr]
pProgram = sc *> some pRuleExpr <* eof

-- | Parse a `.nomos` source file with filename metadata for error diagnostics.
parseNomosFile :: FilePath -> String -> Either String [RuleExpr]
parseNomosFile path input =
  case parse pProgram path input of
    Left err    -> Left (errorBundlePretty err)
    Right rules -> Right rules

-- | Parse a `.nomos` string containing one or more rules.
parseNomos :: String -> Either String [RuleExpr]
parseNomos = parseNomosFile "<input>"

-- | Parse a single `.nomos` rule declaration.
parseRule :: String -> Either String RuleExpr
parseRule input =
  case parse (sc *> pRuleExpr <* eof) "<rule>" input of
    Left err -> Left (errorBundlePretty err)
    Right r  -> Right r

-- | Pretty-print a 'RuleExpr' back into valid canonical `.nomos` syntax.
prettyRule :: RuleExpr -> String
prettyRule (StructuringRule name win minCount minSum maxSingle) =
  "rule " ++ name
    ++ ": window " ++ show win ++ "m"
    ++ ", flag if count >= " ++ show minCount
    ++ " and sum >= " ++ showNum minSum
    ++ " and max < " ++ showNum maxSingle
prettyRule (CreditRule name maxScore cutoff penalty) =
  "rule " ++ name
    ++ ": max_score " ++ showNum maxScore
    ++ ", cutoff " ++ showNum cutoff
    ++ ", penalty " ++ showNum penalty
prettyRule (VelocityRule name win maxCount maxAmt) =
  "rule " ++ name
    ++ ": window " ++ show win ++ "m"
    ++ ", max_count " ++ show maxCount
    ++ ", max_amount " ++ showNum maxAmt
prettyRule (AuctionRule name res fmt) =
  "rule " ++ name
    ++ ": format " ++ (if fmt == SecondPriceVCG then "vcg" else "first_price")
    ++ ", reserve " ++ showNum res
prettyRule (SignalingRule name hc fc rew) =
  "rule " ++ name
    ++ ": honest_cost " ++ showNum hc
    ++ ", fraud_cost " ++ showNum fc
    ++ ", reward " ++ showNum rew

showNum :: Double -> String
showNum x
  | x == fromIntegral (round x :: Integer) = show (round x :: Integer)
  | otherwise = show x

-- | Return all sliding windows of transactions within @win@ minutes anchored at
-- each transaction's timestamp.
windowsOf :: Int -> [Tx] -> [[Tx]]
windowsOf win txs =
  [ filter (\t2 -> txTime t2 >= txTime t1 && txTime t2 <= txTime t1 + win) txs
  | t1 <- txs
  ]

-- | Check whether a transaction sequence triggers a rule's detector.
isFlaggedByRule :: RuleExpr -> [Tx] -> Bool
isFlaggedByRule (StructuringRule _ win minCount minSum maxSingle) txs =
  any matchesWindow (windowsOf win txs)
  where
    matchesWindow w =
      not (null w)
        && length w >= minCount
        && sum (map txAmount w) >= minSum
        && maximum (map txAmount w) < maxSingle
isFlaggedByRule (VelocityRule _ win maxCount maxAmt) txs =
  any matchesWindow (windowsOf win txs)
  where
    matchesWindow w =
      length w > maxCount || sum (map txAmount w) > maxAmt
isFlaggedByRule (CreditRule _ _ cutoff _) txs =
  any (\t -> txAmount t < cutoff) txs
isFlaggedByRule (AuctionRule _ res _) txs =
  any (\t -> txAmount t < res) txs
isFlaggedByRule (SignalingRule _ hc fc rew) _ =
  hc < rew && rew < fc

-- | Check whether any sliding window contains an actual policy-evading structuring
-- violation (cumulative amount >= @minSum@ while keeping every single tx < @maxSingle@).
windowViolations :: RuleExpr -> [Tx] -> [[Tx]]
windowViolations (StructuringRule _ win _ minSum maxSingle) txs =
  filter isViolation (windowsOf win txs)
  where
    isViolation w =
      not (null w)
        && sum (map txAmount w) >= minSum
        && maximum (map txAmount w) < maxSingle
windowViolations (VelocityRule _ win maxCount maxAmt) txs =
  filter isViolation (windowsOf win txs)
  where
    isViolation w =
      length w > maxCount || sum (map txAmount w) > maxAmt
windowViolations _ _ = []

-- | Automatically harden a vulnerable rule into an incentive-compatible version.
fixRule :: RuleExpr -> RuleExpr
fixRule (StructuringRule name win _ minSum maxSingle) =
  -- Remove the exploitable count >= 3 split gap by flagging ANY window >= minSum.
  StructuringRule name (max 30 win) 1 minSum maxSingle
fixRule (AuctionRule name res FirstPrice) =
  AuctionRule name res SecondPriceVCG
fixRule (SignalingRule name hc _ rew) =
  SignalingRule name hc (rew + max 100 (rew - hc)) rew
fixRule (CreditRule name maxScore cutoff penalty) =
  CreditRule name maxScore cutoff (max penalty 1000)
fixRule r = r
