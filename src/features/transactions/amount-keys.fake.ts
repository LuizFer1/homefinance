import { fireEvent, screen } from "@testing-library/preact";

/** Toca o valor no teclado do app, tecla a tecla ("12,34" vira 1, 2, 3, 4). Zera antes. */
export function tapAmount(text: string) {
  while (screen.getByRole("group", { name: "Valor" }).textContent?.match(/[1-9]/)) {
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
  }
  for (const digit of text.replace(/\D/g, "")) {
    fireEvent.click(screen.getByRole("button", { name: digit, exact: true }));
  }
}
