import { createRoot } from "react-dom/client";
import "../shared/theme.css";
import "../shared/shell.css";
import "./front.css";
import { Front } from "./Front.tsx";

createRoot(document.getElementById("root")!).render(<Front />);
