import type { Metadata } from "next";
import { ProspectAiDashboard } from "@/components/prospect-ai-dashboard";
import "./prospect-ai.css";

export const metadata: Metadata = {
  title: "Prospection · NOVA Prospect AI",
  description: "Recherchez et qualifiez les établissements français qui pourraient avoir besoin d’un site Internet.",
};

export default function ProspectingPage() {
  return <ProspectAiDashboard />;
}
