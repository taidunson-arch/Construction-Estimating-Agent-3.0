import type { QueryClient } from "@tanstack/react-query";

/** Refetch what a priced change to one pursuit can affect, and nothing else. */
export function refreshPursuit(client: QueryClient, pursuitId: number) {
  const prefix = `/api/pursuits/${pursuitId}`;
  return client.invalidateQueries({
    predicate: (query) => {
      const key = String(query.queryKey[0]);
      return (
        key === prefix ||
        key.startsWith(`${prefix}/`) ||
        key === "/api/pursuits" ||
        key === "/api/dashboard/summary" ||
        key === "/api/audit-log"
      );
    },
  });
}
