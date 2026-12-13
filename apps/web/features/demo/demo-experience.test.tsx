import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DemoExperience } from "./demo-experience";

describe("demonstração de aprendizagem", () => {
  beforeEach(() => sessionStorage.clear());

  it("mostra um estudo recomendado conforme a resposta errada do aluno", () => {
    render(<DemoExperience role="student" />);
    fireEvent.click(screen.getByLabelText(/A turma observa a horta/));
    fireEvent.click(screen.getByLabelText(/Porque as plantas não precisam/));
    fireEvent.click(screen.getByLabelText(/Um pequeno reservatório/));
    fireEvent.click(screen.getByRole("button", { name: "Ver resultado e próximos estudos" }));

    expect(screen.getByText(/2 de 3 questões/)).toBeInTheDocument();
    expect(screen.getByText("Ligue a causa à consequência")).toBeInTheDocument();
    expect(screen.queryByText("Encontre o assunto principal")).not.toBeInTheDocument();
  });

  it("permite ao professor indicar a atividade para a aluna fictícia", () => {
    render(<DemoExperience role="teacher" />);

    fireEvent.click(screen.getByRole("button", { name: "Indicar atividade para Lia" }));

    expect(screen.getByText("Atividade indicada para Lia")).toBeInTheDocument();
    expect(sessionStorage.getItem("corrige-plus-demo-assigned")).toBe("true");
  });

  it("mostra aprofundamento ao professor quando a aluna acerta tudo", async () => {
    sessionStorage.setItem("corrige-plus-demo-result", JSON.stringify({ correct: 3, total: 3, needs: ["aprofundamento"] }));
    render(<DemoExperience role="teacher" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Desafio: pense além do texto" })).toBeInTheDocument());
  });
});
