-- | Deterministic standalone SVG + HTML Deep Space report generator and JSON
-- formatters for NOMOS CLI output.
module Nomos.Report
  ( renderDeepSpaceReport
  , jsonRule
  , jsonExploit
  , jsonMatch
  , jsonAuction
  ) where

import Data.List (intercalate)
import Numeric (showFFloat)

import Nomos.DSL (prettyRule)
import Nomos.Game (analyzeEquilibrium, phasePortraitSamples)
import Nomos.Types

fmt :: Int -> Double -> String
fmt digits x = showFFloat (Just digits) x ""

escapeJson :: String -> String
escapeJson = concatMap esc
  where
    esc '"'  = "\\\""
    esc '\\' = "\\\\"
    esc '\n' = "\\n"
    esc '\r' = "\\r"
    esc '\t' = "\\t"
    esc c    = [c]

escapeHtml :: String -> String
escapeHtml = concatMap esc
  where
    esc '<' = "&lt;"
    esc '>' = "&gt;"
    esc '&' = "&amp;"
    esc '"' = "&quot;"
    esc c   = [c]

-- | Serialize a 'RuleExpr' to JSON.
jsonRule :: RuleExpr -> String
jsonRule r =
  "{\"name\":\"" ++ escapeJson (getRuleName r)
    ++ "\",\"source\":\"" ++ escapeJson (prettyRule r) ++ "\"}"

-- | Serialize an 'ExploitResult' to JSON.
jsonExploit :: ExploitResult -> String
jsonExploit e =
  let txs =
        intercalate ","
          [ "{\"time\":" ++ show (txTime t) ++ ",\"amount\":" ++ fmt 2 (txAmount t) ++ "}"
          | t <- erTrace e
          ]
   in "{\"rule\":\"" ++ escapeJson (erRuleName e)
        ++ "\",\"status\":\"" ++ (if erFlagged e then "IncentiveCompatible" else "Unverified")
        ++ "\",\"flagged\":" ++ (if erFlagged e then "true" else "false")
        ++ ",\"txCount\":" ++ show (erTxCount e)
        ++ ",\"totalAmount\":" ++ fmt 2 (erTotalAmount e)
        ++ ",\"maxSingle\":" ++ fmt 2 (erMaxSingle e)
        ++ ",\"threshold\":" ++ fmt 2 (erThreshold e)
        ++ ",\"profit\":" ++ fmt 2 (erProfit e)
        ++ ",\"trace\":[" ++ txs ++ "]"
        ++ ",\"note\":\"" ++ escapeJson (erNote e) ++ "\"}"

-- | Serialize a repeated-game match summary to JSON.
jsonMatch :: String -> String -> Double -> PayoffPair -> Double -> [(Action, Action, PayoffPair)] -> String
jsonMatch s1 s2 delta (u1, u2) dStar rounds =
  let moveJson (a1, a2, (p1, p2)) =
        "{\"a1\":\"" ++ show a1 ++ "\",\"a2\":\"" ++ show a2
          ++ "\",\"u1\":" ++ fmt 2 p1 ++ ",\"u2\":" ++ fmt 2 p2 ++ "}"
   in "{\"p1\":\"" ++ escapeJson s1
        ++ "\",\"p2\":\"" ++ escapeJson s2
        ++ "\",\"delta\":" ++ fmt 3 delta
        ++ ",\"deltaStar\":" ++ fmt 3 dStar
        ++ ",\"sustainable\":" ++ (if delta >= dStar then "true" else "false")
        ++ ",\"normalizedPayoffs\":[" ++ fmt 3 u1 ++ "," ++ fmt 3 u2 ++ "]"
        ++ ",\"rounds\":[" ++ intercalate "," (map moveJson rounds) ++ "]}"

-- | Serialize an auction outcome to JSON.
jsonAuction :: Bool -> Maybe AuctionOutcome -> String
jsonAuction truthful Nothing =
  "{\"winner\":null,\"truthful\":" ++ (if truthful then "true" else "false") ++ "}"
jsonAuction truthful (Just ao) =
  "{\"winner\":\"" ++ escapeJson (aoWinner ao)
    ++ "\",\"format\":\"" ++ show (aoFormat ao)
    ++ "\",\"pricePaid\":" ++ fmt 2 (aoPricePaid ao)
    ++ ",\"winnerUtility\":" ++ fmt 2 (aoWinnerUtility ao)
    ++ ",\"revenue\":" ++ fmt 2 (aoRevenue ao)
    ++ ",\"incentiveCompatible\":" ++ (if truthful then "true" else "false") ++ "}"

