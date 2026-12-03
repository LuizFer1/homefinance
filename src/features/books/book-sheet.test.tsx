import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookAccount } from "../../domain/model/book-account";
import { ALIVE, DELETED_AT } from "../../domain/model/row.fake";
import type { User } from "../../domain/model/user";
import { BookSheet, type BookSheetProps, profileNames } from "./book-sheet";

afterEach(cleanup);

function user(id: string, name: string, extra: Partial<User> = {}): User {
  return { ...ALIVE, id, name, color: "teal", avatar: null, ...extra } as User;
}

const BUSINESS = {
  ...ALIVE,
  id: "b1",
  kind: "business",
  name: "Ateliê Ana",
  color: "amber",
  icon: "scissors",
  book: "business",
} as unknown as BookAccount;

function renderSheet(props: Partial<BookSheetProps> = {}) {
  const handlers = { onPick: vi.fn(), onCreate: vi.fn(), onClose: vi.fn() };
  render(
    <BookSheet
      activeBook="personal"
      business={BUSINESS}
      users={[user("u1", "Ana"), user("u2", "Rafael")]}
      localUserId="u1"
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe("profileNames", () => {
  it("põe o perfil local primeiro e junta dois com 'e'", () => {
    expect(profileNames([user("u2", "Rafael"), user("u1", "Ana")], "u2")).toBe("Rafael e Ana");
  });

  it("limita a 3 nomes e conta o resto em +N, ignorando apagados", () => {
    const users = [
      user("u1", "Ana"),
      user("u2", "Bia"),
      user("u3", "Caio"),
      user("u4", "Duda"),
      user("u5", "Eli"),
      user("u6", "Fora", { deletedAt: DELETED_AT }),
    ];
    expect(profileNames(users, "u1")).toBe("Ana, Bia, Caio +2");
  });

  it("com 3 nomes lista todos sem +N, e com 4 mostra 3 e +1", () => {
    const three = [user("u1", "Ana"), user("u2", "Bia"), user("u3", "Caio")];
    expect(profileNames(three, "u1")).toBe("Ana, Bia e Caio");
    expect(profileNames([...three, user("u4", "Duda")], "u1")).toBe("Ana, Bia, Caio +1");
  });

  it("sem perfis devolve vazio", () => {
    expect(profileNames([], null)).toBe("");
  });
});

describe("BookSheet", () => {
  it("lista Casa com os nomes e a comercial, com check só na ativa", () => {
    renderSheet();
    const casa = screen.getByRole("button", { name: /Casa/ });
    expect(casa.textContent).toContain("Pessoal · Ana e Rafael");
    expect(casa.getAttribute("aria-current")).toBe("true");
    const loja = screen.getByRole("button", { name: /Ateliê Ana/ });
    expect(loja.textContent).toContain("Comercial · mostra a aba Negócio");
    expect(loja.getAttribute("aria-current")).toBeNull();
    expect(screen.getByText(/Cada conta tem os próprios lançamentos/)).toBeDefined();
    expect(screen.queryByText("Criar conta comercial")).toBeNull();
  });

  it("com a comercial ativa o check vai para ela", () => {
    renderSheet({ activeBook: "business" });
    expect(screen.getByRole("button", { name: /Ateliê Ana/ }).getAttribute("aria-current")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: /Casa/ }).getAttribute("aria-current")).toBeNull();
  });

  it("sem conta comercial oferece Criar conta comercial", () => {
    const { onCreate } = renderSheet({ business: null });
    expect(screen.queryByRole("button", { name: /Ateliê Ana/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Criar conta comercial/ }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("tocar numa conta chama onPick com ela", () => {
    const { onPick } = renderSheet();
    fireEvent.click(screen.getByRole("button", { name: /Ateliê Ana/ }));
    expect(onPick).toHaveBeenCalledWith("business");
    fireEvent.click(screen.getByRole("button", { name: /Casa/ }));
    expect(onPick).toHaveBeenLastCalledWith("personal");
  });

  it("Fechar chama onClose", () => {
    const { onClose } = renderSheet();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
