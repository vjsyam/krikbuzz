# Krikbuzz Live — Supported T20 Cricket Rules

> **Note:** The permanent `"demo"` match uses fictional squads (`Mumbai Mavericks` vs `Sydney Strikers`) and is explicitly a **simulated demo**, never real-world live cricket scores.

## Format
- 2 innings per match cycle
- 11 players per team
- 20 legal overs per innings (120 legal deliveries)
- Automatic rollover to the next `MatchCycle` when a match completes — `Match.lastSeq` **never resets**.

## Supported Delivery Types
- Dot balls (0 runs)
- Singles, doubles, triples (1, 2, 3 batter runs)
- Fours and sixes (4, 6 batter runs)
- Wides (`+1` extra, not a legal delivery)
- No-balls (`+1` extra, not a legal delivery, triggers a **free hit** on the next legal ball)
- Byes & leg-byes (legal deliveries, runs added to extras)
- Free hits (persists through wides/no-balls, clears after a legal delivery)

## Supported Dismissals
- `bowled`, `caught`, `lbw`, `run_out`
- On a **no-ball** or **free hit**, only `run_out` is allowed. All other dismissal attempts are rejected by the engine.

## Intentionally Excluded Edge Cases
- Stumping, hit wicket, obstructing the field, handled the ball, retired out, timed out
- Duckworth-Lewis-Stern (DLS) rain adjustments
- Super Over tie-breakers (tied matches are reported explicitly as `"Match tied"`)

## Bowling Rotation
- No bowler may bowl consecutive overs.
- Maximum **4 overs** (24 legal balls) per bowler in a T20 innings.

## Scoring Math
- **Overs**: quotient and remainder of legal balls (`17` legal balls = `2.5`, never `2.83`).
- **Run rate**: `runs / (legalBalls / 6)` (returns `0` when `legalBalls === 0`).
- **Chase metrics**: `runsRequired`, `ballsRemaining`, and `requiredRunRate` (never `Infinity`/`NaN`).
