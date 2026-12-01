ALTER TABLE user_invitations
    ADD COLUMN organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    ADD COLUMN organization_role VARCHAR(20);

ALTER TABLE user_invitations
    ADD CONSTRAINT user_invitations_organization_role_check
    CHECK (
        organization_role IS NULL
        OR organization_role IN ('admin', 'operator')
    );

CREATE INDEX idx_user_invitations_organization_id
    ON user_invitations(organization_id);