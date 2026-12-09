import type { Metadata } from "next";
import { DemoExperience } from "@/features/demo/demo-experience";

export const metadata: Metadata = { title: "Área do professor · Demonstração" };

export default function DemoTeacherPage() {
  return <DemoExperience role="teacher" />;
}
