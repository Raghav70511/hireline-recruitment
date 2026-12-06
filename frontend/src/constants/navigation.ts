import {
  LayoutDashboard,
  BriefcaseBusiness,
  Users,
  Columns3,
  FileUp,
  Files,
  Sparkles,
  Settings2,
} from "lucide-react";
export const nav = [
  { path: "dashboard", label: "Overview", icon: LayoutDashboard },
  { path: "jobs", label: "Jobs", icon: BriefcaseBusiness },
  { path: "candidates", label: "Candidates", icon: Users },
  { path: "pipeline", label: "Hiring pipeline", icon: Columns3 },
  { path: "import", label: "Import CSV", icon: FileUp },
  { path: "documents", label: "Documents", icon: Files },
  { path: "assistant", label: "AI Assistant", icon: Sparkles },
  { path: "settings", label: "Settings", icon: Settings2 },
];
