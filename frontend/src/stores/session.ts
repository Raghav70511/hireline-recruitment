import { create } from "zustand";
import type { Role } from "@/types";
const key = "hireline.session";
function current() {
  return (localStorage.getItem(key) ||
    sessionStorage.getItem(key)) as Role | null;
}
export const useSession = create<{
  role: Role | null;
  login: (role: Role, remember?: boolean) => void;
  logout: () => void;
}>((set) => ({
  role: current(),
  login: (role, remember = false) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    (remember ? localStorage : sessionStorage).setItem(key, role);
    set({ role });
  },
  logout: () => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    set({ role: null });
  },
}));
