export type ContinentId = "eastern_kingdoms" | "kalimdor";

export interface ContinentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ClassicZoneDef {
  mapId: number;
  continent: ContinentId;
  name: string;
  bounds: ContinentBounds;
}

export interface ClassicInstanceDef {
  instanceId: number;
  name: string;
  continent: ContinentId;
  entranceMapId: number;
  entranceZone: string;
  entranceX: number;
  entranceY: number;
}

/**
 * Normalized 1000x1000 continent canvas bounds for Classic Azeroth zones.
 * `x`: 0 (west) -> 1000 (east), `y`: 0 (north) -> 1000 (south).
 */
export const CLASSIC_ZONES: ClassicZoneDef[] = [
  // Eastern Kingdoms (continent 1415)
  {
    mapId: 1420,
    continent: "eastern_kingdoms",
    name: "Tirisfal Glades",
    bounds: { minX: 255, minY: 110, maxX: 465, maxY: 245 },
  },
  {
    mapId: 1458,
    continent: "eastern_kingdoms",
    name: "Undercity",
    bounds: { minX: 350, minY: 205, maxX: 415, maxY: 255 },
  },
  {
    mapId: 1422,
    continent: "eastern_kingdoms",
    name: "Western Plaguelands",
    bounds: { minX: 455, minY: 135, maxX: 605, maxY: 280 },
  },
  {
    mapId: 1423,
    continent: "eastern_kingdoms",
    name: "Eastern Plaguelands",
    bounds: { minX: 595, minY: 85, maxX: 810, maxY: 255 },
  },
  {
    mapId: 1421,
    continent: "eastern_kingdoms",
    name: "Silverpine Forest",
    bounds: { minX: 250, minY: 235, maxX: 390, maxY: 405 },
  },
  {
    mapId: 1416,
    continent: "eastern_kingdoms",
    name: "Alterac Mountains",
    bounds: { minX: 400, minY: 250, maxX: 525, maxY: 345 },
  },
  {
    mapId: 1424,
    continent: "eastern_kingdoms",
    name: "Hillsbrad Foothills",
    bounds: { minX: 380, minY: 325, maxX: 540, maxY: 420 },
  },
  {
    mapId: 1425,
    continent: "eastern_kingdoms",
    name: "The Hinterlands",
    bounds: { minX: 545, minY: 255, maxX: 760, maxY: 375 },
  },
  {
    mapId: 1417,
    continent: "eastern_kingdoms",
    name: "Arathi Highlands",
    bounds: { minX: 515, minY: 360, maxX: 685, maxY: 465 },
  },
  {
    mapId: 1437,
    continent: "eastern_kingdoms",
    name: "Wetlands",
    bounds: { minX: 475, minY: 455, maxX: 675, maxY: 570 },
  },
  {
    mapId: 1426,
    continent: "eastern_kingdoms",
    name: "Dun Morogh",
    bounds: { minX: 300, minY: 505, maxX: 530, maxY: 625 },
  },
  {
    mapId: 1455,
    continent: "eastern_kingdoms",
    name: "Ironforge",
    bounds: { minX: 410, minY: 515, maxX: 475, maxY: 565 },
  },
  {
    mapId: 1432,
    continent: "eastern_kingdoms",
    name: "Loch Modan",
    bounds: { minX: 525, minY: 545, maxX: 675, maxY: 655 },
  },
  {
    mapId: 1427,
    continent: "eastern_kingdoms",
    name: "Searing Gorge",
    bounds: { minX: 440, minY: 620, maxX: 560, maxY: 700 },
  },
  {
    mapId: 1418,
    continent: "eastern_kingdoms",
    name: "Badlands",
    bounds: { minX: 540, minY: 645, maxX: 710, maxY: 730 },
  },
  {
    mapId: 1428,
    continent: "eastern_kingdoms",
    name: "Burning Steppes",
    bounds: { minX: 430, minY: 690, maxX: 605, maxY: 765 },
  },
  {
    mapId: 1453,
    continent: "eastern_kingdoms",
    name: "Stormwind City",
    bounds: { minX: 295, minY: 705, maxX: 375, maxY: 775 },
  },
  {
    mapId: 1429,
    continent: "eastern_kingdoms",
    name: "Elwynn Forest",
    bounds: { minX: 325, minY: 730, maxX: 500, maxY: 825 },
  },
  {
    mapId: 1433,
    continent: "eastern_kingdoms",
    name: "Redridge Mountains",
    bounds: { minX: 495, minY: 740, maxX: 640, maxY: 825 },
  },
  {
    mapId: 1436,
    continent: "eastern_kingdoms",
    name: "Westfall",
    bounds: { minX: 225, minY: 790, maxX: 365, maxY: 895 },
  },
  {
    mapId: 1431,
    continent: "eastern_kingdoms",
    name: "Duskwood",
    bounds: { minX: 360, minY: 810, maxX: 520, maxY: 890 },
  },
  {
    mapId: 1430,
    continent: "eastern_kingdoms",
    name: "Deadwind Pass",
    bounds: { minX: 515, minY: 825, maxX: 580, maxY: 880 },
  },
  {
    mapId: 1435,
    continent: "eastern_kingdoms",
    name: "Swamp of Sorrows",
    bounds: { minX: 575, minY: 805, maxX: 725, maxY: 885 },
  },
  {
    mapId: 1419,
    continent: "eastern_kingdoms",
    name: "Blasted Lands",
    bounds: { minX: 550, minY: 875, maxX: 705, maxY: 965 },
  },
  {
    mapId: 1434,
    continent: "eastern_kingdoms",
    name: "Stranglethorn Vale",
    bounds: { minX: 315, minY: 880, maxX: 510, maxY: 985 },
  },

  // Kalimdor (continent 1414)
  {
    mapId: 1438,
    continent: "kalimdor",
    name: "Teldrassil",
    bounds: { minX: 245, minY: 40, maxX: 430, maxY: 175 },
  },
  {
    mapId: 1457,
    continent: "kalimdor",
    name: "Darnassus",
    bounds: { minX: 255, minY: 85, maxX: 325, maxY: 145 },
  },
  {
    mapId: 1450,
    continent: "kalimdor",
    name: "Moonglade",
    bounds: { minX: 505, minY: 110, maxX: 605, maxY: 195 },
  },
  {
    mapId: 1452,
    continent: "kalimdor",
    name: "Winterspring",
    bounds: { minX: 575, minY: 120, maxX: 785, maxY: 295 },
  },
  {
    mapId: 1439,
    continent: "kalimdor",
    name: "Darkshore",
    bounds: { minX: 300, minY: 185, maxX: 435, maxY: 365 },
  },
  {
    mapId: 1448,
    continent: "kalimdor",
    name: "Felwood",
    bounds: { minX: 435, minY: 205, maxX: 575, maxY: 370 },
  },
  {
    mapId: 1447,
    continent: "kalimdor",
    name: "Azshara",
    bounds: { minX: 610, minY: 295, maxX: 810, maxY: 445 },
  },
  {
    mapId: 1440,
    continent: "kalimdor",
    name: "Ashenvale",
    bounds: { minX: 350, minY: 345, maxX: 615, maxY: 465 },
  },
  {
    mapId: 1442,
    continent: "kalimdor",
    name: "Stonetalon Mountains",
    bounds: { minX: 250, minY: 410, maxX: 425, maxY: 545 },
  },
  {
    mapId: 1454,
    continent: "kalimdor",
    name: "Orgrimmar",
    bounds: { minX: 625, minY: 415, maxX: 705, maxY: 485 },
  },
  {
    mapId: 1411,
    continent: "kalimdor",
    name: "Durotar",
    bounds: { minX: 615, minY: 435, maxX: 760, maxY: 590 },
  },
  {
    mapId: 1413,
    continent: "kalimdor",
    name: "The Barrens",
    bounds: { minX: 425, minY: 455, maxX: 635, maxY: 710 },
  },
  {
    mapId: 1443,
    continent: "kalimdor",
    name: "Desolace",
    bounds: { minX: 195, minY: 530, maxX: 365, maxY: 675 },
  },
  {
    mapId: 1412,
    continent: "kalimdor",
    name: "Mulgore",
    bounds: { minX: 355, minY: 565, maxX: 485, maxY: 705 },
  },
  {
    mapId: 1456,
    continent: "kalimdor",
    name: "Thunder Bluff",
    bounds: { minX: 390, minY: 600, maxX: 455, maxY: 655 },
  },
  {
    mapId: 1445,
    continent: "kalimdor",
    name: "Dustwallow Marsh",
    bounds: { minX: 560, minY: 655, maxX: 740, maxY: 780 },
  },
  {
    mapId: 1444,
    continent: "kalimdor",
    name: "Feralas",
    bounds: { minX: 215, minY: 670, maxX: 440, maxY: 825 },
  },
  {
    mapId: 1441,
    continent: "kalimdor",
    name: "Thousand Needles",
    bounds: { minX: 430, minY: 700, maxX: 625, maxY: 805 },
  },
  {
    mapId: 1451,
    continent: "kalimdor",
    name: "Silithus",
    bounds: { minX: 225, minY: 815, maxX: 410, maxY: 945 },
  },
  {
    mapId: 1449,
    continent: "kalimdor",
    name: "Un'Goro Crater",
    bounds: { minX: 405, minY: 800, maxX: 540, maxY: 915 },
  },
  {
    mapId: 1446,
    continent: "kalimdor",
    name: "Tanaris",
    bounds: { minX: 530, minY: 790, maxX: 735, maxY: 955 },
  },
];

