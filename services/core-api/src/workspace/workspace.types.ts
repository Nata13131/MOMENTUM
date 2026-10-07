export type WorkspaceType = "master" | "worker";

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  ownerId: string;
  active: boolean;
  createdAt: string;
}