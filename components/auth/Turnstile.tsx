"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void; theme?: string }) => void;
      reset: () => void;
    };
  }
}

export function Turnstile({ siteKey }: { siteKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState("");

  useEffect(() => {
    if (!siteKey || !ref.current) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.turnstile || !ref.current) return;
      ref.current.innerHTML = "";
      window.turnstile.render(ref.current, {
        sitekey: siteKey,
        theme: "light",
        callback: (value) => setToken(value),
      });
    };
    if (window.turnstile) {
      render();
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = render;
      document.head.appendChild(script);
    }
    return () => { cancelled = true; };
  }, [siteKey]);

  if (!siteKey) return null;
  return (
    <>
      <div ref={ref} />
      <input type="hidden" name="cf-turnstile-response" value={token} />
    </>
  );
}
