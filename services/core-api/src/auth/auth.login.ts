import { getUserById } from "../user/user.service.js";
import { createSession } from "./auth.service.js";
import { verifyPassword } from "./password.service.js";

export async function login(
  userId: string,
  password: string,
): Promise<string | undefined> {
  const user = await getUserById(userId);

  if (!user || !user.active) {
    return undefined;
  }

  const passwordIsValid = await verifyPassword(user.id, password);

  if (!passwordIsValid) {
    return undefined;
  }

  return createSession(user.id, user.role);
}
