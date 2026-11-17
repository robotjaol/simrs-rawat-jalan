import type { Metadata } from "next";
import { QueueBoard } from "@/components/features/queue-board";
import { hospital } from "@/lib/env";

export const metadata: Metadata = { title: "Layar antrean" };

export default function QueueDisplayPage() {
  return <QueueBoard hospitalName={hospital.name} />;
}