-- | Render a standalone Deep Space SVG + HTML verification report.
renderDeepSpaceReport :: RuleExpr -> ExploitResult -> Double -> String
renderDeepSpaceReport rule exploit delta =
  let eqInfo = analyzeEquilibrium prisonersDilemma
      samples = phasePortraitSamples prisonersDilemma delta
      statusText = if erFlagged exploit then "IncentiveCompatible" else "Exploit Discovered"
      statusColor = if erFlagged exploit then "#34d399" else "#f7ce5b"
      phaseSvg = renderPhasePortraitSvg eqInfo samples
      exploitSvg = renderExploitSvg exploit
      traceRows =
        if null (erTrace exploit)
          then "<tr><td colspan=\"3\" style=\"color:#34d399\">No counterexample trace — mechanism passed verification.</td></tr>"
          else
            concatMap
              ( \(i, Tx t amt) ->
                  "<tr><td>#" ++ show (i :: Int) ++ "</td><td>t = " ++ show t
                    ++ "m</td><td class=\"gold\">$" ++ fmt 2 amt ++ "</td></tr>"
              )
              (zip [1 ..] (erTrace exploit))
   in unlines
        [ "<!DOCTYPE html>"
        , "<html lang=\"en\">"
        , "<head>"
        , "<meta charset=\"utf-8\"/>"
        , "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"/>"
        , "<title>NOMOS Verification Report — " ++ escapeHtml (getRuleName rule) ++ "</title>"
        , "<style>"
        , "  :root { color-scheme: dark; }"
        , "  body { margin:0; padding:32px; background:#0b0e14; color:#e2e8f0; font-family:ui-sans-serif,system-ui,-apple-system,sans-serif; }"
        , "  .wrap { max-width:1120px; margin:0 auto; }"
        , "  .header { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid rgba(148,163,184,.18); padding-bottom:18px; margin-bottom:24px; }"
        , "  h1 { margin:0; font-size:28px; letter-spacing:0.06em; font-weight:700; }"
        , "  .sub { color:#94a3b8; font-size:13px; margin-top:6px; font-family:ui-monospace,SFMono-Regular,monospace; }"
        , "  .badge { padding:6px 14px; border-radius:999px; font-family:ui-monospace,SFMono-Regular,monospace; font-size:12px; font-weight:600; border:1px solid " ++ statusColor ++ "; color:" ++ statusColor ++ "; background:rgba(15,21,32,.85); }"
        , "  .grid { display:grid; grid-template-columns:1fr 1fr; gap:20px; margin-bottom:20px; }"
        , "  .card { background:rgba(15,21,32,.88); border:1px solid rgba(148,163,184,.16); border-radius:14px; padding:18px 20px; }"
        , "  .card h2 { margin:0 0 12px 0; font-size:13px; text-transform:uppercase; letter-spacing:0.09em; color:#94a3b8; }"
        , "  .code { font-family:ui-monospace,SFMono-Regular,monospace; font-size:13px; color:#f7ce5b; background:#070a0f; border:1px solid rgba(247,206,91,.22); border-radius:8px; padding:12px 14px; overflow-x:auto; }"
        , "  .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:20px; }"
        , "  .kpi { background:rgba(15,21,32,.88); border:1px solid rgba(148,163,184,.14); border-radius:12px; padding:14px 16px; }"
        , "  .kpi .lbl { font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.08em; }"
        , "  .kpi .val { font-family:ui-monospace,SFMono-Regular,monospace; font-size:20px; font-weight:700; margin-top:4px; }"
        , "  .gold { color:#f7ce5b; } .emerald { color:#34d399; }"
        , "  table { width:100%; border-collapse:collapse; font-family:ui-monospace,SFMono-Regular,monospace; font-size:13px; }"
        , "  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid rgba(148,163,184,.12); }"
        , "  th { color:#94a3b8; font-size:11px; text-transform:uppercase; letter-spacing:0.08em; }"
        , "  @media (max-width:860px){ .grid,.kpis{ grid-template-columns:1fr; } }"
        , "</style>"
        , "</head>"
        , "<body><div class=\"wrap\">"
        , "  <div class=\"header\">"
        , "    <div>"
        , "      <h1>NOMOS <span style=\"color:#f7ce5b\">//</span> Mechanism Report</h1>"
        , "      <div class=\"sub\">rule=" ++ escapeHtml (getRuleName rule) ++ " &middot; &delta;=" ++ fmt 2 delta ++ " &middot; &delta;*=" ++ fmt 2 (eiDeltaStar eqInfo) ++ "</div>"
        , "    </div>"
        , "    <div class=\"badge\">" ++ statusText ++ "</div>"
        , "  </div>"
        , "  <div class=\"card\" style=\"margin-bottom:20px\">"
        , "    <h2>Policy Source (.nomos)</h2>"
        , "    <div class=\"code\">" ++ escapeHtml (prettyRule rule) ++ "</div>"
        , "  </div>"
        , "  <div class=\"kpis\">"
        , "    <div class=\"kpi\"><div class=\"lbl\">Exploit Txs</div><div class=\"val gold\">" ++ show (erTxCount exploit) ++ "</div></div>"
        , "    <div class=\"kpi\"><div class=\"lbl\">Evaded Volume</div><div class=\"val gold\">$" ++ fmt 0 (erTotalAmount exploit) ++ "</div></div>"
        , "    <div class=\"kpi\"><div class=\"lbl\">Max Single Tx</div><div class=\"val emerald\">$" ++ fmt 0 (erMaxSingle exploit) ++ "</div></div>"
        , "    <div class=\"kpi\"><div class=\"lbl\">Folk &delta;*</div><div class=\"val emerald\">" ++ fmt 2 (eiDeltaStar eqInfo) ++ "</div></div>"
        , "  </div>"
        , "  <div class=\"grid\">"
        , "    <div class=\"card\"><h2>Equilibrium Phase Portrait &amp; Pareto Frontier</h2>" ++ phaseSvg ++ "</div>"
        , "    <div class=\"card\"><h2>Shrunk QuickCheck Exploit Trace</h2>" ++ exploitSvg ++ "</div>"
        , "  </div>"
        , "  <div class=\"card\">"
        , "    <h2>Counterexample Sequence</h2>"
        , "    <p style=\"color:#94a3b8;font-size:13px;margin-top:0\">" ++ escapeHtml (erNote exploit) ++ "</p>"
        , "    <table><thead><tr><th>Step</th><th>Timestamp</th><th>Amount</th></tr></thead><tbody>"
        , traceRows
        , "    </tbody></table>"
        , "  </div>"
        , "</div></body></html>"
        ]

