-- CreateEnum
CREATE TYPE "FeedKind" AS ENUM ('GREENHOUSE', 'LEVER', 'ASHBY', 'REMOTIVE', 'REMOTEOK', 'JOBICY', 'HIMALAYAS');
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'ACTIVE', 'CONVERTED', 'UNSUBSCRIBED', 'BOUNCED', 'COMPLAINED', 'INVALID', 'EXHAUSTED', 'PAUSED');
CREATE TYPE "LeadSource" AS ENUM ('JOB_DESCRIPTION', 'COMPANY_WEBSITE', 'ADMIN_IMPORT');

-- AlterTable
ALTER TABLE "JobPost" ADD COLUMN "source" TEXT,
ADD COLUMN "externalId" TEXT,
ADD COLUMN "companyName" TEXT,
ADD COLUMN "companyLogoUrl" TEXT,
ADD COLUMN "sourceUrl" TEXT,
ADD COLUMN "lastSeenAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "JobPost_source_externalId_key" ON "JobPost"("source", "externalId");
CREATE INDEX "JobPost_source_idx" ON "JobPost"("source");

-- CreateTable
CREATE TABLE "FeedSource" (
    "id" TEXT NOT NULL,
    "kind" "FeedKind" NOT NULL,
    "identifier" TEXT NOT NULL DEFAULT '',
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "requirePakistanEligible" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "lastError" TEXT,
    "lastFetched" INTEGER NOT NULL DEFAULT 0,
    "lastImported" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedSource_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeedSource_kind_identifier_key" ON "FeedSource"("kind", "identifier");

CREATE TABLE "EmployerLead" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "companyName" TEXT,
    "domain" TEXT,
    "source" "LeadSource" NOT NULL,
    "sourceUrl" TEXT,
    "jobTitle" TEXT,
    "jobPostId" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "step" INTEGER NOT NULL DEFAULT 0,
    "lastContactedAt" TIMESTAMP(3),
    "nextContactAt" TIMESTAMP(3),
    "unsubscribeToken" TEXT NOT NULL,
    "convertedUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployerLead_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployerLead_email_key" ON "EmployerLead"("email");
CREATE UNIQUE INDEX "EmployerLead_unsubscribeToken_key" ON "EmployerLead"("unsubscribeToken");
CREATE INDEX "EmployerLead_status_nextContactAt_idx" ON "EmployerLead"("status", "nextContactAt");
CREATE INDEX "EmployerLead_domain_idx" ON "EmployerLead"("domain");

CREATE TABLE "LeadEmailLog" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "resendId" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadEmailLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadEmailLog_leadId_idx" ON "LeadEmailLog"("leadId");
CREATE INDEX "LeadEmailLog_sentAt_idx" ON "LeadEmailLog"("sentAt");
CREATE INDEX "LeadEmailLog_resendId_idx" ON "LeadEmailLog"("resendId");
ALTER TABLE "LeadEmailLog" ADD CONSTRAINT "LeadEmailLog_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "EmployerLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CompanyTarget" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "companyName" TEXT,
    "lastCrawledAt" TIMESTAMP(3),
    "emailsFound" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CompanyTarget_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CompanyTarget_domain_key" ON "CompanyTarget"("domain");

CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
