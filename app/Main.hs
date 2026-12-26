-- | CLI entry point for NOMOS.
-- Supported commands:
--   nomos parse <file> [--json]
--   nomos fuzz <file> [--seed N] [--json]
--   nomos play <s1> <s2> [--rounds N] [--delta D] [--json]
--   nomos auction [--reserve R] [--format vcg|first_price] [--bids "a:100,b:80"] [--json]
--   nomos export <file> <out.html> [--delta D]
module Main (main) where

import Data.List (intercalate)
import System.Environment (getArgs)
import System.Exit (exitFailure)
import Text.Read (readMaybe)

import Nomos.DSL (parseNomosFile, prettyRule)
import Nomos.Fuzzer (fuzzRuleDeterministic)
import Nomos.Game
  ( folkDeltaStar
  , normalizedDiscountedPair
  , playRounds
  , runFirstPriceAuction
  , runVCGAuction
  , verifyVCGTruthful
  )
import Nomos.Report
  ( jsonAuction
  , jsonExploit
  , jsonMatch
  , jsonRule
  , renderDeepSpaceReport
  )
import Nomos.Strategy (allStrategyNames, strategyByName)
import Nomos.Types

main :: IO ()
main = do
  args <- getArgs
  case args of
    ("parse" : file : rest) -> cmdParse file ("--json" `elem` rest)
    ("fuzz" : file : rest) ->
      let seed = parseIntFlag "--seed" 42 rest
       in cmdFuzz file seed ("--json" `elem` rest)
    ("play" : s1 : s2 : rest) ->
      let rounds = parseIntFlag "--rounds" 20 rest
          delta = parseDoubleFlag "--delta" 0.90 rest
       in cmdPlay s1 s2 rounds delta ("--json" `elem` rest)
    ("auction" : rest) ->
      let reserve = parseDoubleFlag "--reserve" 100 rest
          fmt = parseStrFlag "--format" "vcg" rest
          rawBids = parseStrFlag "--bids" "alice:120,bob:95,carol:70" rest
       in cmdAuction reserve fmt rawBids ("--json" `elem` rest)
    ("export" : file : outPath : rest) ->
      let delta = parseDoubleFlag "--delta" 0.90 rest
       in cmdExport file outPath delta
    ("help" : _) -> printUsage
    ("--help" : _) -> printUsage
    [] -> printUsage
    _ -> do
      putStrLn "Unknown command or missing arguments."
      printUsage
      exitFailure

printUsage :: IO ()
printUsage =
  putStrLn $
    unlines
      [ "NOMOS — Mechanism Design & Game-Theoretic Verification Engine"
      , ""
      , "Usage:"
      , "  nomos parse <file> [--json]"
      , "  nomos fuzz <file> [--seed N] [--json]"
      , "  nomos play <s1> <s2> [--rounds N] [--delta D] [--json]"
      , "  nomos auction [--reserve R] [--format vcg|first_price] [--bids \"a:100,b:80\"] [--json]"
      , "  nomos export <file> <out.html> [--delta D]"
      , ""
      , "Strategies: " ++ intercalate ", " allStrategyNames
      ]

parseIntFlag :: String -> Int -> [String] -> Int
parseIntFlag flag def xs =
  case dropWhile (/= flag) xs of
    (_ : v : _) -> maybe def id (readMaybe v)
    _           -> def

parseDoubleFlag :: String -> Double -> [String] -> Double
parseDoubleFlag flag def xs =
  case dropWhile (/= flag) xs of
    (_ : v : _) -> maybe def id (readMaybe v)
    _           -> def

parseStrFlag :: String -> String -> [String] -> String
parseStrFlag flag def xs =
  case dropWhile (/= flag) xs of
    (_ : v : _) -> v
    _           -> def

loadRules :: FilePath -> IO [RuleExpr]
loadRules file = do
  src <- readFile file
  case parseNomosFile file src of
    Left err -> do
      putStrLn ("Parse error in " ++ file ++ ":\n" ++ err)
      exitFailure
    Right rules -> return rules

cmdParse :: FilePath -> Bool -> IO ()
cmdParse file asJson = do
  rules <- loadRules file
  if asJson
    then putStrLn ("[" ++ intercalate "," (map jsonRule rules) ++ "]")
    else do
      putStrLn ("Parsed " ++ show (length rules) ++ " rule(s) from " ++ file ++ ":")
      mapM_ (\r -> putStrLn ("  " ++ prettyRule r)) rules

