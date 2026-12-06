import { create } from "zustand";
export const useTheme = create<{
  theme: string;
  setTheme: (theme: string) => void;
}>((set) => ({
  theme: localStorage.getItem("hireline.theme") || "Light",
  setTheme: (theme) => {
    localStorage.setItem("hireline.theme", theme);
    document.documentElement.dataset.theme = theme;
    set({ theme });
  },
}));
