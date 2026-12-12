"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useRealtimeRefresh(initialRevision: number) {
  const router = useRouter();
  const revRef = useRef(initialRevision);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => window.navigator.onLine,
    () => true
  );
  const [sseHealthy, setSseHealthy] = useState(true);
  const [lastEventType, setLastEventType] = useState<string | null>(null);

  useEffect(() => {
    revRef.current = initialRevision;
  }, [initialRevision]);

  useEffect(() => {
    const es = new EventSource("/api/events");

    es.onopen = () => {
      setSseHealthy(true);
    };

    es.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data) as {
          type?: string;
          revision?: number;
        };
        if (
          typeof payload.revision === "number" &&
          payload.revision > revRef.current
        ) {
          revRef.current = payload.revision;
          setLastEventType(payload.type || "sync");
          router.refresh();
        }
      } catch {
        // Ignore malformed SSE keep-alive message
      }
    };

    es.onerror = () => {
      setSseHealthy(false);
    };

    return () => {
      es.close();
    };
  }, [router]);

  const liveStatus: "connected" | "reconnecting" | "offline" = !online
    ? "offline"
    : sseHealthy
      ? "connected"
      : "reconnecting";

  return { liveStatus, lastEventType };
}
