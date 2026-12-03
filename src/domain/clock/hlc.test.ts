import { describe, expect, it } from "vitest";
import {
  ANCHOR_DEVICE_ID,
  bumpHlc,
  compareHlc,
  createHlcClock,
  floorHlc,
  formatHlc,
  justAfter,
  parseHlc,
  recoveryHlc,
} from "./hlc";

const DEVICE_A = "01J9F3K2M7QX8YB4TVWZ0DCEHR";
const DEVICE_B = "01J9F3K2M7QX8YB4TVWZ0DCEHS";
const WALL = 1_754_697_600_000;

describe("formatHlc / parseHlc", () => {
  it("serializa com largura fixa", () => {
    expect(formatHlc({ millis: WALL, counter: 0, deviceId: DEVICE_A })).toBe(
      `1754697600000-0000-${DEVICE_A}`,
    );
  });

  it("faz round-trip", () => {
    const text = formatHlc({ millis: WALL, counter: 255, deviceId: DEVICE_A });

    expect(parseHlc(text)).toEqual({ millis: WALL, counter: 255, deviceId: DEVICE_A });
  });

  it("rejeita texto fora do formato", () => {
    expect(parseHlc("não é um hlc")).toBeNull();
    expect(parseHlc(`${WALL}-0-${DEVICE_A}`)).toBeNull();
  });
});

describe("compareHlc", () => {
  it("ordena por millis, depois counter, depois deviceId", () => {
    const base = formatHlc({ millis: WALL, counter: 1, deviceId: DEVICE_A });

    expect(compareHlc(base, formatHlc({ millis: WALL + 1, counter: 0, deviceId: DEVICE_A }))).toBe(
      -1,
    );
    expect(compareHlc(base, formatHlc({ millis: WALL, counter: 2, deviceId: DEVICE_A }))).toBe(-1);
    expect(compareHlc(base, formatHlc({ millis: WALL, counter: 1, deviceId: DEVICE_B }))).toBe(-1);
    expect(compareHlc(base, base)).toBe(0);
  });
});

describe("createHlcClock", () => {
  it("zera o counter quando o relógio de parede avança", () => {
    const clock = createHlcClock(DEVICE_A);

    clock.tick(WALL);
    const next = clock.tick(WALL + 1);

    expect(parseHlc(next)).toEqual({ millis: WALL + 1, counter: 0, deviceId: DEVICE_A });
  });

  it("avança o counter quando o relógio de parede não anda", () => {
    const clock = createHlcClock(DEVICE_A);

    clock.tick(WALL);
    const second = clock.tick(WALL);

    expect(parseHlc(second)).toEqual({ millis: WALL, counter: 1, deviceId: DEVICE_A });
  });

  it("continua crescendo quando o relógio de parede volta atrás", () => {
    const clock = createHlcClock(DEVICE_A);

    const first = clock.tick(WALL);
    const second = clock.tick(WALL - 60_000);

    expect(compareHlc(first, second)).toBe(-1);
  });

  it("salta para o HLC remoto maior ao observá-lo", () => {
    const clock = createHlcClock(DEVICE_A);
    const remote = formatHlc({ millis: WALL + 10_000, counter: 7, deviceId: DEVICE_B });

    clock.observe(remote);
    const local = clock.tick(WALL);

    expect(compareHlc(remote, local)).toBe(-1);
  });

  it("inicializa a partir de um HLC conhecido", () => {
    const initial = formatHlc({ millis: WALL, counter: 3, deviceId: DEVICE_B });
    const clock = createHlcClock(DEVICE_A, initial);

    const next = clock.tick(WALL);

    expect(parseHlc(next)).toEqual({ millis: WALL, counter: 4, deviceId: DEVICE_A });
  });

  it("empurra o milissegundo quando o counter estoura", () => {
    const clock = createHlcClock(DEVICE_A);

    // 0x10000 ticks no mesmo milissegundo: um para cada valor de counter, mais o que estoura.
    for (let i = 0; i <= 0xffff; i += 1) clock.tick(WALL);
    const overflowed = clock.tick(WALL);

    expect(parseHlc(overflowed)).toEqual({ millis: WALL + 1, counter: 0, deviceId: DEVICE_A });
  });

  it("não regride ao observar HLC remoto menor", () => {
    const clock = createHlcClock(DEVICE_A);
    const antes = clock.tick(WALL);

    clock.observe(formatHlc({ millis: WALL - 10_000, counter: 0, deviceId: DEVICE_B }));

    expect(compareHlc(antes, clock.tick(WALL))).toBe(-1);
    expect(parseHlc(clock.current())?.millis).toBe(WALL);
  });

  it("adota o counter maior quando o millis remoto é igual", () => {
    const clock = createHlcClock(DEVICE_A);
    clock.tick(WALL);

    clock.observe(formatHlc({ millis: WALL, counter: 9, deviceId: DEVICE_B }));

    expect(parseHlc(clock.tick(WALL))).toEqual({ millis: WALL, counter: 10, deviceId: DEVICE_A });
  });

  it("ignora HLC remoto inválido sem alterar o relógio", () => {
    const clock = createHlcClock(DEVICE_A);
    const antes = clock.tick(WALL);

    clock.observe("não é um hlc");

    expect(clock.current()).toBe(antes);
  });

  it("rejeita wall negativo, fracionário ou NaN", () => {
    const clock = createHlcClock(DEVICE_A);

    expect(() => clock.tick(-1)).toThrow(/inteiro e não-negativo/);
    expect(() => clock.tick(1.5)).toThrow(/inteiro e não-negativo/);
    expect(() => clock.tick(Number.NaN)).toThrow(/inteiro e não-negativo/);
  });
});

