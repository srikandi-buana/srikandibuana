"use client";

// Status daring/luring + jumlah antrean offline yang NYATA (D5/D3, UX §7.10).
// Angka berasal dari antrean sungguhan — tidak ada angka hiasan.
import { useEffect, useState } from "react";
import { createOfflineQueue, QUEUE_STORAGE_KEY } from "@/lib/offline-queue";

export const OFFLINE_QUEUE_EVENT = "sb-offline-queue-change";

function browserStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readQueueCounts(): { pending: number; failed: number } {
  const storage = browserStorage();
  if (!storage) return { pending: 0, failed: 0 };
  const queue = createOfflineQueue(storage, QUEUE_STORAGE_KEY);
  return { pending: queue.pendingCount(), failed: queue.failedCount() };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const naik = () => setOnline(true);
    const turun = () => setOnline(false);
    window.addEventListener("online", naik);
    window.addEventListener("offline", turun);
    return () => {
      window.removeEventListener("online", naik);
      window.removeEventListener("offline", turun);
    };
  }, []);
  return online;
}

export function useOfflineQueueCounts(): { pending: number; failed: number } {
  const [counts, setCounts] = useState({ pending: 0, failed: 0 });
  useEffect(() => {
    const perbarui = () => setCounts(readQueueCounts());
    perbarui();
    window.addEventListener(OFFLINE_QUEUE_EVENT, perbarui);
    window.addEventListener("storage", perbarui);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, perbarui);
      window.removeEventListener("storage", perbarui);
    };
  }, []);
  return counts;
}
