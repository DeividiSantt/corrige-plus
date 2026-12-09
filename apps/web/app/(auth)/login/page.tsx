import { loginAction } from "@/features/auth/actions";
import { AuthForm } from "@/features/auth/auth-form";
import Link from "next/link";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  return <div><AuthForm mode="login" action={loginAction} next={params.next} initialMessage={params.error} /><p className="mt-6 text-center text-sm text-muted-foreground">Vai apresentar o Corrige+? <Link href="/demo" className="font-semibold text-primary underline-offset-4 hover:underline">Abrir demonstração de aluno e professor</Link></p></div>;
}
