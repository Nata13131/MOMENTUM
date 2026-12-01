export type UserRole = "owner" | "admin" | "operator";

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}