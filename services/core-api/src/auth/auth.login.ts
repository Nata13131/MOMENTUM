import { getUserById } from "../user/user.service.js";
import { createSession } from "./auth.service.js";

export async function login(
  userId: string,
): Promise<string | undefined> {
  const user = await getUserById(userId);

  if (!user || !user.active) {
    return undefined;
  }

  return createSession(user.id, user.role);
}