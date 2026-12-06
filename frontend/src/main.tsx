import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "@/styles/global.css";
import { App } from "@/app/App";
async function start() {
  if (import.meta.env.VITE_USE_MOCKS !== "false") {
    const { setupWorker } = await import("msw/browser");
    const { handlers } = await import("@/mocks/handlers");
    await setupWorker(...handlers).start({
      onUnhandledRequest: "bypass",
      quiet: true,
    });
  }
  ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
}
start().catch(() => {
  document.getElementById("root")!.textContent =
    "Could not start the workspace. Enable service workers and reload.";
});
