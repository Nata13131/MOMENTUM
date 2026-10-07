import { randomUUID } from "node:crypto";

import type { AuthSession } from "./auth.types.js";
import type { UserRole } from "../user/user.types.js";

const sessions = new Map<string, AuthSession>();

const SESSION_DURATION_MS = 1000 * 60 * 60 * 24;

export function createSession(
  userId: string,
  role: UserRole,
): string {
  const token = randomUUID();

  const now = Date.now();

  const session: AuthSession = {
    userId,
    role,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_DURATION_MS).toISOString(),
  };

  sessions.set(token, session);

  return token;
}

export function getSession(
  token: string,
): AuthSession | undefined {
  const session = sessions.get(token);

  if (!session) {
    return undefined;
  }

  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    sessions.delete(token);
    return undefined;
  }

  return session;
}

export function deleteSession(token: string): void {
  sessions.delete(token);
}