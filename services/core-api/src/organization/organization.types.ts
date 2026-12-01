export type OrganizationRole = "admin" | "operator";

export interface Organization {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface OrganizationMember {
  organizationId: string;
  userId: string;
  name: string;
  role: OrganizationRole;
  active: boolean;
  createdAt: string;
}