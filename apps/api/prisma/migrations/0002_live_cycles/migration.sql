-- AlterEnum
ALTER TYPE "PredictionStatus" ADD VALUE 'VOID';

-- DropIndex
DROP INDEX "Prediction_matchId_userId_innings_over_key";

-- DropIndex
DROP INDEX "LeaderboardEntry_matchId_userId_key";

-- DropIndex
DROP INDEX "InningsSummary_matchId_innings_key";

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "cycle" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "cycleStart" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "freeHit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "partner" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "squads" JSONB,
ADD COLUMN     "striker" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Ball" ADD COLUMN     "cycle" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "freeHit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "nonStriker" TEXT;

-- AlterTable
ALTER TABLE "Prediction" ADD COLUMN     "cycle" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "LeaderboardEntry" ADD COLUMN     "cycle" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "InningsSummary" ADD COLUMN     "cycle" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "PushSubscription" ADD COLUMN     "owner" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "MatchCycle" (
    "matchId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "score" JSONB NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchCycle_pkey" PRIMARY KEY ("matchId","cycle")
);

-- CreateTable
CREATE TABLE "OverResult" (
    "matchId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "runs" INTEGER NOT NULL,

    CONSTRAINT "OverResult_pkey" PRIMARY KEY ("matchId","cycle","innings","over")
);

-- CreateTable
CREATE TABLE "ProviderSyncState" (
    "key" TEXT NOT NULL,
    "data" JSONB,
    "lastSuccess" TIMESTAMP(3),
    "lastError" TEXT,
    "nextAttempt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProviderSyncState_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "NotificationDelivery" (
    "subscriptionId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("subscriptionId","matchId","seq")
);

-- CreateTable
CREATE TABLE "MatchFollow" (
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchFollow_pkey" PRIMARY KEY ("userId","matchId")
);

-- CreateIndex
CREATE INDEX "ProviderSyncState_nextAttempt_idx" ON "ProviderSyncState"("nextAttempt");

-- CreateIndex
CREATE INDEX "Match_status_idx" ON "Match"("status");

-- CreateIndex
CREATE INDEX "Ball_matchId_cycle_innings_over_idx" ON "Ball"("matchId", "cycle", "innings", "over");

-- CreateIndex
CREATE UNIQUE INDEX "Prediction_matchId_cycle_userId_innings_over_key" ON "Prediction"("matchId", "cycle", "userId", "innings", "over");

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardEntry_matchId_cycle_userId_key" ON "LeaderboardEntry"("matchId", "cycle", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "InningsSummary_matchId_cycle_innings_key" ON "InningsSummary"("matchId", "cycle", "innings");

