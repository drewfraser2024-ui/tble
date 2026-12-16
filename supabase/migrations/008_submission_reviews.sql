-- Submission reviews
-- A place submission now carries the submitter's first review + receipt with it.
-- The review can't live in `reviews` yet (that table requires a real business_id),
-- so we hold it on the submission row. When an admin approves the place, the API
-- creates the business AND promotes this held review into `reviews` (with its
-- AI-verified receipt status), so it goes live automatically.
--
-- Value ranges (rating 1-5, confidence 0-100, status in unverified/pending/verified)
-- are enforced in the app and in /api/verify-receipt, so no DB CHECK constraints are
-- added here.

ALTER TABLE business_submissions
  ADD COLUMN IF NOT EXISTS review_text TEXT,
  ADD COLUMN IF NOT EXISTS review_overall_rating SMALLINT,
  -- Array of { compartment, criterion, rating } objects.
  ADD COLUMN IF NOT EXISTS review_ratings JSONB,
  ADD COLUMN IF NOT EXISTS receipt_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS receipt_url TEXT,
  ADD COLUMN IF NOT EXISTS receipt_total NUMERIC,
  ADD COLUMN IF NOT EXISTS receipt_dated_on DATE,
  ADD COLUMN IF NOT EXISTS review_verification_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS review_verification_confidence SMALLINT;

-- NOTE: review_verification_status / confidence / receipt_* are written ONLY by the
-- server (service-role key, in /api/verify-receipt) — never trusted from the client —
-- so a submitter cannot forge a "verified" badge for their held review.
