CREATE TABLE IF NOT EXISTS global_phone_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    phone_normalized VARCHAR(20) NOT NULL UNIQUE,

    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    first_seen_by_user_id UUID
        REFERENCES users(id) ON DELETE SET NULL,

    first_seen_organization_id UUID
        REFERENCES organizations(id) ON DELETE SET NULL,

    source VARCHAR(30) NOT NULL DEFAULT 'manual'
        CHECK (source IN ('manual', 'whatsapp_incoming', 'import')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_global_phone_registry_first_seen_user
    ON global_phone_registry (first_seen_by_user_id);

CREATE INDEX IF NOT EXISTS idx_global_phone_registry_first_seen_org
    ON global_phone_registry (first_seen_organization_id);