export const CLASSIC_INSTANCES: ClassicInstanceDef[] = [
  {
    instanceId: 389,
    name: "Ragefire Chasm",
    continent: "kalimdor",
    entranceMapId: 1454,
    entranceZone: "Orgrimmar",
    entranceX: 52.8,
    entranceY: 49.0,
  },
  {
    instanceId: 43,
    name: "Wailing Caverns",
    continent: "kalimdor",
    entranceMapId: 1413,
    entranceZone: "The Barrens",
    entranceX: 46.6,
    entranceY: 36.4,
  },
  {
    instanceId: 36,
    name: "The Deadmines",
    continent: "eastern_kingdoms",
    entranceMapId: 1436,
    entranceZone: "Westfall",
    entranceX: 42.6,
    entranceY: 71.7,
  },
  {
    instanceId: 33,
    name: "Shadowfang Keep",
    continent: "eastern_kingdoms",
    entranceMapId: 1421,
    entranceZone: "Silverpine Forest",
    entranceX: 44.8,
    entranceY: 67.8,
  },
  {
    instanceId: 48,
    name: "Blackfathom Deeps",
    continent: "kalimdor",
    entranceMapId: 1440,
    entranceZone: "Ashenvale",
    entranceX: 14.2,
    entranceY: 13.7,
  },
  {
    instanceId: 34,
    name: "The Stockade",
    continent: "eastern_kingdoms",
    entranceMapId: 1453,
    entranceZone: "Stormwind City",
    entranceX: 41.0,
    entranceY: 58.0,
  },
  {
    instanceId: 90,
    name: "Gnomeregan",
    continent: "eastern_kingdoms",
    entranceMapId: 1426,
    entranceZone: "Dun Morogh",
    entranceX: 24.0,
    entranceY: 39.8,
  },
  {
    instanceId: 47,
    name: "Razorfen Kraul",
    continent: "kalimdor",
    entranceMapId: 1413,
    entranceZone: "The Barrens",
    entranceX: 42.2,
    entranceY: 89.5,
  },
  {
    instanceId: 189,
    name: "Scarlet Monastery",
    continent: "eastern_kingdoms",
    entranceMapId: 1420,
    entranceZone: "Tirisfal Glades",
    entranceX: 84.9,
    entranceY: 32.8,
  },
  {
    instanceId: 129,
    name: "Razorfen Downs",
    continent: "kalimdor",
    entranceMapId: 1413,
    entranceZone: "The Barrens",
    entranceX: 49.0,
    entranceY: 94.0,
  },
  {
    instanceId: 70,
    name: "Uldaman",
    continent: "eastern_kingdoms",
    entranceMapId: 1418,
    entranceZone: "Badlands",
    entranceX: 42.6,
    entranceY: 13.3,
  },
  {
    instanceId: 209,
    name: "Zul'Farrak",
    continent: "kalimdor",
    entranceMapId: 1446,
    entranceZone: "Tanaris",
    entranceX: 38.7,
    entranceY: 20.0,
  },
  {
    instanceId: 349,
    name: "Maraudon",
    continent: "kalimdor",
    entranceMapId: 1443,
    entranceZone: "Desolace",
    entranceX: 29.1,
    entranceY: 62.5,
  },
  {
    instanceId: 109,
    name: "The Temple of Atal'Hakkar",
    continent: "eastern_kingdoms",
    entranceMapId: 1435,
    entranceZone: "Swamp of Sorrows",
    entranceX: 70.0,
    entranceY: 54.0,
  },
  {
    instanceId: 230,
    name: "Blackrock Depths",
    continent: "eastern_kingdoms",
    entranceMapId: 1428,
    entranceZone: "Burning Steppes",
    entranceX: 29.0,
    entranceY: 38.0,
  },
  {
    instanceId: 229,
    name: "Blackrock Spire",
    continent: "eastern_kingdoms",
    entranceMapId: 1428,
    entranceZone: "Burning Steppes",
    entranceX: 29.4,
    entranceY: 37.5,
  },
  {
    instanceId: 429,
    name: "Dire Maul",
    continent: "kalimdor",
    entranceMapId: 1444,
    entranceZone: "Feralas",
    entranceX: 60.5,
    entranceY: 44.0,
  },
  {
    instanceId: 329,
    name: "Stratholme",
    continent: "eastern_kingdoms",
    entranceMapId: 1423,
    entranceZone: "Eastern Plaguelands",
    entranceX: 31.3,
    entranceY: 15.7,
  },
  {
    instanceId: 289,
    name: "Scholomance",
    continent: "eastern_kingdoms",
    entranceMapId: 1422,
    entranceZone: "Western Plaguelands",
    entranceX: 69.0,
    entranceY: 73.0,
  },
  {
    instanceId: 249,
    name: "Onyxia's Lair",
    continent: "kalimdor",
    entranceMapId: 1445,
    entranceZone: "Dustwallow Marsh",
    entranceX: 52.6,
    entranceY: 76.8,
  },
  {
    instanceId: 409,
    name: "Molten Core",
    continent: "eastern_kingdoms",
    entranceMapId: 1428,
    entranceZone: "Burning Steppes",
    entranceX: 29.2,
    entranceY: 37.8,
  },
  {
    instanceId: 469,
    name: "Blackwing Lair",
    continent: "eastern_kingdoms",
    entranceMapId: 1428,
    entranceZone: "Burning Steppes",
    entranceX: 29.6,
    entranceY: 37.2,
  },
  {
    instanceId: 309,
    name: "Zul'Gurub",
    continent: "eastern_kingdoms",
    entranceMapId: 1434,
    entranceZone: "Stranglethorn Vale",
    entranceX: 53.9,
    entranceY: 17.6,
  },
  {
    instanceId: 509,
    name: "Ruins of Ahn'Qiraj",
    continent: "kalimdor",
    entranceMapId: 1451,
    entranceZone: "Silithus",
    entranceX: 29.2,
    entranceY: 94.0,
  },
  {
    instanceId: 531,
    name: "Temple of Ahn'Qiraj",
    continent: "kalimdor",
    entranceMapId: 1451,
    entranceZone: "Silithus",
    entranceX: 28.6,
    entranceY: 92.6,
  },
  {
    instanceId: 533,
    name: "Naxxramas",
    continent: "eastern_kingdoms",
    entranceMapId: 1423,
    entranceZone: "Eastern Plaguelands",
    entranceX: 39.2,
    entranceY: 26.5,
  },
];
