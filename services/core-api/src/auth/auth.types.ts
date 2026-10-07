import type { UserRole } from "../user/user.types.js";

export interface AuthSession {
  userId: string;
  role: UserRole;
  createdAt: string;
  expiresAt: string;
}