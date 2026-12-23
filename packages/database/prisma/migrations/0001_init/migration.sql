-- Krikbuzz Live — Initial Normalized PostgreSQL Schema + Integrity Constraints
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE "UserRole" AS ENUM ('FAN', 'ADMIN');
CREATE TYPE "MatchFormat" AS ENUM ('T20', 'ODI', 'T10');
CREATE TYPE "MatchStatus" AS ENUM ('SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED');
CREATE TYPE "PlayerRole" AS ENUM ('BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER');
CREATE TYPE "ExtraType" AS ENUM ('NONE', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE');
CREATE TYPE "PredictionBucket" AS ENUM ('0-5', '6-10', '11+');
CREATE TYPE "PredictionStatus" AS ENUM ('OPEN', 'LOCKED', 'SETTLED');
CREATE TYPE "ModerationStatus" AS ENUM ('ALLOWED', 'BLOCKED');
CREATE TYPE "GenerationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'UNCONFIGURED');

-- Tables
CREATE TABLE "User" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'FAN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Team" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "abbreviation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Player" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "teamId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" "PlayerRole" NOT NULL,
    "battingOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Player_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Player_battingOrder_positive" CHECK ("battingOrder" >= 1)
);

CREATE TABLE "Match" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "format" "MatchFormat" NOT NULL DEFAULT 'T20',
    "oversLimit" INTEGER NOT NULL DEFAULT 20,
    "status" "MatchStatus" NOT NULL DEFAULT 'SCHEDULED',
    "teamAId" UUID NOT NULL,
    "teamBId" UUID NOT NULL,
    "currentCycle" INTEGER NOT NULL DEFAULT 1,
    "currentInnings" INTEGER NOT NULL DEFAULT 1,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Match_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Match_oversLimit_positive" CHECK ("oversLimit" >= 1),
    CONSTRAINT "Match_currentCycle_positive" CHECK ("currentCycle" >= 1),
    CONSTRAINT "Match_currentInnings_valid" CHECK ("currentInnings" IN (1, 2)),
    CONSTRAINT "Match_lastSeq_nonnegative" CHECK ("lastSeq" >= 0),
    CONSTRAINT "Match_distinct_teams" CHECK ("teamAId" <> "teamBId")
);

CREATE TABLE "MatchCycle" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "matchId" TEXT NOT NULL,
    "cycleNumber" INTEGER NOT NULL,
    "teamAId" UUID NOT NULL,
    "teamBId" UUID NOT NULL,
    "result" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "MatchCycle_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MatchCycle_cycleNumber_positive" CHECK ("cycleNumber" >= 1)
);

CREATE TABLE "Innings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycleId" UUID NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "battingTeamId" UUID NOT NULL,
    "bowlingTeamId" UUID NOT NULL,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "legalBalls" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "Innings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Innings_number_valid" CHECK ("inningsNumber" IN (1, 2)),
    CONSTRAINT "Innings_runs_nonnegative" CHECK ("runs" >= 0),
    CONSTRAINT "Innings_wickets_range" CHECK ("wickets" >= 0 AND "wickets" <= 10),
    CONSTRAINT "Innings_legalBalls_nonnegative" CHECK ("legalBalls" >= 0),
    CONSTRAINT "Innings_target_positive" CHECK ("target" IS NULL OR "target" >= 1)
);

