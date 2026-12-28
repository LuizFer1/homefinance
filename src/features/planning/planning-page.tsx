import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { PrivacyToggle } from "../privacy/privacy-toggle";
import { PageHeader } from "../ui/page-header";
import { ScreenEnter } from "../ui/screen-enter";
import { Segmented, type SegmentOption } from "../ui/segmented";

export type PlanSegment = "contas" | "limites" | "reservas";

const SEGMENTS: readonly SegmentOption<PlanSegment>[] = [
  { value: "contas", label: "Contas" },
  { value: "limites", label: "Limites" },
  { value: "reservas", label: "Reservas" },
];

const position = (segment: PlanSegment) => SEGMENTS.findIndex((item) => item.value === segment);

export interface PlanningPageProps {
  /** Vem de fora: a escolha é lembrada enquanto o app está aberto, e a página desmonta. */
  segment: PlanSegment;
  onSegment: (segment: PlanSegment) => void;
  bills: ComponentChildren;
  limits: ComponentChildren;
  reserves: ComponentChildren;
}

/** Planejar: o que se olha uma vez por mês. Só o segmento escolhido é montado. */
export function PlanningPage({ segment, onSegment, bills, limits, reserves }: PlanningPageProps) {
  // O lado sai da ordem dos segmentos, comparada com o que estava na tela até agora.
  const previous = useRef(segment);
  const dir = position(segment) < position(previous.current) ? "back" : "next";
  useEffect(() => {
    previous.current = segment;
  }, [segment]);

  return (
    <section aria-label="Planejar">
      <PageHeader title="Planejar" action={<PrivacyToggle />} />
      <Segmented
        class="mt-4"
        name="planning-segment"
        legend="O que planejar"
        options={SEGMENTS}
        value={segment}
        onChange={onSegment}
      />
      <ScreenEnter id={segment} dir={dir}>
        {segment === "contas" ? bills : segment === "limites" ? limits : reserves}
      </ScreenEnter>
    </section>
  );
}
