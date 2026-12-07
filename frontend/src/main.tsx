import { ScreenSkeleton } from "@/components/feedback/Skeleton";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "@/styles/global.css";
import { App } from "@/app/App";
import { refreshSession } from "@/stores/session";

const root = ReactDOM.createRoot(document.getElementById("root")!);
async function start() {
  root.render(
    <main>
      <ScreenSkeleton />
    </main>,
  );
  try {
    if ("serviceWorker" in navigator) {
      for (const reg of await navigator.serviceWorker.getRegistrations()) {
        if (reg.active?.scriptURL.endsWith("/mockServiceWorker.js")) {
          await reg.unregister();
          if (
            navigator.serviceWorker.controller?.scriptURL ===
            reg.active?.scriptURL
          ) {
            location.reload();
            return;
          }
        }
      }
    }
    await refreshSession();
    root.render(<App />);
  } catch {
    root.render(
      <main>
        <p role="alert">Could not reach the recruitment backend.</p>
        <button onClick={start}>Retry connection</button>
      </main>,
    );
  }
}
void start();
