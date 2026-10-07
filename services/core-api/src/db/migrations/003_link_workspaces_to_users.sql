DELETE FROM workspaces
WHERE owner_id = 'user-db-test';

ALTER TABLE workspaces
ALTER COLUMN owner_id TYPE UUID
USING owner_id::UUID;

ALTER TABLE workspaces
ADD CONSTRAINT fk_workspaces_owner
FOREIGN KEY (owner_id)
REFERENCES users(id);