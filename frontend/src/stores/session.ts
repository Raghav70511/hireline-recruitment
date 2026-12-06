import { create } from "zustand";
import type { Role } from "@/types";
const key = "hireline.session";
function current() {
  return (localStorage.getItem(key) ||
    sessionStorage.getItem(key)) as Role | null;
}
export const useSession = create<{
  token: string;
  role: Role | null;
  login: (role: Role, remember?: boolean, token?: string) => void;
  logout: () => void;
}>((set) => ({
  role: current(),
  token:
    localStorage.getItem(key + ".token") ||
    sessionStorage.getItem(key + ".token") ||
    "",
  login: (role, remember = false, token = "") => {
    localStorage.removeItem(key + ".token");
    sessionStorage.removeItem(key + ".token");
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    (remember ? localStorage : sessionStorage).setItem(key, role);
    (remember ? localStorage : sessionStorage).setItem(key + ".token", token);
    localStorage.setItem("hireline.visited", "1");
    set({ role, token });
  },
  logout: () => {
    localStorage.removeItem(key + ".token");
    sessionStorage.removeItem(key + ".token");
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    set({ role: null, token: "" });
  },
}));
