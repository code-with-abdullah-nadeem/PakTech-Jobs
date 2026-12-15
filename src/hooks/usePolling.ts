"use client";

import { useEffect, useRef } from "react";

/**
 * Calls `task` every `ms` while the tab is visible, and once more as soon as
 * the tab comes back into view. Replaces socket.io, which can't run on Vercel.
 */
export function usePolling(task: () => void | Promise<void>, ms: number, enabled = true): void {
  const saved = useRef(task);
  useEffect(() => {
    saved.current = task;
  }, [task]);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const run = () => void Promise.resolve(saved.current()).catch(() => {});
    const start = () => {
      if (timer) return;
      timer = setInterval(run, ms);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        run();
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms, enabled]);
}
