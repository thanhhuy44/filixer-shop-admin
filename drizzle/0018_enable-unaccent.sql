-- TASK-15.1: accent-insensitive search for Vietnamese catalog/customer data.
-- `unaccent` is a trusted extension on PostgreSQL 13+, so the database owner
-- (Neon `neondb_owner`, verified 2026-11-12) can install it without superuser.
-- The function is STABLE: no plain expression index is possible; the catalog is
-- small, so search stays a sequential scan. An IMMUTABLE wrapper + expression
-- index is the follow-up if the tables grow.
CREATE EXTENSION IF NOT EXISTS unaccent;
