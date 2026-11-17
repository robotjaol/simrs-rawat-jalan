"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/browser";

type BoardRow = {
  poli_name: string;
  queue_prefix: string;
  room: string | null;
  current_code: string | null;
  current_status: string | null;
  waiting_count: number;
  next_code: string | null;
};

const POLL_MS = 5000;

export function QueueBoard({ hospitalName }: { hospitalName: string }) {
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [error, setError] = useState(false);
  const [voice, setVoice] = useState(false);
  const [clock, setClock] = useState("");
  const lastCalled = useRef<Record<string, string | null>>({});
  const voiceRef = useRef(false);
  voiceRef.current = voice;

  const announce = useCallback((code: string, poli: string, room: string | null) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const spoken = code.replace("-", " ").replace(/0+(\d)/, "$1");
    const text = `Nomor antrean ${spoken}, silakan menuju ${poli}${room ? `, ${room}` : ""}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    window.speechSynthesis.speak(utterance);
  }, []);

  useEffect(() => {
    const supabase = createBrowserSupabase();
    let stopped = false;

    async function load() {
      const { data, error: rpcError } = await supabase.rpc("queue_display");
      if (stopped) return;
      if (rpcError) {
        setError(true);
        return;
      }
      setError(false);
      const next = (data ?? []) as BoardRow[];
      next.forEach((row) => {
        const previous = lastCalled.current[row.queue_prefix];
        if (previous !== undefined && row.current_code && row.current_code !== previous && voiceRef.current) {
          announce(row.current_code, row.poli_name, row.room);
        }
        lastCalled.current[row.queue_prefix] = row.current_code;
      });
      setRows(next);
    }

    load();
    const timer = setInterval(load, POLL_MS);
    const tick = setInterval(
      () => setClock(new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date())),
      1000,
    );
    return () => {
      stopped = true;
      clearInterval(timer);
      clearInterval(tick);
    };
  }, [announce]);

  return (
    <div className="min-h-screen bg-[#0f1b22] px-6 py-8 text-white">
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-white/70">Layar antrean rawat jalan</p>
          <h1 className="text-2xl font-semibold">{hospitalName}</h1>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-pressed={voice}
            onClick={() => {
              const next = !voice;
              setVoice(next);
              if (next && "speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
            }}
            className="min-h-11 cursor-pointer rounded-md border border-white/30 px-4 text-base hover:bg-white/10"
          >
            {voice ? "Matikan suara panggilan" : "Aktifkan suara panggilan"}
          </button>
          <p className="tabular text-4xl font-semibold" aria-label="Jam sekarang">
            {clock}
          </p>
        </div>
      </header>

      {error ? (
        <p role="alert" className="mx-auto mt-6 max-w-7xl rounded-md bg-white/10 px-4 py-3 text-base">
          Koneksi ke server terputus. Layar akan mencoba lagi otomatis.
        </p>
      ) : null}

      <main className="mx-auto mt-8 grid max-w-7xl gap-5 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <section key={row.queue_prefix} className="rounded-lg border border-white/15 bg-white/5 p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{row.poli_name}</h2>
              <span className="text-sm text-white/70">{row.room}</span>
            </div>
            <p className="mt-4 text-sm text-white/70">{row.current_status === "diperiksa" ? "Sedang diperiksa" : "Sedang dipanggil"}</p>
            <p className="tabular text-7xl leading-none font-semibold tracking-tight">{row.current_code ?? "-"}</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-base">
              <div>
                <dt className="text-sm text-white/70">Berikutnya</dt>
                <dd className="tabular text-xl font-medium">{row.next_code ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-sm text-white/70">Menunggu</dt>
                <dd className="tabular text-xl font-medium">{row.waiting_count} pasien</dd>
              </div>
            </dl>
          </section>
        ))}
      </main>
    </div>
  );
}
