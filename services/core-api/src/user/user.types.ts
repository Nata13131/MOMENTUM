export type UserRole = "owner" | "admin" | "operator";

export interface User {
  id: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}