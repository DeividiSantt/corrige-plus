import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Demonstração de aprendizagem" };

export default function DemoLoginPage() {
  return (
    <main className="min-h-dvh bg-surface px-5 py-8 sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/login" className="text-lg font-bold tracking-tight text-foreground">CORRIGE<span className="text-primary">+</span></Link>
          <span className="rounded-full bg-warning-soft px-3 py-1 text-sm font-semibold">Ambiente fictício</span>
        </div>
        <div className="mt-16 max-w-3xl">
          <p className="text-sm font-semibold text-primary">Login de demonstração</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Veja a aprendizagem por dois lados</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">Entre como aluno para resolver uma atividade ou como professora para acompanhar as necessidades da turma e indicar o próximo estudo.</p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <section className="flex flex-col rounded-2xl border border-border bg-background p-7 sm:p-9">
            <span className="grid size-12 place-items-center rounded-xl bg-primary-soft text-lg font-bold text-primary" aria-hidden="true">L</span>
            <h2 className="mt-7 text-2xl font-bold tracking-tight">Entrar como aluno</h2>
            <p className="mt-2 flex-1 leading-7 text-muted-foreground">Lia lê um texto curto, responde questões e recebe práticas sugeridas conforme suas respostas.</p>
            <Link href="/demo/aluno" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-lg bg-primary px-5 font-semibold text-white hover:bg-primary-hover">Acessar área do aluno</Link>
          </section>
          <section className="flex flex-col rounded-2xl border border-border bg-background p-7 sm:p-9">
            <span className="grid size-12 place-items-center rounded-xl bg-warning-soft text-lg font-bold text-foreground" aria-hidden="true">P</span>
            <h2 className="mt-7 text-2xl font-bold tracking-tight">Entrar como professora</h2>
            <p className="mt-2 flex-1 leading-7 text-muted-foreground">A professora vê uma turma de exemplo, confere a proposta de estudo e indica a atividade para Lia.</p>
            <Link href="/demo/professor" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-lg border border-primary bg-background px-5 font-semibold text-primary hover:bg-primary-soft">Acessar área do professor</Link>
          </section>
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-6 text-muted-foreground">Acesso livre para apresentação. Não usa contas, alunos ou notas reais; nenhuma resposta é enviada ao Supabase ou à OpenAI.</p>
      </div>
    </main>
  );
}
