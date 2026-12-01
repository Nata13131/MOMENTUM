-- Add short, case-insensitive unique usernames while preserving UUID user IDs.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username VARCHAR(32);
-- Backfill existing accounts. The first owner receives the login owner.
WITH ranked_users AS (
  SELECT id, role, name, ROW_NUMBER() OVER (PARTITION BY role ORDER BY created_at, id) AS role_number
  FROM users
  WHERE username IS NULL
), generated_usernames AS (
  SELECT id, CASE
    WHEN role = 'owner' AND role_number = 1 THEN 'owner'
    WHEN NULLIF(regexp_replace(lower(name), '[^a-z0-9]+', '', 'g'), '') IS NOT NULL
      THEN left(trim(both '_' FROM regexp_replace(lower(name), '[^a-z0-9]+', '_', 'g')), 14) || '_' || left(replace(id::text, '-', ''), 16)
    ELSE 'user_' || left(replace(id::text, '-', ''), 16)
  END AS username
  FROM ranked_users
)
UPDATE users AS target
SET username = generated.username
FROM generated_usernames AS generated
WHERE target.id = generated.id;
ALTER TABLE users
  ALTER COLUMN username SET NOT NULL;
ALTER TABLE users
  ADD CONSTRAINT users_username_format_chk
  CHECK (username = lower(username) AND username ~ '^[a-z0-9][a-z0-9._-]{2,31}$');
CREATE UNIQUE INDEX users_username_lower_uidx
  ON users (lower(username));
COMMENT ON COLUMN users.username IS
  'Short unique login; UUID remains the immutable internal user identifier.';
ALTER TABLE users ALTER COLUMN username SET DEFAULT ('user_' || left(replace(gen_random_uuid()::text, '-', ''), 26));