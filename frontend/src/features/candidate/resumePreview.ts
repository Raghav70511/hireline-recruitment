import { create } from "zustand";
import { useSession } from "@/stores/session";
import type { Resume } from "./model";
interface Preview {
  date: string;
  url: string;
}
export const useResumePreview = create<{
  files: Record<string, Preview>;
  remember: (resume: Resume, file: File) => void;
  forget: (id: string) => void;
}>((set, get) => ({
  files: {},
  remember: (resume, file) => {
    get().forget(resume.id);
    if (resume.type !== "PDF") return;
    const url = URL.createObjectURL(
      file.slice(0, file.size, "application/pdf"),
    );
    set((state) => ({
      files: { ...state.files, [resume.id]: { date: resume.date, url } },
    }));
  },
  forget: (id) => {
    const files = { ...get().files };
    if (files[id]) URL.revokeObjectURL(files[id].url);
    delete files[id];
    set({ files });
  },
}));
useSession.subscribe((s, prev) => {
  if (s.token !== prev.token) {
    const store = useResumePreview.getState();
    Object.keys(store.files).forEach(store.forget);
  }
});
