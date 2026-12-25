import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { installBundledAddon } from "./setup";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("installBundledAddon", () => {
  it("recursively copies .toc, .lua, and nested Libs/ files while ignoring other files", () => {
    const sourceDir = createTempDir("hat-addon-src-");
    const wowDir = createTempDir("hat-wow-dest-");

    mkdirSync(path.join(sourceDir, "Libs", "LibStub"), { recursive: true });
    mkdirSync(path.join(sourceDir, "Libs", "LibDeflate"), { recursive: true });
    writeFileSync(path.join(sourceDir, "HearthAndTrail.toc"), "## Interface: 16001\n", "utf8");
    writeFileSync(path.join(sourceDir, "Core.lua"), "-- core\n", "utf8");
    writeFileSync(path.join(sourceDir, "README.md"), "# ignore\n", "utf8");
    writeFileSync(path.join(sourceDir, "Libs", "LibStub", "LibStub.lua"), "-- libstub\n", "utf8");
    writeFileSync(
      path.join(sourceDir, "Libs", "LibDeflate", "LibDeflate.lua"),
      "-- libdeflate\n",
      "utf8",
    );

    const result = installBundledAddon(wowDir, sourceDir);

    expect(result.installed).toBe(true);
    expect(result.fileCount).toBe(4);
    expect(existsSync(path.join(result.destDir, "HearthAndTrail.toc"))).toBe(true);
    expect(existsSync(path.join(result.destDir, "Core.lua"))).toBe(true);
    expect(existsSync(path.join(result.destDir, "README.md"))).toBe(false);
    expect(
      readFileSync(path.join(result.destDir, "Libs", "LibStub", "LibStub.lua"), "utf8"),
    ).toBe("-- libstub\n");
    expect(
      readFileSync(path.join(result.destDir, "Libs", "LibDeflate", "LibDeflate.lua"), "utf8"),
    ).toBe("-- libdeflate\n");
  });
});