describe("floorHlc", () => {
  it("é a meia-noite UTC do dia anterior, contador zero", () => {
    expect(floorHlc("2026-10-10", DEVICE_A)).toBe(
      formatHlc({ millis: Date.UTC(2026, 9, 9), counter: 0, deviceId: DEVICE_A }),
    );
  });

  it("perde para qualquer escrita feita a partir do próprio dia, em qualquer fuso", () => {
    const floor = floorHlc("2026-10-10", DEVICE_B);
    // 00:00 do dia 10 em UTC+14 é 10:00 do dia 9 em UTC.
    const earliest = createHlcClock(DEVICE_A).tick(Date.UTC(2026, 9, 9, 10));

    expect(parseHlc(floor)).not.toBeNull();
    expect(compareHlc(floor, earliest)).toBeLessThan(0);
  });

  it("rejeita data fora do formato", () => {
    expect(() => floorHlc("10/10/2026", DEVICE_A)).toThrow(/YYYY-MM-DD/);
  });
});

describe("recoveryHlc", () => {
  it("fica abaixo de floorHlc da mesma data em qualquer aparelho, nas duas respostas", () => {
    for (const recreate of [true, false]) {
      for (const [mine, theirs] of [
        [DEVICE_A, DEVICE_B],
        [DEVICE_B, DEVICE_A],
      ] as const) {
        expect(
          compareHlc(recoveryHlc("2027-02-05", mine, recreate), floorHlc("2027-02-05", theirs)),
        ).toBeLessThan(0);
      }
    }
  });

  it("Recriar vence Não recriar da mesma competência, qualquer que seja o aparelho", () => {
    expect(
      compareHlc(
        recoveryHlc("2027-02-05", DEVICE_A, true),
        recoveryHlc("2027-02-05", DEVICE_B, false),
      ),
    ).toBeGreaterThan(0);
    expect(
      compareHlc(
        recoveryHlc("2027-02-05", DEVICE_B, true),
        recoveryHlc("2027-02-05", DEVICE_A, false),
      ),
    ).toBeGreaterThan(0);
  });
});

describe("bumpHlc", () => {
  it("fica logo acima: mesmo milissegundo, contador + 1, o aparelho de quem grava", () => {
    const base = formatHlc({ millis: WALL, counter: 7, deviceId: DEVICE_B });
    const bumped = bumpHlc(base, DEVICE_A);

    expect(bumped).toBe(formatHlc({ millis: WALL, counter: 8, deviceId: DEVICE_A }));
    expect(compareHlc(bumped, base)).toBeGreaterThan(0);
  });

  it("perde para uma escrita feita depois, num milissegundo seguinte", () => {
    const base = formatHlc({ millis: WALL, counter: 0, deviceId: DEVICE_A });
    const later = createHlcClock(DEVICE_B).tick(WALL + 1);

    expect(compareHlc(bumpHlc(base, DEVICE_A), later)).toBeLessThan(0);
  });

  it("contador no teto passa para o milissegundo seguinte, sem quebrar a largura", () => {
    const base = formatHlc({ millis: WALL, counter: 0xffff, deviceId: DEVICE_A });

    expect(bumpHlc(base, DEVICE_A)).toBe(
      formatHlc({ millis: WALL + 1, counter: 0, deviceId: DEVICE_A }),
    );
  });

  it("com ANCHOR_DEVICE_ID, perde para quem observou a versão e grava no mesmo milissegundo", () => {
    const base = formatHlc({ millis: WALL, counter: 3, deviceId: DEVICE_B });
    for (const device of [DEVICE_A, DEVICE_B]) {
      const clock = createHlcClock(device);
      clock.observe(base);
      // Relógio de parede atrasado: o tick fica no milissegundo observado.
      const later = clock.tick(WALL - 60_000);
      expect(later.startsWith(`${WALL}-0004-`)).toBe(true);
      expect(compareHlc(bumpHlc(base, ANCHOR_DEVICE_ID), later)).toBeLessThan(0);
    }
  });

  it("rejeita HLC fora do formato", () => {
    expect(() => bumpHlc("não é um hlc", DEVICE_A)).toThrow(/HLC/);
  });
});

describe("justAfter", () => {
  it("fica logo acima, em largura fixa, e vence só a versão que ancorou", () => {
    const base = formatHlc({ millis: WALL, counter: 0xfe, deviceId: DEVICE_B });
    const above = justAfter(base, ANCHOR_DEVICE_ID);

    expect(above).toBe(formatHlc({ millis: WALL, counter: 0xff, deviceId: ANCHOR_DEVICE_ID }));
    expect(above).toHaveLength(base.length);
    expect(compareHlc(above, base)).toBeGreaterThan(0);
    // Uma edição real, mesmo no milissegundo seguinte, vence o reparo.
    expect(compareHlc(above, createHlcClock(DEVICE_A).tick(WALL + 1))).toBeLessThan(0);
  });

  it("contador no teto vai para o milissegundo seguinte sem estourar a largura", () => {
    const base = formatHlc({ millis: WALL, counter: 0xffff, deviceId: DEVICE_A });
    const above = justAfter(base, ANCHOR_DEVICE_ID);

    expect(above).toHaveLength(base.length);
    expect(compareHlc(above, base)).toBeGreaterThan(0);
  });
});
