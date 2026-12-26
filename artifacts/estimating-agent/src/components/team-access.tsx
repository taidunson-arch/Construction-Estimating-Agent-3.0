import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListUsersQueryKey,
  useListUsers,
  useRemoveUser,
  useSaveUser,
  type Me,
} from "@workspace/api-client-react";
import { Panel, Field, ErrorState, errMsg } from "@/components/kit";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useMe } from "@/lib/me";

const ROLES = [
  { value: "estimator", label: "Estimator" },
  { value: "principal", label: "Principal" },
  { value: "viewer", label: "Viewer (read only)" },
];

export function TeamAccess() {
  const me = useMe();
  if (me.role !== "principal") return null;
  return <Manage />;
}

function Manage() {
  const me = useMe();
  const users = useListUsers();
  const save = useSaveUser();
  const remove = useRemoveUser();
  const client = useQueryClient();
  const { toast } = useToast();
  const [form, set] = useState<Me>({ email: "", name: "", role: "estimator" });
  const done = () => void client.invalidateQueries({ queryKey: getListUsersQueryKey() });
  const failed = (e: unknown) => toast({ title: "Access not changed", description: errMsg(e), variant: "destructive" });
  return (
    <Panel code="F.4" title="Team access" className="lg:col-span-2">
      <p className="mb-3 text-xs text-muted-foreground">
        Only these people can use the workspace. Sign-offs record the name entered here; match it to the pursuit's
        estimator or principal so they can sign it.
      </p>
      {users.isError && <ErrorState onRetry={() => users.refetch()} />}
      <ul className="mb-4 divide-y divide-card-border text-sm">
        {users.data?.map((u) => (
          <li key={u.email} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b className="text-primary">{u.name}</b> · {u.email} · {u.role}
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => set(u)}>Edit</Button>
              <Button
                size="sm"
                variant="outline"
                disabled={u.email === me.email || remove.isPending}
                onClick={() => confirm(`Remove access for ${u.email}?`) && remove.mutate({ email: u.email }, { onSuccess: done, onError: failed })}
              >
                Remove
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <form
        className="grid items-end gap-3 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ data: form }, { onSuccess: () => { done(); set({ email: "", name: "", role: "estimator" }); toast({ title: "Access saved" }); }, onError: failed });
        }}
      >
        <Field label="Email"><Input required type="email" value={form.email} onChange={(e) => set({ ...form, email: e.target.value })} /></Field>
        <Field label="Full name"><Input required minLength={2} value={form.name} onChange={(e) => set({ ...form, name: e.target.value })} /></Field>
        <Field label="Role"><NativeSelect value={form.role} options={ROLES} onChange={(e) => set({ ...form, role: e.target.value as Me["role"] })} /></Field>
        <Button type="submit" disabled={save.isPending}>Save access</Button>
      </form>
    </Panel>
  );
}
