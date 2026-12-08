-- Fix search: the original search_businesses only matched whole words via
-- full-text search, so partial typing ("jerr") and single letters returned
-- nothing. This version also matches partial substrings on name/city/address
-- (case-insensitive), while keeping full-text ranking for multi-word queries.

-- Trigram indexes make the ILIKE '%term%' substring matches fast.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_businesses_name_trgm ON businesses USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_businesses_city_trgm ON businesses USING gin (city gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_businesses_address_trgm ON businesses USING gin (address gin_trgm_ops);

CREATE OR REPLACE FUNCTION search_businesses(search_term TEXT, category_filter business_category DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  name TEXT,
  category business_category,
  address TEXT,
  city TEXT,
  avg_overall_rating NUMERIC,
  review_count INTEGER,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  rank REAL
) AS $$
DECLARE
  term TEXT := btrim(COALESCE(search_term, ''));
  pattern TEXT := '%' || term || '%';
BEGIN
  IF term = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    b.id, b.name, b.category, b.address, b.city,
    b.avg_overall_rating, b.review_count,
    b.latitude, b.longitude,
    GREATEST(
      ts_rank(b.fts, websearch_to_tsquery('english', term)),
      CASE WHEN b.name ILIKE term || '%' THEN 0.6 ELSE 0 END,  -- starts-with: best
      CASE WHEN b.name ILIKE pattern THEN 0.4 ELSE 0 END,      -- name contains
      CASE WHEN b.city ILIKE pattern OR b.address ILIKE pattern THEN 0.2 ELSE 0 END
    )::real AS rank
  FROM businesses b
  WHERE
    (
      b.fts @@ websearch_to_tsquery('english', term)
      OR b.name ILIKE pattern
      OR b.city ILIKE pattern
      OR b.address ILIKE pattern
    )
    AND (category_filter IS NULL OR b.category = category_filter)
  ORDER BY rank DESC, b.review_count DESC NULLS LAST
  LIMIT 50;
END;
$$ LANGUAGE plpgsql STABLE;