CREATE TABLE "Ball" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "matchId" TEXT NOT NULL,
    "cycleId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "overNumber" INTEGER NOT NULL,
    "deliveryNumber" INTEGER NOT NULL,
    "legalBallIndex" INTEGER NOT NULL,
    "batter" TEXT NOT NULL,
    "nonStriker" TEXT NOT NULL,
    "bowler" TEXT NOT NULL,
    "batterRuns" INTEGER NOT NULL,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "extrasType" "ExtraType" NOT NULL DEFAULT 'NONE',
    "totalRuns" INTEGER NOT NULL,
    "isLegal" BOOLEAN NOT NULL,
    "isWicket" BOOLEAN NOT NULL DEFAULT false,
    "dismissalType" TEXT,
    "postRuns" INTEGER NOT NULL,
    "postWickets" INTEGER NOT NULL,
    "postLegalBalls" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "eventTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ball_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Ball_seq_positive" CHECK ("seq" >= 1),
    CONSTRAINT "Ball_innings_valid" CHECK ("inningsNumber" IN (1, 2)),
    CONSTRAINT "Ball_over_positive" CHECK ("overNumber" >= 1),
    CONSTRAINT "Ball_delivery_positive" CHECK ("deliveryNumber" >= 1),
    CONSTRAINT "Ball_batterRuns_nonnegative" CHECK ("batterRuns" >= 0),
    CONSTRAINT "Ball_extras_nonnegative" CHECK ("extras" >= 0),
    CONSTRAINT "Ball_totalRuns_nonnegative" CHECK ("totalRuns" >= 0),
    CONSTRAINT "Ball_postRuns_nonnegative" CHECK ("postRuns" >= 0),
    CONSTRAINT "Ball_postWickets_range" CHECK ("postWickets" >= 0 AND "postWickets" <= 10),
    CONSTRAINT "Ball_postLegalBalls_nonnegative" CHECK ("postLegalBalls" >= 0)
);

CREATE TABLE "BallCommentary" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ballId" UUID NOT NULL,
    "text" TEXT,
    "status" "GenerationStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT,
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BallCommentary_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Prediction" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycleId" UUID NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "overNumber" INTEGER NOT NULL,
    "bucket" "PredictionBucket" NOT NULL,
    "status" "PredictionStatus" NOT NULL DEFAULT 'OPEN',
    "points" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    CONSTRAINT "Prediction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Prediction_innings_valid" CHECK ("inningsNumber" IN (1, 2)),
    CONSTRAINT "Prediction_over_positive" CHECK ("overNumber" >= 1),
    CONSTRAINT "Prediction_points_valid" CHECK ("points" IS NULL OR "points" IN (0, 3, 10))
);

CREATE TABLE "OverResult" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cycleId" UUID NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "overNumber" INTEGER NOT NULL,
    "actualRuns" INTEGER NOT NULL DEFAULT 0,
    "actualBucket" "PredictionBucket" NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OverResult_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OverResult_actualRuns_nonnegative" CHECK ("actualRuns" >= 0),
    CONSTRAINT "OverResult_innings_valid" CHECK ("inningsNumber" IN (1, 2)),
    CONSTRAINT "OverResult_over_positive" CHECK ("overNumber" >= 1)
);

CREATE TABLE "LeaderboardEntry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "totalPoints" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "adjacentCount" INTEGER NOT NULL DEFAULT 0,
    "settledCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaderboardEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Leaderboard_points_nonnegative" CHECK ("totalPoints" >= 0),
    CONSTRAINT "Leaderboard_correct_nonnegative" CHECK ("correctCount" >= 0),
    CONSTRAINT "Leaderboard_adjacent_nonnegative" CHECK ("adjacentCount" >= 0),
    CONSTRAINT "Leaderboard_settled_nonnegative" CHECK ("settledCount" >= 0)
);

CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "matchId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'ALLOWED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InningsSummary" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "inningsId" UUID NOT NULL,
    "highlights" JSONB NOT NULL,
    "status" "GenerationStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT,
    "model" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InningsSummary_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InningsSummary_three_highlights" CHECK (
      jsonb_typeof("highlights") = 'array' AND jsonb_array_length("highlights") = 3
    )
);

CREATE TABLE "OutboxEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "eventType" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "seq" INTEGER,
    "payload" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OutboxEvent_attempts_nonnegative" CHECK ("attempts" >= 0)
);

CREATE TABLE "PushSubscription" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID,
    "anonId" TEXT,
    "matchId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "preferences" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SimulationState" (
    "matchId" TEXT NOT NULL,
    "running" BOOLEAN NOT NULL DEFAULT false,
    "intervalMs" INTEGER NOT NULL DEFAULT 2000,
    "targetBalls" INTEGER,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SimulationState_pkey" PRIMARY KEY ("matchId"),
    CONSTRAINT "SimulationState_interval_positive" CHECK ("intervalMs" >= 100)
);

