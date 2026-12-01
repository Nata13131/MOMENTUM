export type WorkspaceType = "master" | "worker";

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  organizationId: string;
  ownerId: string;
  active: boolean;
  createdAt: string;
}