renderPhasePortraitSvg :: EquilibriumInfo -> [(String, Double, Double, Double, Bool)] -> String
renderPhasePortraitSvg eqInfo samples =
  let w = 480 :: Double
      h = 300 :: Double
      pad = 40 :: Double
      sx u = pad + (u / 5.2) * (w - 2 * pad)
      sy u = h - pad - (u / 5.2) * (h - 2 * pad)
      (nx, ny) = eiNash eqInfo
      paretoPts = eiPareto eqInfo
      paretoLine =
        intercalate " " [fmt 1 (sx x) ++ "," ++ fmt 1 (sy y) | (x, y) <- paretoPts]
      sampleDots =
        concatMap
          ( \(lbl, u1, u2, _, isPar) ->
              let col = if isPar then "#34d399" else "#64748b"
                  r = if isPar then "5" else "3.5"
               in "<circle cx=\"" ++ fmt 1 (sx u1) ++ "\" cy=\"" ++ fmt 1 (sy u2)
                    ++ "\" r=\"" ++ r ++ "\" fill=\"" ++ col ++ "\" opacity=\"0.85\">"
                    ++ "<title>" ++ escapeHtml lbl ++ " (" ++ fmt 2 u1 ++ ", " ++ fmt 2 u2 ++ ")</title></circle>"
          )
          samples
   in "<svg viewBox=\"0 0 480 300\" width=\"100%\" xmlns=\"http://www.w3.org/2000/svg\">"
        ++ "<rect width=\"480\" height=\"300\" rx=\"10\" fill=\"#070a0f\"/>"
        ++ "<line x1=\"40\" y1=\"260\" x2=\"440\" y2=\"260\" stroke=\"#334155\" stroke-width=\"1\"/>"
        ++ "<line x1=\"40\" y1=\"40\" x2=\"40\" y2=\"260\" stroke=\"#334155\" stroke-width=\"1\"/>"
        ++ "<polyline fill=\"none\" stroke=\"#34d399\" stroke-width=\"2.5\" stroke-dasharray=\"5 4\" points=\"" ++ paretoLine ++ "\"/>"
        ++ sampleDots
        ++ "<circle cx=\"" ++ fmt 1 (sx nx) ++ "\" cy=\"" ++ fmt 1 (sy ny)
        ++ "\" r=\"8\" fill=\"none\" stroke=\"#f7ce5b\" stroke-width=\"2\"/>"
        ++ "<circle cx=\"" ++ fmt 1 (sx nx) ++ "\" cy=\"" ++ fmt 1 (sy ny)
        ++ "\" r=\"3.5\" fill=\"#f7ce5b\"/>"
        ++ "<text x=\"" ++ fmt 1 (sx nx + 12) ++ "\" y=\"" ++ fmt 1 (sy ny + 4)
        ++ "\" fill=\"#f7ce5b\" font-size=\"11\" font-family=\"monospace\">Nash (" ++ fmt 1 nx ++ "," ++ fmt 1 ny ++ ")</text>"
        ++ "<text x=\"315\" y=\"62\" fill=\"#34d399\" font-size=\"11\" font-family=\"monospace\">Pareto Frontier</text>"
        ++ "<text x=\"210\" y=\"288\" fill=\"#94a3b8\" font-size=\"11\" font-family=\"monospace\">Player 1 Payoff (u1)</text>"
        ++ "</svg>"

