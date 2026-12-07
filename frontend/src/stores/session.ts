import { create } from "zustand";
import type { Role } from "@/types";
import { api } from "@/services/api";

export type Account = { id: string; role: Role; name: string; email: string };
export const useSession = create<{
  account: Account | null;
  role: Role | null;
  login: (account: Account) => void;
  logout: () => Promise<void>;
}>((set) => ({
  account: null,
  role: null,
  login: (account) => {
    set({ account, role: account.role });
    localStorage.setItem("hireline.auth-change", crypto.randomUUID());
  },
  logout: async () => {
    try {
      await api("auth/logout", "POST");
      set({ account: null, role: null });
      localStorage.setItem("hireline.auth-change", crypto.randomUUID());
      window.location.replace("/");
    } catch (error) {
      window.alert((error as Error).message);
    }
  },
}));
export async function refreshSession() {
  const { account } = await api<{ account: Account | null }>("auth/me");
  useSession.setState({ account, role: account?.role ?? null });
}
