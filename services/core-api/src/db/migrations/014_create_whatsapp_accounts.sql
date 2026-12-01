CREATE UNIQUE INDEX IF NOT EXISTS
    workspaces_id_organization_owner_uidx
ON workspaces (id, organization_id, owner_id);

CREATE TABLE whatsapp_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    workspace_id UUID NOT NULL,

    name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(30),
    status VARCHAR(20) NOT NULL DEFAULT 'disconnected',

    active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT whatsapp_accounts_status_check
        CHECK (status IN ('disconnected', 'connecting', 'connected', 'error')),

    CONSTRAINT whatsapp_accounts_organization_owner_fk
        FOREIGN KEY (organization_id, owner_id)
        REFERENCES organization_members (organization_id, user_id),

    CONSTRAINT whatsapp_accounts_workspace_owner_fk
        FOREIGN KEY (workspace_id, organization_id, owner_id)
        REFERENCES workspaces (id, organization_id, owner_id)
);
