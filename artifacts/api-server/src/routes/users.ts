import { Router, type IRouter } from "express";
import { asc, eq } from "drizzle-orm";
import { db, appUsersTable } from "@workspace/db";
import { SaveUserBody } from "@workspace/api-zod";
import { currentUser } from "../lib/identity";
import { appendAuditEntry } from "../lib/auditLog";

const router: IRouter = Router();
const shape = (u: typeof appUsersTable.$inferSelect) => ({ email: u.email, name: u.name, role: u.role });

router.get("/me", (_req, res) => {
  res.json(currentUser());
});
router.get("/users", async (_req, res) => {
  res.json((await db.select().from(appUsersTable).orderBy(asc(appUsersTable.email))).map(shape));
});
router.post("/users", async (req, res) => {
  const parsed = SaveUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email, name and role." });
    return;
  }
  const user = { ...parsed.data, email: parsed.data.email.trim().toLowerCase(), name: parsed.data.name.trim() };
  if (user.email === currentUser()?.email && user.role !== "principal") {
    res.status(400).json({ error: "You cannot remove your own principal access." });
    return;
  }
  const [saved] = await db
    .insert(appUsersTable)
    .values(user)
    .onConflictDoUpdate({ target: appUsersTable.email, set: { name: user.name, role: user.role } })
    .returning();
  await appendAuditEntry({
    actor: currentUser()!.name,
    action: "USER_ACCESS_SAVED",
    entityType: "user_access",
    detail: `${saved.email} approved as ${saved.role}.`,
  });
  res.json(shape(saved));
});
router.delete("/users/:email", async (req, res) => {
  const email = String(req.params.email).toLowerCase();
  if (email === currentUser()?.email) {
    res.status(400).json({ error: "You cannot remove your own access." });
    return;
  }
  const [removed] = await db.delete(appUsersTable).where(eq(appUsersTable.email, email)).returning();
  if (!removed) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  await appendAuditEntry({
    actor: currentUser()!.name,
    action: "USER_ACCESS_REMOVED",
    entityType: "user_access",
    detail: `${email} removed.`,
  });
  res.status(204).end();
});
export default router;
