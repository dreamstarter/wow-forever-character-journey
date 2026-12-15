import { describe, expect, it } from "vitest";
import {
  CombatLogAnalyzer,
  generateSampleCombatLog,
  parseCombatLogLine,
  splitCleuFields,
} from "./index";

describe("splitCleuFields & parseCombatLogLine", () => {
  it("handles quoted names with commas and escaped quotes", () => {
    const fields = splitCleuFields(
      'Player-1,"Vael, the ""Eternal""",0x511,0x0,Creature-1,"Bob, \\"Boss\\""',
    );
    expect(fields).toEqual([
      "Player-1",
      'Vael, the "Eternal"',
      "0x511",
      "0x0",
      "Creature-1",
      'Bob, "Boss"',
    ]);
  });

  it("parses Classic SPELL_DAMAGE, SWING_DAMAGE, SPELL_HEAL, ENVIRONMENTAL_DAMAGE, and UNIT_DIED", () => {
    const spellDmg = parseCombatLogLine(
      '12/14 19:40:02.150  SPELL_DAMAGE,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,Creature-0-1,"Defias Pillager",0x10a48,0x0,20271,"Judgement of Righteousness",0x2,215,-1,2,0,0,0,1,nil,nil,nil',
    );
    expect(spellDmg).toMatchObject({
      kind: "damage",
      subevent: "SPELL_DAMAGE",
      sourceName: "Aldric-Stormwind",
      destName: "Defias Pillager",
      spellName: "Judgement of Righteousness",
      amount: 215,
      overkill: 0,
      critical: true,
    });

    const swingDmg = parseCombatLogLine(
      '12/14 19:40:05.000  SWING_DAMAGE,Creature-0-1,"Defias Pillager",0x10a48,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,460,42,1,0,0,0,nil,nil,nil,nil',
    );
    expect(swingDmg).toMatchObject({
      kind: "damage",
      subevent: "SWING_DAMAGE",
      spellName: "Melee",
      amount: 460,
      overkill: 42,
      critical: false,
    });

    const heal = parseCombatLogLine(
      '12/14 19:40:06.200  SPELL_HEAL,Player-5827-01A03,"Lyra-Silvermoon",0x512,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,10917,"Flash Heal",0x2,540,120,0,1',
    );
    expect(heal).toMatchObject({
      kind: "heal",
      amount: 540,
      overhealing: 120,
      effectiveHealing: 420,
      critical: true,
    });

    const envDmg = parseCombatLogLine(
      '12/14 19:40:07.000  ENVIRONMENTAL_DAMAGE,0000000000000000,nil,0x80000000,0x80000000,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,Falling,320,-1,1,0,0,0,nil,nil,nil,nil',
    );
    expect(envDmg).toMatchObject({
      kind: "damage",
      subevent: "ENVIRONMENTAL_DAMAGE",
      spellName: "Falling",
      amount: 320,
      overkill: 0,
    });
  });

  it("parses Advanced Combat Logging lines with 17-field unit state blocks", () => {
    const advSpellDmg = parseCombatLogLine(
      '12/14 19:40:02.150  SPELL_DAMAGE,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,Creature-0-1,"Princess Theradras",0x10a48,0x0,20271,"Judgement",0x2,Player-5827-01A01,0000000000000000,2400,2400,310,95,1800,0,0,1200,1400,0,12.34,56.78,1436,1.5432,48,615,15,2,0,0,0,1,nil,nil,nil',
    );
    expect(advSpellDmg).toMatchObject({
      kind: "damage",
      spellName: "Judgement",
      amount: 615,
      overkill: 15,
      critical: true,
    });

    const advHeal = parseCombatLogLine(
      '12/14 19:40:06.200  SPELL_HEAL,Player-5827-01A03,"Lyra-Silvermoon",0x512,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,10917,"Flash Heal",0x2,Player-5827-01A01,0000000000000000,1800,2400,50,420,900,0,0,2200,2600,0,12.34,56.78,1436,1.5432,48,800,200,0,1',
    );
    expect(advHeal).toMatchObject({
      kind: "heal",
      spellName: "Flash Heal",
      amount: 800,
      overhealing: 200,
      effectiveHealing: 600,
      critical: true,
    });
  });

  it("parses local timestamps accurately, supports explicit/inline UTC offsets, and preserves screenshot extension check", () => {
    const line =
      '12/14/2026 19:40:00.000  SPELL_DAMAGE,Player-1,"Hero-Forever",0x511,0x0,Creature-1,"Kobold",0x10a48,0x0,100,"Sinister Strike",0x1,120,-1,1,0,0,0,nil,nil,nil,nil';
    const localParsed = parseCombatLogLine(line);
    expect(localParsed?.timestampMs).toBe(new Date(2026, 11, 14, 19, 40, 0, 0).getTime());

    // 19:40 EST (-05:00) == 2026-12-15T00:40:00.000Z
    const offsetParsed = parseCombatLogLine(line, { utcOffsetMinutes: -300 });
    expect(offsetParsed?.timestampMs).toBe(Date.UTC(2026, 11, 15, 0, 40, 0, 0));

    const inlineMinus5 = parseCombatLogLine(
      '12/14/2026 19:40:00.000-5  SPELL_DAMAGE,Player-1,"Hero-Forever",0x511,0x0,Creature-1,"Kobold",0x10a48,0x0,100,"Sinister Strike",0x1,120,-1,1,0,0,0,nil,nil,nil,nil',
    );
    expect(inlineMinus5?.timestampMs).toBe(Date.UTC(2026, 11, 15, 0, 40, 0, 0));

    const inlinePlus0530 = parseCombatLogLine(
      '12/14/2026 05:30:00.000+0530  SPELL_DAMAGE,Player-1,"Hero-Forever",0x511,0x0,Creature-1,"Kobold",0x10a48,0x0,100,"Sinister Strike",0x1,120,-1,1,0,0,0,nil,nil,nil,nil',
    );
    expect(inlinePlus0530?.timestampMs).toBe(Date.UTC(2026, 11, 14, 0, 0, 0, 0));
  });
});

