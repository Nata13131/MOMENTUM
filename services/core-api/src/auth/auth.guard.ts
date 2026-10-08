import { getSession } from "./auth.service.js";

export function requireSession(
  authorizationHeader: string | undefined,
) {
  if (!authorizationHeader) {
    return undefined;
  }

  if (!authorizationHeader.startsWith("Bearer ")) {
    return undefined;
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();

  if (!token) {
    return undefined;
  }

  return getSession(token);
}