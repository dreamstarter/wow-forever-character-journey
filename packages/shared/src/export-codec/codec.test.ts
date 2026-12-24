import { deflate } from "pako";
import { describe, expect, it } from "vitest";
import {
  EXPORT_PREFIX,
  ExportCodecError,
  MAX_EXPORT_STRING_BYTES,
  MOCK_LEVEL_60_CHRONICLE,
  decodeChronicleExport,
  encodeChronicleExport,
  getMockLevel60ExportString,
  normalizeCharacterSlug,
  normalizeRealmSlug,
} from "./index";

describe("export-codec", () => {
  it("round-trips the Level 1-60 mock payload losslessly", () => {
    const encoded = getMockLevel60ExportString();
    expect(encoded.startsWith(EXPORT_PREFIX)).toBe(true);

    const decoded = decodeChronicleExport(encoded);
    expect(decoded.payload.meta.name).toBe("Aldric-Stormwind");
    expect(decoded.payload.meta.level).toBe(60);
    expect(decoded.payload.events).toHaveLength(MOCK_LEVEL_60_CHRONICLE.events.length);
    expect(decoded.payload.events.find((e) => e.type === "BOSS_KILL")?.party?.length).toBeGreaterThan(0);
    expect(decoded.stats.compressedBytes).toBeLessThan(decoded.stats.rawBytes);
    expect(decoded.stats.eventCount).toBe(18);
  });

  it("rejects empty strings, bad prefixes, invalid base64, and corrupt zlib streams", () => {
    expect(() => decodeChronicleExport("")).toThrow(ExportCodecError);
    expect(() => decodeChronicleExport("   ")).toThrow(ExportCodecError);
    expect(() => decodeChronicleExport("BAD1:abc")).toThrow(/HT1:/);
    expect(() => decodeChronicleExport("HT1:!!!not-base64!!!")).toThrow(/Base64/);

    const validBase64Garbage = btoa("not-zlib-bytes-at-all");
    expect(() => decodeChronicleExport(`HT1:${validBase64Garbage}`)).toThrow(/decompress/i);
  });

  it("rejects oversized strings and zip-bomb payloads exceeding 4 MB decompressed", () => {
    const tooLarge = `HT1:${"A".repeat(MAX_EXPORT_STRING_BYTES + 10)}`;
    expect(() => decodeChronicleExport(tooLarge)).toThrow(/safety limit/i);

    // Highly compressible 4.5 MB payload (~5 KB compressed)
    const bombBytes = new Uint8Array(4.5 * 1024 * 1024).fill(65);
    const compressedBomb = deflate(bombBytes);
    let binary = "";
    for (let i = 0; i < compressedBomb.length; i += 1) {
      binary += String.fromCharCode(compressedBomb[i]!);
    }
    const encodedBomb = `HT1:${btoa(binary)}`;
    expect(encodedBomb.length).toBeLessThan(MAX_EXPORT_STRING_BYTES);
    expect(() => decodeChronicleExport(encodedBomb)).toThrow(/4 MB/i);
  });

  it("normalizes realm and character slugs cleanly", () => {
    expect(normalizeRealmSlug({ realm: "US-Hardcore", region: "us" })).toBe("us-hardcore");
    expect(normalizeRealmSlug({ region: "eu" })).toBe("eu");
    expect(normalizeCharacterSlug({ name: "Aldric-Stormwind" })).toBe("aldric-stormwind");
    expect(normalizeCharacterSlug({ slug: "lunicide-moonweaver", name: "Ignored" })).toBe(
      "lunicide-moonweaver",
    );
  });

  it("round-trips minimal payload with Schema v2 fields", () => {
    const str = encodeChronicleExport({
      v: 1,
      meta: {
        schemaVersion: 2,
        region: "us",
        ruleset: "Hardcore",
        isHardcore: true,
        name: "Kaelen-Duskwood",
        class: "WARRIOR",
        race: "Human",
        faction: "Alliance",
        level: 22,
      },
      events: [
        {
          id: 1,
          ts: 1797000000,
          type: "BOSS_KILL",
          lvl: 22,
          mapID: 1436,
          x: 42.6,
          y: 71.7,
          targetID: 639,
          note: "Edwin VanCleef",
          party: [{ name: "Lyra", class: "PRIEST", guild: "Night Watch" }],
        },
      ],
      snapshots: [],
    });

    const decoded = decodeChronicleExport(str);
    expect(decoded.payload.meta.isHardcore).toBe(true);
    expect(decoded.payload.events[0]?.targetID).toBe(639);
    expect(decoded.payload.events[0]?.party?.[0]?.guild).toBe("Night Watch");
  });
});