-- Unique Indexes
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "Team_name_key" ON "Team"("name");
CREATE UNIQUE INDEX "Team_abbreviation_key" ON "Team"("abbreviation");
CREATE UNIQUE INDEX "Player_teamId_battingOrder_key" ON "Player"("teamId", "battingOrder");
CREATE UNIQUE INDEX "Match_slug_key" ON "Match"("slug");
CREATE UNIQUE INDEX "MatchCycle_matchId_cycleNumber_key" ON "MatchCycle"("matchId", "cycleNumber");
CREATE UNIQUE INDEX "Innings_cycleId_inningsNumber_key" ON "Innings"("cycleId", "inningsNumber");
CREATE UNIQUE INDEX "Ball_matchId_seq_key" ON "Ball"("matchId", "seq");
CREATE UNIQUE INDEX "BallCommentary_ballId_key" ON "BallCommentary"("ballId");
CREATE UNIQUE INDEX "Prediction_userId_cycleId_inningsNumber_overNumber_key" ON "Prediction"("userId", "cycleId", "inningsNumber", "overNumber");
CREATE UNIQUE INDEX "OverResult_cycleId_inningsNumber_overNumber_key" ON "OverResult"("cycleId", "inningsNumber", "overNumber");
CREATE UNIQUE INDEX "LeaderboardEntry_userId_cycleId_key" ON "LeaderboardEntry"("userId", "cycleId");
CREATE UNIQUE INDEX "InningsSummary_inningsId_key" ON "InningsSummary"("inningsId");
CREATE UNIQUE INDEX "PushSubscription_matchId_endpoint_key" ON "PushSubscription"("matchId", "endpoint");

-- Query Indexes
CREATE INDEX "Player_teamId_idx" ON "Player"("teamId");
CREATE INDEX "MatchCycle_matchId_startedAt_idx" ON "MatchCycle"("matchId", "startedAt" DESC);
CREATE INDEX "Ball_matchId_seq_idx" ON "Ball"("matchId", "seq");
CREATE INDEX "Ball_cycleId_inningsNumber_overNumber_idx" ON "Ball"("cycleId", "inningsNumber", "overNumber");
CREATE INDEX "Prediction_cycleId_inningsNumber_overNumber_status_idx" ON "Prediction"("cycleId", "inningsNumber", "overNumber", "status");
CREATE INDEX "LeaderboardEntry_cycleId_totalPoints_correctCount_idx" ON "LeaderboardEntry"("cycleId", "totalPoints" DESC, "correctCount" DESC);
CREATE INDEX "ChatMessage_matchId_createdAt_idx" ON "ChatMessage"("matchId", "createdAt" DESC);
CREATE INDEX "OutboxEvent_publishedAt_createdAt_idx" ON "OutboxEvent"("publishedAt", "createdAt");
CREATE INDEX "OutboxEvent_matchId_seq_idx" ON "OutboxEvent"("matchId", "seq");
CREATE INDEX "PushSubscription_matchId_idx" ON "PushSubscription"("matchId");

-- Foreign Keys
ALTER TABLE "Player" ADD CONSTRAINT "Player_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Match" ADD CONSTRAINT "Match_teamAId_fkey" FOREIGN KEY ("teamAId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Match" ADD CONSTRAINT "Match_teamBId_fkey" FOREIGN KEY ("teamBId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MatchCycle" ADD CONSTRAINT "MatchCycle_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchCycle" ADD CONSTRAINT "MatchCycle_teamAId_fkey" FOREIGN KEY ("teamAId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MatchCycle" ADD CONSTRAINT "MatchCycle_teamBId_fkey" FOREIGN KEY ("teamBId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatchCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_battingTeamId_fkey" FOREIGN KEY ("battingTeamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_bowlingTeamId_fkey" FOREIGN KEY ("bowlingTeamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Ball" ADD CONSTRAINT "Ball_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Ball" ADD CONSTRAINT "Ball_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatchCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BallCommentary" ADD CONSTRAINT "BallCommentary_ballId_fkey" FOREIGN KEY ("ballId") REFERENCES "Ball"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatchCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OverResult" ADD CONSTRAINT "OverResult_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatchCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaderboardEntry" ADD CONSTRAINT "LeaderboardEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaderboardEntry" ADD CONSTRAINT "LeaderboardEntry_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MatchCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InningsSummary" ADD CONSTRAINT "InningsSummary_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "Innings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SimulationState" ADD CONSTRAINT "SimulationState_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
