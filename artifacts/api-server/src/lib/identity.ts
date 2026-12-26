import { AsyncLocalStorage } from "node:async_hooks";

export type Role = "principal" | "estimator" | "viewer";
export interface User {
  email: string;
  name: string;
  role: Role;
}
export const userContext = new AsyncLocalStorage<User>();
export const currentUser = () => userContext.getStore();

/** Names allowed to sign for a pursuit. A signed-in principal may sign any pursuit. */
export function signers(p: { estimatorOfRecord: string; principalApprover: string }) {
  const user = currentUser();
  const assigned = [p.estimatorOfRecord, p.principalApprover];
  if (user?.role === "principal") assigned.push(user.name);
  return [...new Set(assigned.map((n) => n.trim()).filter(Boolean))];
}
