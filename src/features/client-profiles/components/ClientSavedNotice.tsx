"use client";

import { useEffect, useState } from "react";

export function ClientSavedNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.location.hash !== "#client-saved") return;
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", pathname + search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consume the one-time save redirect after hydration
    setVisible(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const dismiss = () => setVisible(false);
    const timer = window.setTimeout(dismiss, 10000);
    window.addEventListener("pagehide", dismiss);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", dismiss);
    };
  }, [visible]);

  return visible ? (
    <div className="card" role="status">
      <strong>Client saved</strong>
      <div>You can start a travel request now or come back later.</div>
    </div>
  ) : null;
}
