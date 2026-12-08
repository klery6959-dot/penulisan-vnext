-- Add a covering index for the composite ownership FK on snapshot items.
-- Additive and data-preserving; no manuscript rows are modified.
CREATE INDEX IF NOT EXISTS project_snapshot_items_snapshot_user_idx
  ON public.project_snapshot_items (snapshot_id, user_id);
