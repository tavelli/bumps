"use client";
import {useEffect, useState} from "react";

export function useResults<T>(url: string): {data?: T; error?: string} {
  const [response, setResponse] = useState<{
    url: string;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(url, {signal: controller.signal});
        if (!res.ok) {
          setResponse({
            url,
            error:
              res.status === 404
                ? "Rider not found."
                : "Unable to load results. Please refresh the page.",
          });
          return;
        }
        const data = await res.json();
        if (!controller.signal.aborted) setResponse({url, data});
      } catch {
        if (!controller.signal.aborted)
          setResponse({
            url,
            error: "Unable to load results. Please refresh the page.",
          });
      }
    }
    load();
    return () => controller.abort();
  }, [url]);
  return response?.url === url ? response : {};
}
