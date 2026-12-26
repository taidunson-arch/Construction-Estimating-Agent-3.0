import type { Request, RequestHandler } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, appUsersTable, firmSettingsTable } from "@workspace/db";
import { userContext, type Role, type User } from "../lib/identity";

export type Authenticate = (req: Request) => Promise<User | "anonymous" | "not_approved">;

const ownerEmails = () =>
  new Set(
    (process.env.OWNER_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );

// Clerk lookups are a network call. Approval itself is read from our table every time,
// so removing someone takes effect on their next request.
const identities = new Map<string, { email: string; name: string; at: number }>();

export const clerkAuthenticate: Authenticate = async (req) => {
  const { userId } = getAuth(req);
  if (!userId) return "anonymous";
  let identity = identities.get(userId);
  if (!identity || Date.now() - identity.at > 60_000) {
    const user = await clerkClient.users.getUser(userId);
    const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
    if (!primary || primary.verification?.status !== "verified") return "not_approved";
    identity = {
      email: primary.emailAddress.toLowerCase(),
      name: [user.firstName, user.lastName].filter(Boolean).join(" "),
      at: Date.now(),
    };
    identities.set(userId, identity);
  }
  const [row] = await db.select().from(appUsersTable).where(eq(appUsersTable.email, identity.email));
  if (ownerEmails().has(identity.email)) {
    if (row) return { email: row.email, name: row.name, role: "principal" };
    const [settings] = await db.select().from(firmSettingsTable).limit(1);
    const owner = {
      email: identity.email,
      // Matches the seeded estimator of record so existing sign-offs stay attributable.
      name: settings?.defaultPrincipalApprover || identity.name || identity.email,
      role: "principal" as const,
    };
    await db.insert(appUsersTable).values(owner).onConflictDoNothing();
    return owner;
  }
  return row ? { email: row.email, name: row.name, role: row.role as Role } : "not_approved";
};

/** Writes that change who may do what, or the rules everyone works under. */
const PRINCIPAL_ONLY: [string, RegExp][] = [
  ["*", /^\/users(\/|$)/],
  ["PATCH", /^\/settings$/],
  ["PATCH", /^\/skills\//],
  ["PATCH", /^\/readiness\/criteria$/],
  ["DELETE", /^\/pursuits\/[^/]+$/],
];
// Calculations that store nothing.
const READ_ONLY_POSTS = [/^\/regulatory\/evaluate$/];
const NAME_FIELDS = ["actor", "approverName", "approver", "reviewerName", "reviewer", "updatedBy", "lockedBy"];

export function requireUser(authenticate: Authenticate): RequestHandler {
  return async (req, res, next) => {
    if (req.path === "/healthz") return next();
    const user = await authenticate(req);
    if (user === "anonymous") {
      res.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (user === "not_approved") {
      res.status(403).json({ error: "This account has not been approved for this workspace." });
      return;
    }
    const write = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if (write) {
      if (req.get("sec-fetch-site") === "cross-site") {
        res.status(403).json({ error: "Cross-site requests are not accepted." });
        return;
      }
      if (user.role === "viewer" && !READ_ONLY_POSTS.some((p) => p.test(req.path))) {
        res.status(403).json({ error: "Your account has read-only access." });
        return;
      }
      // Who did it comes from the session, never from what the browser typed.
      if (req.body && typeof req.body === "object" && !/^\/users/.test(req.path)) {
        for (const field of NAME_FIELDS) if (field in req.body) req.body[field] = user.name;
        if ("approverRole" in req.body)
          req.body.approverRole = user.role === "principal" ? "Principal" : "Estimator of Record";
      }
    }
    if (
      user.role !== "principal" &&
      PRINCIPAL_ONLY.some(([method, path]) => (method === "*" || method === req.method) && path.test(req.path))
    ) {
      res.status(403).json({ error: "Only a principal can do this." });
      return;
    }
    userContext.run(user, next);
  };
}
