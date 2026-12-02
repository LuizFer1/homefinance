import { describe, expect, it } from "vitest";
import { stableEntityIdV2 } from "../ids/stable-id";
import { DELETED_AT } from "../model/row.fake";
import { payment, world } from "./fixtures.fake";
import {
  invoicePaymentForKey,
  invoicePaymentId,
  invoicePaymentSeed,
  invoicePaymentSlot,
} from "./invoice-payment-id";

describe("invoicePaymentId", () => {
  it("sem linha, usa o lugar v1 derivado da chave, igual em qualquer aparelho", () => {
    const vazio = world({});
    expect(invoicePaymentId(vazio, "nu", "2026-11")).toBe(invoicePaymentSlot("nu", "2026-11"));
    expect(invoicePaymentSlot("nu", "2026-11")).not.toBe(invoicePaymentSlot("nu", "2026-12"));
    expect(invoicePaymentSlot("nu", "2026-11")).not.toBe(invoicePaymentSlot("inter", "2026-11"));
  });

  it("com linha viva para a chave, devolve o id dela", () => {
    const state = world({ payments: [payment("QUALQUER", "nu", "2026-11")] });
    expect(invoicePaymentId(state, "nu", "2026-11")).toBe("QUALQUER");
  });

  it("com linha apagada para a chave, devolve o id dela (reviver, e não duplicar)", () => {
    const state = world({
      payments: [payment("MORTA", "nu", "2026-11", { deletedAt: DELETED_AT })],
    });
    expect(invoicePaymentId(state, "nu", "2026-11")).toBe("MORTA");
    expect(invoicePaymentForKey(state, "nu", "2026-11")?.id).toBe("MORTA");
  });

  it("lugar v1 ocupado por outro fato manda a chave para o v2", () => {
    const slot = invoicePaymentSlot("nu", "2026-11");
    const state = world({ payments: [payment(slot, "inter", "2026-10")] });
    expect(invoicePaymentId(state, "nu", "2026-11")).toBe(
      stableEntityIdV2(invoicePaymentSeed("nu", "2026-11")),
    );
  });

  it("duas vivas da mesma chave: edita a vencedora da regra R", () => {
    const state = world({
      payments: [
        payment("A", "nu", "2026-11", {
          updatedAt: "1754568000000-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
        }),
        payment("B", "nu", "2026-11", {
          updatedAt: "1754568000009-0000-01J9F3K2M7QX8YB4TVWZ0DCEHZ",
        }),
      ],
    });
    expect(invoicePaymentId(state, "nu", "2026-11")).toBe("B");
  });
});
