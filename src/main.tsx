import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installLeadTracking } from "./lib/leadTracking";
import { captureAttribution } from "./lib/attribution";

installLeadTracking();
captureAttribution();

createRoot(document.getElementById("root")!).render(<App />);
