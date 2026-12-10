-- Allow businesses without coordinates. When an admin approves a submitted
-- place whose address can't be geocoded, it should still be published (visible
-- in search and lists) and simply not appear on the map until coordinates are
-- added. The NOT NULL constraints on latitude/longitude blocked that.
ALTER TABLE businesses ALTER COLUMN latitude DROP NOT NULL;
ALTER TABLE businesses ALTER COLUMN longitude DROP NOT NULL;
