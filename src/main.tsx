import React from "react";
import {createRoot} from "react-dom/client";
import Ledger from "./ledger";
import "./globals.css";
import {applyTheme,readTheme} from "./themes";
applyTheme(readTheme());
createRoot(document.getElementById("root")!).render(<Ledger/>);
