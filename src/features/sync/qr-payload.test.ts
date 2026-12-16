import { describe, expect, it } from "vitest";
import { parseHubQr } from "./qr-payload";

describe("parseHubQr", () => {
  it("lê o guia do hub sem ?https e assume a porta padrão", () => {
    expect(parseHubQr("http://192.168.0.5:7778/p/ABC234")).toEqual({
      address: "192.168.0.5:7777",
      token: "ABC234",
    });
  });

  it("lê o guia com ?https e usa essa porta", () => {
    expect(parseHubQr("http://192.168.0.5:7778/p/ABC234?https=8443")).toEqual({
      address: "192.168.0.5:8443",
      token: "ABC234",
    });
    expect(parseHubQr("https://10.0.0.2/p/abc-234/?https=9000")?.address).toBe("10.0.0.2:9000");
  });

  it("lê o QR de endereço novo (link do app sem token)", () => {
    expect(parseHubQr("https://luizfer1.github.io/homefinance/#hub=192.168.0.6:7777")).toEqual({
      address: "192.168.0.6:7777",
      token: null,
    });
    expect(parseHubQr("https://luizfer1.github.io/homefinance/#hub=evil.example:443")).toBeNull();
    expect(parseHubQr("https://luizfer1.github.io/homefinance/#hub=172.016.0.1:7777")).toBeNull();
    expect(parseHubQr("https://x.io/app/#hub=010.1.2.3:7777&token=ABC234")).toBeNull();
  });

  it("lê o link do app com #hub e token", () => {
    expect(
      parseHubQr("https://luizfer1.github.io/homefinance/app/#hub=192.168.0.5:7777&token=ABC234"),
    ).toEqual({
      address: "192.168.0.5:7777",
      token: "ABC234",
    });
    expect(parseHubQr("#hub=10.0.0.2:7777&token=ABC234")?.token).toBe("ABC234");
  });

  it("recusa endereço fora da rede local", () => {
    expect(parseHubQr("http://8.8.8.8:7778/p/ABC234")).toBeNull();
    expect(parseHubQr("http://evil.example/p/ABC234")).toBeNull();
    expect(parseHubQr("https://x.io/app/#hub=evil.example:443&token=ABC234")).toBeNull();
  });

  it("recusa token inválido e porta inválida", () => {
    expect(parseHubQr("http://192.168.0.5:7778/p/ABC")).toBeNull();
    expect(parseHubQr("http://192.168.0.5:7778/p/ABCDEI")).toBeNull();
    expect(parseHubQr("http://192.168.0.5:7778/p/ABC234?https=abc")).toBeNull();
    expect(parseHubQr("http://192.168.0.5:7778/p/ABC234?https=99999")).toBeNull();
  });

  it("recusa texto qualquer", () => {
    expect(parseHubQr("")).toBeNull();
    expect(parseHubQr("olá")).toBeNull();
    expect(parseHubQr("https://example.com/")).toBeNull();
    expect(parseHubQr("ftp://192.168.0.5/p/ABC234")).toBeNull();
    expect(parseHubQr("WIFI:S:casa;T:WPA;P:senha;;")).toBeNull();
  });
});
