import { randomUUID } from "node:crypto";
import type { Workspace, WorkspaceType } from "./workspace.types.js";

const workspaces: Workspace[] = [];

export function createWorkspace(
  name: string,
  type: WorkspaceType,
  ownerId: string,
): Workspace {
  const workspace: Workspace = {
    id: randomUUID(),
    name,
    type,
    ownerId,
    active: true,
    createdAt: new Date().toISOString(),
  };

  workspaces.push(workspace);

  return workspace;
}

export function getWorkspaces(): Workspace[] {
  return [...workspaces];
}