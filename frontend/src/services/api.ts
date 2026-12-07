import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { baseUrl } from "@/config/api";

import type { Job, Candidate, Doc, Activity } from "@/types";
let csrfToken = "";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(baseUrl + "/" + path, {
    method,
    signal,
    credentials: "include",
    headers: {
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(method === "GET"
        ? {}
        : {
            "X-CSRFToken":
              csrfToken ||
              document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1] ||
              "",
          }),
    },
    body:
      body === undefined
        ? method === "POST"
          ? "{}"
          : undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  csrfToken = res.headers.get("X-CSRFToken") || csrfToken;
  const value = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      value.message ||
        value.detail ||
        Object.entries(value)
          .map(([field, msg]) => field + " · " + msg)
          .join(", ") ||
        "Request failed (" + res.status + ").",
    );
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
