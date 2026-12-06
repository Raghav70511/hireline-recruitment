import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { baseUrl } from "@/config/api";
import { useSession } from "@/stores/session";
import type { Job, Candidate, Doc, Activity } from "@/types";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(baseUrl + "/" + path, {
    method,
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Candidate-Session": useSession.getState().token,
      "X-Demo-Role": useSession.getState().role || "",
    },
    body:
      body === undefined
        ? method === "POST"
          ? "{}"
          : undefined
        : JSON.stringify(body),
  });
  const value = await res.json();
  if (!res.ok) throw Error(value.message || "Request failed.");
  return value;
}
type Lists = {
  jobs: Job[];
  candidates: Candidate[];
  documents: Doc[];
  activity: Activity[];
};
export function useList<K extends keyof Lists>(key: K) {
  return useQuery({
    queryKey: [key],
    queryFn: ({ signal }) => api<Lists[K]>(key, "GET", undefined, signal),
  });
}
export function useWrite<T = unknown>() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      method = "POST",
      body,
    }: {
      path: string;
      method?: string;
      body?: unknown;
    }) => api<T>(path, method, body),
    onSuccess: () => qc.invalidateQueries(),
  });
}