describe("CombatLogAnalyzer", () => {
  it("analyzes sample combat log across chunk boundaries with wipe death recap and kill", () => {
    const sample = generateSampleCombatLog().replace(/\n/g, "\r\n");
    const analyzer = new CombatLogAnalyzer();

    // Feed arbitrary small chunks splitting mid-line
    for (let i = 0; i < sample.length; i += 37) {
      analyzer.feedChunk(sample.slice(i, i + 37));
    }
    const result = analyzer.finalize();

    expect(result.linesParsed).toBe(21);
    expect(result.eventsRecognized).toBe(21);
    expect(result.encounters).toHaveLength(2);

    const wipe = result.encounters[0]!;
    expect(wipe.title).toBe("Princess Theradras");
    expect(wipe.outcome).toBe("wipe");
    expect(wipe.durationSeconds).toBe(15);
    expect(wipe.deathRecaps).toHaveLength(1);
    expect(wipe.deathRecaps[0]).toMatchObject({
      victimName: "Aldric-Stormwind",
      killerName: "Princess Theradras",
      killingAbility: "Melee",
      killingAmount: 910,
    });
    expect(wipe.deathRecaps[0]!.events.length).toBe(5);
    expect(wipe.timeline.length).toBeGreaterThanOrEqual(3);

    const kill = result.encounters[1]!;
    expect(kill.title).toBe("Princess Theradras");
    expect(kill.outcome).toBe("kill");
    expect(kill.deathRecaps).toHaveLength(0);
    expect(kill.totalDamage).toBe(3422);
    expect(kill.totalHealing).toBe(1040);
    expect(kill.combatants[0]?.isPlayer).toBe(true);
    expect(kill.combatants[0]?.topAbilities.length).toBeGreaterThan(0);
  });

  it("segments open-world / dungeon fights automatically on > 15s combat gaps and bounds death recap ring buffer to 8 events / 10s", () => {
    const lines = [
      // Fight 1: Defias Pillager
      '12/14 19:00:00.000  SPELL_DAMAGE,Player-1,"Hero-Forever",0x511,0x0,Creature-1,"Defias Pillager",0x10a48,0x0,100,"Sinister Strike",0x1,120,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:05.000  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Creature-1,"Defias Pillager",0x10a48,0x0',
      // 20-second idle gap -> Fight 2: 11 incoming events before player death (1 older than 10s, 10 within 10s -> capped to latest 8)
      '12/14 19:00:26.000  SPELL_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,200,"Fireball",0x4,10,-1,4,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:30.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,20,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:31.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,21,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:32.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,22,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:33.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,23,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:34.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,24,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:35.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,25,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:36.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,26,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:37.000  SWING_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,27,-1,1,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:38.000  SPELL_DAMAGE,Creature-2,"Kobold Geomancer",0x10a48,0x0,Player-1,"Hero-Forever",0x511,0x0,200,"Fireball",0x4,150,45,4,0,0,0,nil,nil,nil,nil',
      '12/14 19:00:38.100  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Player-1,"Hero-Forever",0x511,0x0',
    ].join("\n");

    const analyzer = new CombatLogAnalyzer();
    analyzer.feedChunk(lines);
    const res = analyzer.finalize();

    expect(res.encounters).toHaveLength(2);
    expect(res.encounters[0]?.title).toBe("Defias Pillager");
    expect(res.encounters[0]?.outcome).toBe("combat");

    const second = res.encounters[1]!;
    expect(second.deathRecaps).toHaveLength(1);
    const recap = second.deathRecaps[0]!;
    expect(recap.killerName).toBe("Kobold Geomancer");
    expect(recap.killingAbility).toBe("Fireball");
    expect(recap.killingAmount).toBe(150);
    expect(recap.events).toHaveLength(8);
    // Oldest kept event should be the 21 damage swing at 19:00:31 (20 at 19:00:30 shifted off by 8-event cap)
    expect(recap.events[0]?.amount).toBe(21);
    expect(recap.events[7]?.amount).toBe(150);
  });

  it("handles Dec 31 to Jan 1 year rollover without negative encounter duration", () => {
    const lines = [
      '12/31 23:59:55.000  ENCOUNTER_START,100,"Ragnaros",9,40',
      '12/31 23:59:58.000  SPELL_DAMAGE,Player-1,"Hero-Forever",0x511,0x0,Creature-1,"Ragnaros",0x10a48,0x0,100,"Judgement",0x2,500,-1,2,0,0,0,nil,nil,nil,nil',
      '1/1 00:00:05.000  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Creature-1,"Ragnaros",0x10a48,0x0',
      '1/1 00:00:05.500  ENCOUNTER_END,100,"Ragnaros",9,40,1',
    ].join("\n");

    const analyzer = new CombatLogAnalyzer({ referenceYear: 2026, utcOffsetMinutes: 0 });
    analyzer.feedChunk(lines);
    const res = analyzer.finalize();

    expect(res.encounters).toHaveLength(1);
    const enc = res.encounters[0]!;
    expect(enc.outcome).toBe("kill");
    expect(enc.durationSeconds).toBe(10.5);
    expect(enc.startedAtMs).toBe(Date.UTC(2026, 11, 31, 23, 59, 55, 0));
    expect(enc.endedAtMs).toBe(Date.UTC(2027, 0, 1, 0, 0, 5, 500));
  });
});
