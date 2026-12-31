import { createRoot } from "react-dom/client";
import "../shared/theme.css";
import "../shared/shell.css";
import "./tool.css";
import { Tool } from "./Tool.tsx";

createRoot(document.getElementById("root")!).render(<Tool />);
