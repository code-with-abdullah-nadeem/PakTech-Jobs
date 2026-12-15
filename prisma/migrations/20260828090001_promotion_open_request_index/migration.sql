-- Split out of 20260828090000_add_admin_alerts_and_billing so the INVOICED
-- enum value is committed before this index uses it (Postgres error 55P04).
--
-- The one-open-request-per-job guard must also cover INVOICED, otherwise a
-- recruiter could raise a second request while an invoice is outstanding.
DROP INDEX IF EXISTS "PromotionRequest_one_pending_per_job";
CREATE UNIQUE INDEX "PromotionRequest_one_open_per_job"
    ON "PromotionRequest"("jobPostId")
    WHERE "status" IN ('PENDING', 'INVOICED');
