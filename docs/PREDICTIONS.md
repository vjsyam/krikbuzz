# Prediction Game & Leaderboard Rules

## 1-Based Indexing Convention
Both `innings` and `over` are strictly **1-based**:
- `innings`: `1` (first innings) or `2` (second innings)
- `over`: `1` through `oversLimit` (e.g. `1..20` in T20)

Example: `{"innings": 1, "over": 2, "bucket": "6-10"}` predicts total team runs (including extras) in the **2nd over** of the **1st innings**.

## Prediction Window & Atomic Locking
- Fans may submit **one prediction per over** for the active match cycle (`UNIQUE(userId, cycleId, inningsNumber, overNumber)`).
- Predictions lock atomically when the **first delivery attempt** of that over commits (including a wide or no-ball).
- Both prediction submission (`submitPrediction`) and delivery persistence (`recordBall` / simulator) acquire a PostgreSQL `SELECT ... FOR UPDATE` lock on the `Match` row so concurrent requests cannot race the lock boundary.
- Duplicate or locked submissions return HTTP `409`.

## Scoring Matrix (Total Team Runs Including Extras)

| Actual \ Predicted | `0-5` | `6-10` | `11+` |
| --- | :---: | :---: | :---: |
| **`0-5`** | 10 | 3 | 0 |
| **`6-10`** | 3 | 10 | 3 |
| **`11+`** | 0 | 3 | 10 |

## Partial-Over Voiding (Explicit Product Decision)
If an innings ends partway through an over (10th wicket falls or chasing team reaches target before the 6th legal delivery), that incomplete over's predictions are **voided** rather than scored as a full over. Voided predictions do not award points and do not penalize a fan's accuracy.

## Leaderboard Tie-Breaking (Deterministic)
1. `points` / `totalPoints` descending
2. `correctCount` (exact hits) descending
3. `adjacentCount` descending
4. `settledCount` ascending (fewer attempts for same score)
5. `updatedAt` ascending (earlier achiever ranks ahead)

User email addresses are never included in leaderboard responses.
