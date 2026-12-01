-- Add an explicit organization boundary to workspaces.
-- Backfill only when the workspace owner has exactly one active membership.
-- Ambiguous and unassigned workspaces remain unscoped and are denied by the API
-- until an administrator assigns them deliberately.
ALTER TABLE workspaces
    ADD COLUMN IF NOT EXISTS organization_id UUID;

UPDATE workspaces AS w
SET organization_id = (
    SELECT om.organization_id
    FROM organization_members AS om
    WHERE om.user_id = w.owner_id
      AND om.active = TRUE
    LIMIT 1
)
WHERE w.organization_id IS NULL
  AND (
      SELECT COUNT(DISTINCT om.organization_id)
      FROM organization_members AS om
      WHERE om.user_id = w.owner_id
        AND om.active = TRUE
  ) = 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_workspaces_organization_owner_membership'
          AND conrelid = 'workspaces'::regclass
    ) THEN
        ALTER TABLE workspaces
            ADD CONSTRAINT fk_workspaces_organization_owner_membership
            FOREIGN KEY (organization_id, owner_id)
            REFERENCES organization_members (organization_id, user_id)
            ON DELETE RESTRICT;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_workspaces_organization_owner
    ON workspaces (organization_id, owner_id)
    WHERE organization_id IS NOT NULL;