cmdFuzz :: FilePath -> Int -> Bool -> IO ()
cmdFuzz file seed asJson = do
  rules <- loadRules file
  let results = map (fuzzRuleDeterministic seed) rules
  if asJson
    then putStrLn ("[" ++ intercalate "," (map jsonExploit results) ++ "]")
    else mapM_ printExploit results

printExploit :: ExploitResult -> IO ()
printExploit e = do
  putStrLn $
    "[" ++ (if erFlagged e then "VERIFIED" else "EXPLOIT") ++ "] " ++ erRuleName e
  putStrLn ("  " ++ erNote e)
  if null (erTrace e)
    then return ()
    else do
      putStrLn ("  Counterexample (" ++ show (erTxCount e) ++ " tx, total=$"
                  ++ show (round (erTotalAmount e) :: Integer) ++ "):")
      mapM_
        (\(Tx t amt) -> putStrLn ("    t=" ++ show t ++ "m  $" ++ show (round amt :: Integer)))
        (erTrace e)

cmdPlay :: String -> String -> Int -> Double -> Bool -> IO ()
cmdPlay n1 n2 rounds delta asJson =
  case (strategyByName n1, strategyByName n2) of
    (Just s1, Just s2) -> do
      let game = MkRepeated delta prisonersDilemma
          trace = playRounds rounds game s1 s2
          payPairs = map (\(_, _, p) -> p) trace
          norm@(u1, u2) = normalizedDiscountedPair delta rounds payPairs
          dStar = folkDeltaStar prisonersDilemma
      if asJson
        then putStrLn (jsonMatch n1 n2 delta norm dStar trace)
        else do
          putStrLn ("NOMOS Arena: " ++ n1 ++ " vs " ++ n2
                      ++ " (rounds=" ++ show rounds ++ ", delta=" ++ show delta ++ ")")
          putStrLn ("Folk Theorem critical delta*: " ++ show dStar
                      ++ " | Cooperation sustainable: " ++ show (delta >= dStar))
          putStrLn ("Normalized discounted payoff: (" ++ show u1 ++ ", " ++ show u2 ++ ")")
          putStrLn "Round trace:"
          mapM_
            ( \(i, (a1, a2, (p1, p2))) ->
                putStrLn
                  ( "  #" ++ show (i :: Int) ++ ": "
                      ++ show a1 ++ " vs " ++ show a2
                      ++ " -> (" ++ show p1 ++ ", " ++ show p2 ++ ")"
                  )
            )
            (zip [1 ..] (take 12 trace))
    _ -> do
      putStrLn ("Unknown strategy. Valid names: " ++ intercalate ", " allStrategyNames)
      exitFailure

parseBids :: String -> [Bid]
parseBids str =
  let parts = splitOn ',' str
   in [ Bid bidder val val
      | p <- parts
      , (bidder, ':' : valStr) <- [break (== ':') p]
      , Just val <- [readMaybe valStr]
      ]

splitOn :: Char -> String -> [String]
splitOn _ "" = []
splitOn sep s =
  let (chunk, rest) = break (== sep) s
   in chunk : case rest of
        []       -> []
        (_ : xs) -> splitOn sep xs

cmdAuction :: Double -> String -> String -> Bool -> IO ()
cmdAuction reserve fmtStr rawBids asJson = do
  let bids = parseBids rawBids
      isVcg = fmtStr /= "first_price"
      outcome =
        if isVcg
          then runVCGAuction reserve bids
          else runFirstPriceAuction reserve bids
      truthful = isVcg && verifyVCGTruthful reserve bids
  if asJson
    then putStrLn (jsonAuction truthful outcome)
    else case outcome of
      Nothing -> putStrLn "No eligible bids met the reserve price."
      Just ao -> do
        putStrLn ("Auction format: " ++ show (aoFormat ao) ++ " (reserve=" ++ show reserve ++ ")")
        putStrLn ("Winner: " ++ aoWinner ao ++ " | Price paid: " ++ show (aoPricePaid ao))
        putStrLn ("Winner utility: " ++ show (aoWinnerUtility ao) ++ " | Revenue: " ++ show (aoRevenue ao))
        putStrLn ("Dominant-strategy truthful (IC): " ++ show truthful)

cmdExport :: FilePath -> FilePath -> Double -> IO ()
cmdExport file outPath delta = do
  rules <- loadRules file
  case rules of
    [] -> do
      putStrLn "No rules found to export."
      exitFailure
    (rule : _) -> do
      let exploit = fuzzRuleDeterministic 42 rule
          html = renderDeepSpaceReport rule exploit delta
      writeFile outPath html
      putStrLn ("Exported Deep Space report to " ++ outPath)
