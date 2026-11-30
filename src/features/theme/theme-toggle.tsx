import { Segmented, type SegmentOption } from "../ui/segmented";
import { setThemePreference, type ThemePreference, themePreference } from "./theme";

/**
 * Três estados, não dois.
 *
 * Um botão de duas posições obriga quem nunca mexeu nisso a ficar preso a um
 * tema fixo: no momento em que ele grava "claro", o app para de acompanhar o
 * sistema para sempre. 'Sistema' é o padrão e precisa ser um destino de volta.
 * O valor mora no signal compartilhado (`initTheme` no `main.tsx`), o mesmo do
 * botão do cabeçalho.
 */
const OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: "light", label: "Claro", icon: "sun" },
  { value: "dark", label: "Escuro", icon: "moon", iconFillWhenOn: true },
  { value: "system", label: "Sistema", icon: "circle-half" },
];

export function ThemeToggle() {
  return (
    <Segmented
      name="theme"
      legend="Tema"
      options={OPTIONS}
      value={themePreference.value}
      onChange={setThemePreference}
    />
  );
}
