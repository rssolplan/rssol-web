import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import Splash from "./pages/common/Splash.jsx";
import "./styles/brand.css";
import "./styles/ownerResponsive.css";
import { BrowserRouter as Router } from "react-router-dom";

const Root = () => {
  const [showSplash, setShowSplash] = useState(
    () => window.location.pathname.replace(/\/+$/, '') !== '/auth/kakao/callback',
  );

  useEffect(() => {
    if (!showSplash) return;
    const timer = setTimeout(() => setShowSplash(false), 1000);
    return () => clearTimeout(timer);
  }, [showSplash]);

  return showSplash ? (
    <Splash />
  ) : (
    <Router>
      <App />
    </Router>
  );
};

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);
