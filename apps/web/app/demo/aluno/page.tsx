import type { Metadata } from "next";
import { DemoExperience } from "@/features/demo/demo-experience";

export const metadata: Metadata = { title: "Área do aluno · Demonstração" };

export default function DemoStudentPage() {
  return <DemoExperience role="student" />;
}
