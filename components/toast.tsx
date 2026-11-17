"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastTone = "ok" | "bad";
type ToastItem = { id: number; tone: ToastTone; message: string };

const ToastContext = createContext<{ push: (tone: ToastTone, message: string) => void }>({ push: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((tone: ToastTone, message: string) => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current, { id, tone, message }]);
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), tone === "bad" ? 8000 : 4000);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="no-print fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === "bad" ? "alert" : "status"}
            className={cn(
              "flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm shadow-soft",
              item.tone === "ok" ? "border-ok/30 bg-ok-soft text-ok" : "border-bad/30 bg-bad-soft text-bad",
            )}
          >
            <span>{item.message}</span>
            <button
              type="button"
              className="min-h-6 shrink-0 font-medium underline"
              onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
            >
              Tutup pesan
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
