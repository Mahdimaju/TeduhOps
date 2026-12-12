"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function useRealtimeRefresh(initialRevision: number) {
  const router = useRouter();
  const revRef = useRef(initialRevision);
  const [liveStatus, setLiveStatus] = useState<
    "connected" | "reconnecting" | "offline"
  >("connected");
  const [lastEventType, setLastEventType] = useState<string | null>(null);

  useEffect(() => {
    revRef.current = initialRevision;
  }, [initialRevision]);

  useEffect(() => {
    if (!window.navigator.onLine) {
      setLiveStatus("offline");
    }

    const es = new EventSource("/api/events");

    es.onopen = () => {
      setLiveStatus("connected");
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
      setLiveStatus(window.navigator.onLine ? "reconnecting" : "offline");
    };

    return () => {
      es.close();
    };
  }, [router]);

  return { liveStatus, lastEventType };
}
