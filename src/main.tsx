import React from "react";
import {createRoot} from "react-dom/client";
import Ledger from "./ledger";
import "./globals.css";
createRoot(document.getElementById("root")!).render(<Ledger/>);