renderExploitSvg :: ExploitResult -> String
renderExploitSvg exploit =
  let trace = erTrace exploit
      cap = max 10000 (max (erThreshold exploit * 1.15) (if null trace then 10000 else maximum (map txAmount trace) * 1.15))
      sy v = 250.0 - (v / cap) * 190.0
      bars =
        if null trace
          then "<text x=\"120\" y=\"155\" fill=\"#34d399\" font-size=\"13\" font-family=\"monospace\">No exploit trace — IncentiveCompatible</text>"
          else
            let n = length trace
                slot = 340.0 / fromIntegral (max 1 n)
                barW = min 70.0 (slot * 0.65)
             in concatMap
                  ( \(i, Tx t amt) ->
                      let x = 65.0 + fromIntegral i * slot + (slot - barW) / 2
                          y = sy amt
                          bh = 250.0 - y
                       in "<rect x=\"" ++ fmt 1 x ++ "\" y=\"" ++ fmt 1 y
                            ++ "\" width=\"" ++ fmt 1 barW ++ "\" height=\"" ++ fmt 1 bh
                            ++ "\" rx=\"4\" fill=\"#f7ce5b\" opacity=\"0.88\"/>"
                            ++ "<text x=\"" ++ fmt 1 (x + barW / 2) ++ "\" y=\"" ++ fmt 1 (y - 6)
                            ++ "\" text-anchor=\"middle\" fill=\"#e2e8f0\" font-size=\"10\" font-family=\"monospace\">$"
                            ++ fmt 0 amt ++ "</text>"
                            ++ "<text x=\"" ++ fmt 1 (x + barW / 2) ++ "\" y=\"270\" text-anchor=\"middle\" fill=\"#94a3b8\" font-size=\"10\" font-family=\"monospace\">t="
                            ++ show t ++ "m</text>"
                  )
                  (zip [0 :: Int ..] trace)
      threshY = sy (erThreshold exploit)
   in "<svg viewBox=\"0 0 480 300\" width=\"100%\" xmlns=\"http://www.w3.org/2000/svg\">"
        ++ "<rect width=\"480\" height=\"300\" rx=\"10\" fill=\"#070a0f\"/>"
        ++ "<line x1=\"50\" y1=\"250\" x2=\"440\" y2=\"250\" stroke=\"#334155\" stroke-width=\"1\"/>"
        ++ "<line x1=\"50\" y1=\"" ++ fmt 1 threshY ++ "\" x2=\"440\" y2=\"" ++ fmt 1 threshY
        ++ "\" stroke=\"#34d399\" stroke-width=\"1.5\" stroke-dasharray=\"6 4\"/>"
        ++ "<text x=\"56\" y=\"" ++ fmt 1 (threshY - 6) ++ "\" fill=\"#34d399\" font-size=\"10\" font-family=\"monospace\">Threshold $"
        ++ fmt 0 (erThreshold exploit) ++ "</text>"
        ++ bars
        ++ "</svg>"
