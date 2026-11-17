"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Cetak kwitansi" }: { label?: string }) {
  return (
    <Button variant="primary" onClick={() => window.print()}>
      <Printer aria-hidden className="h-4 w-4" />
      {label}
    </Button>
  );
}
