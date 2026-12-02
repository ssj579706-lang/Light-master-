/* ==========================================================================
   LIGHT MASTER — Phase 2 Foundation & Premium Home Controller
   Clean Vanilla JS: SVG Builders, Audio/Music Engine, Navigation, LocalStorage
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "light_master_state_v1";
  const DEFAULT_COINS = 0;
  const LOADING_DURATION_MS = 2200;

  const DEFAULT_LEVEL_REWARD = 25;
  const TOTAL_CAMPAIGN_LEVELS = 200;

  const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  const DAILY_BONUS_COINS = 50;
  const SPIN_REWARDS = [15, 25, 40, 50, 75, 100];

  const state = {
    currentScreen: "loading",
    settingsReturnTarget: "home",
    activeModal: null,
    loadingRafId: null,
    coins: DEFAULT_COINS,
    currentLevel: 1,
    unlockedLevel: 1,
    completedLevelIds: [],
    totalStars: 0,
    levels: {},
    lastDailyBonusAt: 0,
    lastSpinAt: 0,
    isSpinning: false,
    spinRotationDeg: 0,
    prefs: {
      soundEnabled: true,
      musicEnabled: true,
      hapticsEnabled: true,
    },
  };

  /* ------------------------------------------------------------------------
     Phase 5 Level Database & Electrical Traversal Model
     ------------------------------------------------------------------------ */
  const DIRECTIONS = ["NORTH", "EAST", "SOUTH", "WEST"];
  const OPPOSITE_DIR = {
    NORTH: "SOUTH",
    EAST: "WEST",
    SOUTH: "NORTH",
    WEST: "EAST",
  };
  const DIR_DELTA = {
    NORTH: [-1, 0],
    EAST: [0, 1],
    SOUTH: [1, 0],
    WEST: [0, -1],
  };

  const BASE_CONNECTIONS = {
    battery: ["EAST"],
    straight: ["NORTH", "SOUTH"],
    corner: ["NORTH", "EAST"],
    tee: ["NORTH", "EAST", "SOUTH"],
    cross: ["NORTH", "EAST", "SOUTH", "WEST"],
    bulb: ["WEST"],
    empty: [],
  };

  const ROTATABLE_TYPES = {
    straight: true,
    corner: true,
    tee: true,
    cross: true,
  };

  function defineLevel(spec) {
    const wires = spec.wires.map(function (w) {
      return {
        row: w.row,
        col: w.col,
        type: w.type,
        initialRotation: w.initialRotation,
        targetRotation: w.targetRotation,
      };
    });
    const intendedSolution = wires.map(function (w) {
      return {
        row: w.row,
        col: w.col,
        type: w.type,
        targetRotation: w.targetRotation,
      };
    });
    return {
      id: spec.id,
      number: spec.id,
      name: spec.name,
      difficulty: spec.difficulty,
      tier: spec.tier || "",
      gridSize: spec.gridSize,
      battery: spec.battery,
      bulbs: spec.bulbs,
      wires: wires,
      intendedSolution: intendedSolution,
      moveLimits: spec.moveLimits,
      rewardCoins: spec.rewardCoins || DEFAULT_LEVEL_REWARD,
      description: spec.description || "",
    };
  }

  const LEVEL_DATABASE = [
    // Level 1 — First Spark (Easy, 5x5, 2 Bulbs)
    defineLevel({
      id: 1,
      name: "First Spark",
      difficulty: "Easy",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 0, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 4, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 16, twoStars: 23 },
      rewardCoins: 25,
      description: "Route power from the top-left battery to both glowing bulbs.",
    }),

    // Level 2 — Bright Path (Easy, 4x4, 1 Bulb)
    defineLevel({
      id: 2,
      name: "Bright Path",
      difficulty: "Easy",
      gridSize: { rows: 4, cols: 4 },
      battery: { row: 0, col: 3, rotation: 90 },
      bulbs: [{ row: 3, col: 0, rotation: 180 }],
      wires: [
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 10, twoStars: 15 },
      rewardCoins: 25,
      description: "Guide the current diagonally across a compact 4x4 grid.",
    }),

    // Level 3 — Turn It On (Easy, 4x4, 2 Bulbs)
    defineLevel({
      id: 3,
      name: "Turn It On",
      difficulty: "Easy",
      gridSize: { rows: 4, cols: 4 },
      battery: { row: 3, col: 1, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 3, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 11, twoStars: 16 },
      rewardCoins: 25,
      description: "Split upward voltage left and right using the central T-junction.",
    }),

    // Level 4 — Double Connection (Easy, 5x5, 2 Bulbs)
    defineLevel({
      id: 4,
      name: "Double Connection",
      difficulty: "Easy",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 2, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 4, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 17, twoStars: 24 },
      rewardCoins: 30,
      description: "Balance twin upper and lower lines to energize both terminals.",
    }),

    // Level 5 — Split Energy (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 5,
      name: "Split Energy",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 4, col: 2, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 4, rotation: 0 },
        { row: 2, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 12, twoStars: 19 },
      rewardCoins: 35,
      description: "Distribute power across three branches from a single rising spine.",
    }),

    // Level 6 — Electric Bridge (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 6,
      name: "Electric Bridge",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 2, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 2, rotation: 270 },
        { row: 2, col: 4, rotation: 0 },
        { row: 4, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 14, twoStars: 20 },
      rewardCoins: 35,
      description: "Cross the center bridge to reach top, right, and bottom bulbs.",
    }),

    // Level 7 — Power Junction (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 7,
      name: "Power Junction",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 0, col: 0, rotation: 90 },
      bulbs: [
        { row: 0, col: 4, rotation: 270 },
        { row: 2, col: 4, rotation: 0 },
        { row: 4, col: 0, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 17, twoStars: 25 },
      rewardCoins: 40,
      description: "Chain two key junctions together without leaving open breaks.",
    }),

    // Level 8 — Circuit Maze (Hard, 6x6, 3 Bulbs)
    defineLevel({
      id: 8,
      name: "Circuit Maze",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 5, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 270 },
        { row: 2, col: 5, rotation: 0 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 25, twoStars: 34 },
      rewardCoins: 45,
      description: "Navigate a 6x6 winding grid and avoid decoy loops.",
    }),

    // Level 9 — Dual Power Route (Hard, 6x6, 4 Bulbs)
    defineLevel({
      id: 9,
      name: "Dual Power Route",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 2, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 270 },
        { row: 5, col: 1, rotation: 90 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 26, twoStars: 35 },
      rewardCoins: 50,
      description: "Feed four separate corner circuits across a dense 6x6 board.",
    }),

    // Level 10 — Master Circuit (Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 10,
      name: "Master Circuit",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 0 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 44, twoStars: 58 },
      rewardCoins: 75,
      description: "Energize all four outer corners from the 7x7 core reactor.",
    }),

    // Level 11 — Neon Path (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 11,
      name: "Neon Path",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 0, col: 2, rotation: 90 },
      bulbs: [
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 4, rotation: 0 },
        { row: 4, col: 2, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 16, twoStars: 23 },
      rewardCoins: 35,
      description: "Channel current left, right, and downward along twin neon bends.",
    }),

    // Level 12 — Circuit Runner (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 12,
      name: "Circuit Runner",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 4, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 4, rotation: 0 },
        { row: 3, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 26, twoStars: 36 },
      rewardCoins: 35,
      description: "Race voltage upward from the bottom corner through linked relays.",
    }),

    // Level 13 — Power Lines (Normal, 5x5, 3 Bulbs)
    defineLevel({
      id: 13,
      name: "Power Lines",
      difficulty: "Normal",
      gridSize: { rows: 5, cols: 5 },
      battery: { row: 2, col: 4, rotation: 180 },
      bulbs: [
        { row: 0, col: 1, rotation: 270 },
        { row: 2, col: 0, rotation: 180 },
        { row: 4, col: 3, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 16, twoStars: 23 },
      rewardCoins: 40,
      description: "Cross the central hub from the east core to energize three lines.",
    }),

    // Level 14 — Twin Sparks (Normal, 6x6, 2 Bulbs)
    defineLevel({
      id: 14,
      name: "Twin Sparks",
      difficulty: "Normal",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 0, rotation: 90 },
      bulbs: [
        { row: 0, col: 5, rotation: 0 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 22, twoStars: 31 },
      rewardCoins: 40,
      description: "Send twin high-voltage paths across upper and lower corridors.",
    }),

    // Level 15 — Voltage Shift (Normal, 6x6, 3 Bulbs)
    defineLevel({
      id: 15,
      name: "Voltage Shift",
      difficulty: "Normal",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 5, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 2, rotation: 270 },
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 20, twoStars: 28 },
      rewardCoins: 45,
      description: "Shift current around an offset loop before splitting three ways.",
    }),

    // Level 16 — Hidden Current (Hard, 6x6, 3 Bulbs)
    defineLevel({
      id: 16,
      name: "Hidden Current",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 3, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 0 },
        { row: 5, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 22, twoStars: 31 },
      rewardCoins: 45,
      description: "Thread past a decoy cross hub to feed three corner terminals.",
    }),

    // Level 17 — Electric Maze (Hard, 6x6, 3 Bulbs)
    defineLevel({
      id: 17,
      name: "Electric Maze",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 5, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 270 },
        { row: 5, col: 0, rotation: 180 },
        { row: 5, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 28, twoStars: 38 },
      rewardCoins: 50,
      description: "Trace tight switchbacks across a labyrinthine 6x6 board.",
    }),

    // Level 18 — Triple Junction (Hard, 6x6, 3 Bulbs)
    defineLevel({
      id: 18,
      name: "Triple Junction",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 2, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 2, col: 5, rotation: 0 },
        { row: 5, col: 3, rotation: 90 },
      ],
      wires: [
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 26, twoStars: 36 },
      rewardCoins: 50,
      description: "Synchronize multiple T-junctions around an energized cross core.",
    }),

    // Level 19 — Energy Bridge (Hard, 6x6, 4 Bulbs)
    defineLevel({
      id: 19,
      name: "Energy Bridge",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 3, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 270 },
        { row: 5, col: 0, rotation: 90 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 32, twoStars: 43 },
      rewardCoins: 55,
      description: "Power all four outer towers across a central suspended bus.",
    }),

    // Level 20 — Lightning Route (Hard, 6x6, 4 Bulbs)
    defineLevel({
      id: 20,
      name: "Lightning Route",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 5, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 1, rotation: 270 },
        { row: 0, col: 5, rotation: 270 },
        { row: 3, col: 5, rotation: 90 },
        { row: 5, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 29, twoStars: 39 },
      rewardCoins: 55,
      description: "Strike diagonally up the grid to ignite four staggered nodes.",
    }),

    // Level 21 — Power Network (Hard, 6x6, 4 Bulbs)
    defineLevel({
      id: 21,
      name: "Power Network",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 2, col: 2, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 270 },
        { row: 5, col: 0, rotation: 90 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 28, twoStars: 38 },
      rewardCoins: 60,
      description: "Expand a spiral distribution grid outward from an inner generator.",
    }),

    // Level 22 — Crystal Circuit (Hard, 6x6, 4 Bulbs)
    defineLevel({
      id: 22,
      name: "Crystal Circuit",
      difficulty: "Hard",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 2, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 180 },
        { row: 2, col: 5, rotation: 0 },
        { row: 5, col: 1, rotation: 90 },
        { row: 5, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 26, twoStars: 36 },
      rewardCoins: 60,
      description: "Lock together a faceted crystal matrix to light four perimeter bulbs.",
    }),

    // Level 23 — Magnetic Flow (Hard, 7x7, 3 Bulbs)
    defineLevel({
      id: 23,
      name: "Magnetic Flow",
      difficulty: "Hard",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 3, col: 6, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 38, twoStars: 50 },
      rewardCoins: 65,
      description: "Guide wide magnetic arcs from west to east across a 7x7 field.",
    }),

    // Level 24 — Dark Current (Hard, 7x7, 4 Bulbs)
    defineLevel({
      id: 24,
      name: "Dark Current",
      difficulty: "Hard",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 270 },
        { row: 3, col: 0, rotation: 180 },
        { row: 4, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 34, twoStars: 46 },
      rewardCoins: 65,
      description: "Wake shadowed outer lines via twin climbing ladder circuits.",
    }),

    // Level 25 — Neon Storm (Hard, 7x7, 4 Bulbs)
    defineLevel({
      id: 25,
      name: "Neon Storm",
      difficulty: "Hard",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 3, rotation: 90 },
      bulbs: [
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 6, rotation: 0 },
        { row: 6, col: 1, rotation: 90 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 30, twoStars: 40 },
      rewardCoins: 70,
      description: "Split a lightning storm symmetrically down four stepped channels.",
    }),

    // Level 26 — Quantum Circuit (Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 26,
      name: "Quantum Circuit",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 6, rotation: 180 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 4, rotation: 180 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 38, twoStars: 50 },
      rewardCoins: 75,
      description: "Route quantum energy from the east node into four folded quadrants.",
    }),

    // Level 27 — Voltage Master (Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 27,
      name: "Voltage Master",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 3, col: 3, rotation: 90 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 38, twoStars: 50 },
      rewardCoins: 80,
      description: "Lock inner heart and outer corner relays without stray breaks.",
    }),

    // Level 28 — Infinite Path (Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 28,
      name: "Infinite Path",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 270 },
        { row: 3, col: 0, rotation: 180 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 41, twoStars: 54 },
      rewardCoins: 85,
      description: "Branch five outward conduits from an energized figure-eight hub.",
    }),

    // Level 29 — Ultimate Connection (Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 29,
      name: "Ultimate Connection",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 1, rotation: 270 },
        { row: 0, col: 5, rotation: 0 },
        { row: 3, col: 6, rotation: 90 },
        { row: 6, col: 3, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 40, twoStars: 54 },
      rewardCoins: 90,
      description: "Climb from the lower-left reactor to energize all five beacons.",
    }),

    // Level 30 — LIGHT MASTER (Expert Finale, 7x7, 6 Bulbs)
    defineLevel({
      id: 30,
      name: "LIGHT MASTER",
      difficulty: "Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 0 },
        { row: 3, col: 0, rotation: 270 },
        { row: 3, col: 6, rotation: 270 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 46, twoStars: 62 },
      rewardCoins: 150,
      description: "Master finale: energize all six peripheral lights from the central core!",
    }),

    // Level 31 — Electric Horizon (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 31,
      name: "Electric Horizon",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 3, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 180 },
        { row: 0, col: 5, rotation: 0 },
        { row: 5, col: 2, rotation: 180 },
        { row: 5, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 24, twoStars: 32 },
      rewardCoins: 80,
      description: "Sweep voltage across the 6x6 horizon to power four outer relays.",
    }),

    // Level 32 — Neon Labyrinth (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 32,
      name: "Neon Labyrinth",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 5, rotation: 90 },
      bulbs: [
        { row: 2, col: 1, rotation: 0 },
        { row: 3, col: 3, rotation: 270 },
        { row: 3, col: 5, rotation: 0 },
        { row: 4, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 28, twoStars: 36 },
      rewardCoins: 80,
      description: "Wind around nested dead-ends inside a tight neon labyrinth.",
    }),

    // Level 33 — Voltage Rush (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 33,
      name: "Voltage Rush",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 5, col: 2, rotation: 0 },
      bulbs: [
        { row: 1, col: 1, rotation: 270 },
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 3, rotation: 90 },
        { row: 5, col: 0, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 4, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 24, twoStars: 32 },
      rewardCoins: 85,
      description: "Surge upward from the lower bus into four staggered cells.",
    }),

    // Level 34 — Power Cascade (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 34,
      name: "Power Cascade",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 2, rotation: 0 },
      bulbs: [
        { row: 1, col: 5, rotation: 90 },
        { row: 2, col: 0, rotation: 90 },
        { row: 2, col: 4, rotation: 0 },
        { row: 4, col: 5, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 0, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 31, twoStars: 40 },
      rewardCoins: 85,
      description: "Cascade stepped power branches from top to bottom.",
    }),

    // Level 35 — Crystal Pathway (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 35,
      name: "Crystal Pathway",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 2, col: 5, rotation: 90 },
      bulbs: [
        { row: 0, col: 5, rotation: 0 },
        { row: 1, col: 0, rotation: 270 },
        { row: 3, col: 0, rotation: 270 },
        { row: 4, col: 1, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 0, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 2, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 34, twoStars: 44 },
      rewardCoins: 90,
      description: "Align interlocking crystal bends across four separate sectors.",
    }),

    // Level 36 — Circuit Overload (Advanced Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 36,
      name: "Circuit Overload",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 0, rotation: 0 },
      bulbs: [
        { row: 1, col: 3, rotation: 90 },
        { row: 5, col: 3, rotation: 0 },
        { row: 5, col: 6, rotation: 90 },
        { row: 6, col: 0, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 29, twoStars: 37 },
      rewardCoins: 90,
      description: "Balance high-voltage load from the northwest reactor across 7x7.",
    }),

    // Level 37 — Thunder Junction (Advanced Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 37,
      name: "Thunder Junction",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 6, rotation: 180 },
      bulbs: [
        { row: 2, col: 0, rotation: 90 },
        { row: 2, col: 3, rotation: 180 },
        { row: 5, col: 4, rotation: 90 },
        { row: 6, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 32, twoStars: 41 },
      rewardCoins: 95,
      description: "Link multi-way thunder junctions without leaving open ends.",
    }),

    // Level 38 — Hidden Voltage (Advanced Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 38,
      name: "Hidden Voltage",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 3, rotation: 270 },
        { row: 4, col: 2, rotation: 270 },
        { row: 5, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 29, twoStars: 37 },
      rewardCoins: 95,
      description: "Uncover hidden twin feeders branching from the south reactor.",
    }),

    // Level 39 — Energy Matrix (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 39,
      name: "Energy Matrix",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 1, rotation: 0 },
      bulbs: [
        { row: 0, col: 5, rotation: 270 },
        { row: 2, col: 0, rotation: 90 },
        { row: 3, col: 5, rotation: 90 },
        { row: 4, col: 3, rotation: 270 },
        { row: 6, col: 0, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 51, twoStars: 67 },
      rewardCoins: 100,
      description: "Synchronize a five-bulb matrix from an off-center core.",
    }),

    // Level 40 — Dark Network (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 40,
      name: "Dark Network",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 5, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 90 },
        { row: 1, col: 5, rotation: 0 },
        { row: 4, col: 0, rotation: 180 },
        { row: 6, col: 1, rotation: 180 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 31, twoStars: 40 },
      rewardCoins: 100,
      description: "Illuminate five darkened perimeter terminals across the board.",
    }),

    // Level 41 — Quantum Path (Difficult Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 41,
      name: "Quantum Path",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 2, col: 2, rotation: 90 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 2, col: 0, rotation: 90 },
        { row: 5, col: 0, rotation: 180 },
        { row: 5, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 38, twoStars: 50 },
      rewardCoins: 105,
      description: "Split quantum current radially through dense 6x6 switchbacks.",
    }),

    // Level 42 — Magnetic Storm (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 42,
      name: "Magnetic Storm",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 3, rotation: 180 },
      bulbs: [
        { row: 2, col: 0, rotation: 90 },
        { row: 3, col: 5, rotation: 180 },
        { row: 4, col: 4, rotation: 0 },
        { row: 5, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 1, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 30, twoStars: 39 },
      rewardCoins: 105,
      description: "Tame five storm lines crisscrossing a high-density 7x7 grid.",
    }),

    // Level 43 — Infinite Current (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 43,
      name: "Infinite Current",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 0, rotation: 270 },
      bulbs: [
        { row: 1, col: 2, rotation: 90 },
        { row: 4, col: 4, rotation: 180 },
        { row: 5, col: 1, rotation: 90 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 32, twoStars: 42 },
      rewardCoins: 110,
      description: "Route endless loops and branches to five distributed nodes.",
    }),

    // Level 44 — Electric Symphony (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 44,
      name: "Electric Symphony",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 1, col: 6, rotation: 0 },
        { row: 3, col: 0, rotation: 90 },
        { row: 6, col: 3, rotation: 180 },
        { row: 6, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 6, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 35, twoStars: 46 },
      rewardCoins: 110,
      description: "Harmonize five radiating circuits from the central dynamo.",
    }),

    // Level 45 — Plasma Route (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 45,
      name: "Plasma Route",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 180 },
        { row: 1, col: 0, rotation: 180 },
        { row: 2, col: 4, rotation: 90 },
        { row: 4, col: 5, rotation: 180 },
        { row: 6, col: 3, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 26, twoStars: 34 },
      rewardCoins: 115,
      description: "Channel plasma streams around decoy crossroads across 7x7.",
    }),

    // Level 46 — Cyber Circuit (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 46,
      name: "Cyber Circuit",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 6, rotation: 180 },
      bulbs: [
        { row: 1, col: 4, rotation: 90 },
        { row: 3, col: 0, rotation: 90 },
        { row: 5, col: 2, rotation: 180 },
        { row: 5, col: 6, rotation: 0 },
        { row: 6, col: 1, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 6, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 32, twoStars: 42 },
      rewardCoins: 115,
      description: "Navigate cybernetic relays from the northeast battery.",
    }),

    // Level 47 — Lightning Matrix (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 47,
      name: "Lightning Matrix",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 2, rotation: 90 },
      bulbs: [
        { row: 1, col: 2, rotation: 90 },
        { row: 1, col: 5, rotation: 270 },
        { row: 2, col: 0, rotation: 90 },
        { row: 3, col: 4, rotation: 270 },
        { row: 5, col: 0, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 0, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 2, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 44, twoStars: 58 },
      rewardCoins: 120,
      description: "Snap asymmetric junctions into alignment under tight move limits.",
    }),

    // Level 48 — Voltage Labyrinth (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 48,
      name: "Voltage Labyrinth",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 5, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 6, rotation: 0 },
        { row: 2, col: 0, rotation: 270 },
        { row: 3, col: 1, rotation: 0 },
        { row: 5, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 40, twoStars: 53 },
      rewardCoins: 120,
      description: "Solve a braided 7x7 labyrinth with intersecting cross hubs.",
    }),

    // Level 49 — Power Infinity (Difficult Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 49,
      name: "Power Infinity",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 6, rotation: 180 },
      bulbs: [
        { row: 3, col: 1, rotation: 270 },
        { row: 3, col: 3, rotation: 270 },
        { row: 4, col: 2, rotation: 0 },
        { row: 4, col: 5, rotation: 90 },
        { row: 6, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 3, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 31, twoStars: 40 },
      rewardCoins: 125,
      description: "Expand power back across the full board from the southeast corner.",
    }),

    // Level 50 — Neon Overdrive (Difficult Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 50,
      name: "Neon Overdrive",
      difficulty: "Expert",
      tier: "Difficult Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 2, rotation: 0 },
        { row: 0, col: 6, rotation: 270 },
        { row: 2, col: 4, rotation: 90 },
        { row: 3, col: 3, rotation: 180 },
        { row: 4, col: 4, rotation: 90 },
        { row: 5, col: 0, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 50, twoStars: 66 },
      rewardCoins: 130,
      description: "Drive six neon lights simultaneously at peak overdrive load.",
    }),

    // Level 51 — Ultimate Grid (Master Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 51,
      name: "Ultimate Grid",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 2, rotation: 0 },
        { row: 1, col: 0, rotation: 270 },
        { row: 2, col: 6, rotation: 90 },
        { row: 4, col: 5, rotation: 180 },
        { row: 5, col: 0, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 1, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 47, twoStars: 62 },
      rewardCoins: 135,
      description: "Master a tightly packed 7x7 power lattice with decoy loops.",
    }),

    // Level 52 — Electric Dimension (Master Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 52,
      name: "Electric Dimension",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 1, rotation: 90 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 1, col: 6, rotation: 0 },
        { row: 2, col: 5, rotation: 270 },
        { row: 5, col: 1, rotation: 180 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 5, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 34, twoStars: 45 },
      rewardCoins: 135,
      description: "Bridge multi-tiered sub-circuits across seven columns.",
    }),

    // Level 53 — Quantum Network (Master Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 53,
      name: "Quantum Network",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 1, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 2, col: 1, rotation: 270 },
        { row: 2, col: 3, rotation: 270 },
        { row: 5, col: 4, rotation: 90 },
        { row: 6, col: 0, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 5, type: "straight", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 40, twoStars: 53 },
      rewardCoins: 140,
      description: "Connect deep corner spurs across an intricate quantum web.",
    }),

    // Level 54 — Thunder Maze (Master Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 54,
      name: "Thunder Maze",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 2, rotation: 180 },
        { row: 3, col: 0, rotation: 270 },
        { row: 4, col: 1, rotation: 270 },
        { row: 4, col: 5, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 50, twoStars: 66 },
      rewardCoins: 140,
      description: "Weave past dead-end decoys to ignite five storm beacons.",
    }),

    // Level 55 — Hyper Circuit (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 55,
      name: "Hyper Circuit",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 6, rotation: 90 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 1, rotation: 0 },
        { row: 1, col: 5, rotation: 0 },
        { row: 2, col: 3, rotation: 90 },
        { row: 4, col: 0, rotation: 90 },
        { row: 5, col: 1, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 5, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 33, twoStars: 44 },
      rewardCoins: 145,
      description: "Power six terminals across interwoven T-junctions and crosses.",
    }),

    // Level 56 — Plasma Junction (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 56,
      name: "Plasma Junction",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 5, rotation: 270 },
        { row: 1, col: 4, rotation: 0 },
        { row: 1, col: 6, rotation: 270 },
        { row: 3, col: 1, rotation: 180 },
        { row: 3, col: 5, rotation: 0 },
        { row: 4, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 5, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 41, twoStars: 54 },
      rewardCoins: 145,
      description: "Balance six plasma feeders around twin central cross hubs.",
    }),

    // Level 57 — Master Voltage (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 57,
      name: "Master Voltage",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 4, rotation: 180 },
      bulbs: [
        { row: 0, col: 5, rotation: 270 },
        { row: 3, col: 6, rotation: 0 },
        { row: 4, col: 2, rotation: 90 },
        { row: 4, col: 5, rotation: 90 },
        { row: 5, col: 6, rotation: 0 },
        { row: 6, col: 2, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 31, twoStars: 41 },
      rewardCoins: 150,
      description: "Align every high-voltage spine and spur within Master limits.",
    }),

    // Level 58 — Infinity Network (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 58,
      name: "Infinity Network",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 4, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 2, col: 2, rotation: 180 },
        { row: 3, col: 0, rotation: 270 },
        { row: 4, col: 3, rotation: 90 },
        { row: 5, col: 2, rotation: 90 },
        { row: 6, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 33, twoStars: 44 },
      rewardCoins: 155,
      description: "Energize six perimeter and core beacons across a dense net.",
    }),

    // Level 59 — Final Energy (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 59,
      name: "Final Energy",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 3, rotation: 0 },
      bulbs: [
        { row: 1, col: 5, rotation: 0 },
        { row: 2, col: 4, rotation: 90 },
        { row: 3, col: 1, rotation: 0 },
        { row: 4, col: 5, rotation: 180 },
        { row: 5, col: 0, rotation: 180 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 1, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 39, twoStars: 52 },
      rewardCoins: 165,
      description: "Penultimate master grid demanding full-board precision.",
    }),

    // Level 60 — LEGEND OF LIGHT (Master Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 60,
      name: "LEGEND OF LIGHT",
      difficulty: "Expert",
      tier: "Master Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 2, rotation: 180 },
        { row: 0, col: 4, rotation: 180 },
        { row: 4, col: 1, rotation: 180 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 1, rotation: 0 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 42, twoStars: 56 },
      rewardCoins: 250,
      description: "Grand finale: unite all six beacons across the ultimate circuit!",
    }),

    // Level 61 — Solar Circuit (Advanced Expert, 6x6, 4 Bulbs)
    defineLevel({
      id: 61,
      name: "Solar Circuit",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 0, rotation: 90 },
      bulbs: [
        { row: 1, col: 4, rotation: 90 },
        { row: 2, col: 0, rotation: 90 },
        { row: 3, col: 0, rotation: 270 },
        { row: 3, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 34, twoStars: 45 },
      rewardCoins: 170,
      description: "Channel solar-grade current across four distant nodes.",
    }),

    // Level 62 — Electric Frontier (Advanced Expert, 6x6, 5 Bulbs)
    defineLevel({
      id: 62,
      name: "Electric Frontier",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 4, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 2, rotation: 0 },
        { row: 1, col: 3, rotation: 0 },
        { row: 3, col: 3, rotation: 0 },
        { row: 4, col: 0, rotation: 270 },
        { row: 4, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 39, twoStars: 51 },
      rewardCoins: 170,
      description: "Crossed conduits unlock outer-edge circuit frontiers.",
    }),

    // Level 63 — Neon Dimension (Advanced Expert, 6x6, 5 Bulbs)
    defineLevel({
      id: 63,
      name: "Neon Dimension",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 1, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 3, col: 2, rotation: 0 },
        { row: 3, col: 3, rotation: 180 },
        { row: 4, col: 0, rotation: 270 },
        { row: 4, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 34, twoStars: 45 },
      rewardCoins: 175,
      description: "Split high-density neon trunks toward five beacons.",
    }),

    // Level 64 — Voltage Kingdom (Advanced Expert, 6x6, 5 Bulbs)
    defineLevel({
      id: 64,
      name: "Voltage Kingdom",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 1, col: 5, rotation: 270 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 1, col: 0, rotation: 90 },
        { row: 1, col: 2, rotation: 180 },
        { row: 3, col: 0, rotation: 270 },
        { row: 3, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 36, twoStars: 48 },
      rewardCoins: 175,
      description: "Navigate tight 6x6 switchbacks to crown five lights.",
    }),

    // Level 65 — Crystal Voltage (Advanced Expert, 6x6, 5 Bulbs)
    defineLevel({
      id: 65,
      name: "Crystal Voltage",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 1, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 3, rotation: 0 },
        { row: 2, col: 1, rotation: 0 },
        { row: 3, col: 2, rotation: 180 },
        { row: 5, col: 2, rotation: 180 },
        { row: 5, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 36, twoStars: 48 },
      rewardCoins: 180,
      description: "Align crystalline T-junctions across crowded corridors.",
    }),

    // Level 66 — Power Labyrinth (Advanced Expert, 7x7, 4 Bulbs)
    defineLevel({
      id: 66,
      name: "Power Labyrinth",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 4, rotation: 90 },
      bulbs: [
        { row: 2, col: 0, rotation: 270 },
        { row: 3, col: 5, rotation: 90 },
        { row: 4, col: 3, rotation: 0 },
        { row: 4, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 45, twoStars: 59 },
      rewardCoins: 180,
      description: "Trace long winding arteries through a 7x7 labyrinth.",
    }),

    // Level 67 — Thunder Network (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 67,
      name: "Thunder Network",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 3, rotation: 180 },
        { row: 1, col: 3, rotation: 0 },
        { row: 1, col: 4, rotation: 270 },
        { row: 2, col: 6, rotation: 270 },
        { row: 3, col: 0, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 41, twoStars: 54 },
      rewardCoins: 185,
      description: "Balance thunderous voltage through a central cross hub.",
    }),

    // Level 68 — Quantum Sparks (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 68,
      name: "Quantum Sparks",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 5, rotation: 90 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 5, rotation: 180 },
        { row: 2, col: 0, rotation: 270 },
        { row: 2, col: 3, rotation: 0 },
        { row: 3, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 43, twoStars: 57 },
      rewardCoins: 185,
      description: "Feed five quantum sparks along opposing branches.",
    }),

    // Level 69 — Energy Frontier (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 69,
      name: "Energy Frontier",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 4, rotation: 90 },
      bulbs: [
        { row: 1, col: 5, rotation: 270 },
        { row: 2, col: 0, rotation: 90 },
        { row: 4, col: 5, rotation: 90 },
        { row: 5, col: 1, rotation: 270 },
        { row: 6, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 44, twoStars: 58 },
      rewardCoins: 190,
      description: "Explore deep grid corners while maintaining unbroken current.",
    }),

    // Level 70 — Cyber Voltage (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 70,
      name: "Cyber Voltage",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 4, rotation: 180 },
      bulbs: [
        { row: 0, col: 2, rotation: 180 },
        { row: 3, col: 3, rotation: 0 },
        { row: 3, col: 5, rotation: 270 },
        { row: 5, col: 3, rotation: 0 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 190,
      description: "Synchronize cybernetic relays across five circuit branches.",
    }),

    // Level 71 — Infinite Sparks (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 71,
      name: "Infinite Sparks",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 2, rotation: 90 },
      bulbs: [
        { row: 0, col: 1, rotation: 0 },
        { row: 0, col: 6, rotation: 270 },
        { row: 4, col: 2, rotation: 90 },
        { row: 4, col: 3, rotation: 180 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 50, twoStars: 66 },
      rewardCoins: 195,
      description: "Thread twin forks past empty gaps to spark every node.",
    }),

    // Level 72 — Plasma Network (Advanced Expert, 7x7, 5 Bulbs)
    defineLevel({
      id: 72,
      name: "Plasma Network",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 4, rotation: 0 },
      bulbs: [
        { row: 1, col: 1, rotation: 0 },
        { row: 1, col: 5, rotation: 270 },
        { row: 3, col: 0, rotation: 180 },
        { row: 3, col: 3, rotation: 0 },
        { row: 4, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 50, twoStars: 66 },
      rewardCoins: 195,
      description: "Contain dense plasma loops within an exact routing tree.",
    }),

    // Level 73 — Electric Universe (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 73,
      name: "Electric Universe",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 4, rotation: 90 },
      bulbs: [
        { row: 1, col: 4, rotation: 180 },
        { row: 3, col: 1, rotation: 90 },
        { row: 3, col: 3, rotation: 180 },
        { row: 3, col: 5, rotation: 0 },
        { row: 5, col: 0, rotation: 90 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 48, twoStars: 63 },
      rewardCoins: 200,
      description: "Link six stellar bulbs around a four-way nexus.",
    }),

    // Level 74 — Magnetic Kingdom (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 74,
      name: "Magnetic Kingdom",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 5, rotation: 270 },
      bulbs: [
        { row: 1, col: 3, rotation: 270 },
        { row: 2, col: 1, rotation: 270 },
        { row: 2, col: 6, rotation: 90 },
        { row: 3, col: 4, rotation: 180 },
        { row: 5, col: 3, rotation: 90 },
        { row: 5, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 200,
      description: "Master asymmetrical magnetic turns across six terminals.",
    }),

    // Level 75 — Neon Galaxy (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 75,
      name: "Neon Galaxy",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 4, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 4, rotation: 270 },
        { row: 1, col: 6, rotation: 90 },
        { row: 2, col: 2, rotation: 90 },
        { row: 5, col: 2, rotation: 0 },
        { row: 5, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 64, twoStars: 84 },
      rewardCoins: 205,
      description: "Illuminate six galactic beacons from an off-center core.",
    }),

    // Level 76 — Power Dimension (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 76,
      name: "Power Dimension",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 0, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 180 },
        { row: 3, col: 1, rotation: 90 },
        { row: 3, col: 5, rotation: 270 },
        { row: 3, col: 6, rotation: 90 },
        { row: 4, col: 2, rotation: 270 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 205,
      description: "Divide surging power across nested parallel sub-grids.",
    }),

    // Level 77 — Lightning Universe (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 77,
      name: "Lightning Universe",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 1, rotation: 270 },
      bulbs: [
        { row: 0, col: 2, rotation: 0 },
        { row: 2, col: 2, rotation: 0 },
        { row: 3, col: 3, rotation: 90 },
        { row: 4, col: 6, rotation: 90 },
        { row: 5, col: 2, rotation: 0 },
        { row: 6, col: 0, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 57, twoStars: 75 },
      rewardCoins: 210,
      description: "Chain crisp lightning bends to satisfy six distant bulbs.",
    }),

    // Level 78 — Quantum Storm (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 78,
      name: "Quantum Storm",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 0, rotation: 270 },
      bulbs: [
        { row: 1, col: 3, rotation: 0 },
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 5, rotation: 180 },
        { row: 3, col: 4, rotation: 90 },
        { row: 5, col: 5, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 210,
      description: "Tame swirling corners inside a dense quantum storm.",
    }),

    // Level 79 — Hyper Voltage (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 79,
      name: "Hyper Voltage",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 2, rotation: 180 },
        { row: 3, col: 4, rotation: 180 },
        { row: 4, col: 1, rotation: 270 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 58, twoStars: 77 },
      rewardCoins: 215,
      description: "Route high-speed power lines across the full 7x7 board.",
    }),

    // Level 80 — Electric Empire (Advanced Expert, 7x7, 6 Bulbs)
    defineLevel({
      id: 80,
      name: "Electric Empire",
      difficulty: "Expert",
      tier: "Advanced Expert",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 6, rotation: 0 },
        { row: 4, col: 3, rotation: 0 },
        { row: 4, col: 6, rotation: 270 },
        { row: 6, col: 3, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 65, twoStars: 86 },
      rewardCoins: 225,
      description: "Complete the Expert tier by powering a six-bulb empire.",
    }),

    // Level 81 — Grand Circuit (Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 81,
      name: "Grand Circuit",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 3, rotation: 90 },
      bulbs: [
        { row: 3, col: 0, rotation: 90 },
        { row: 3, col: 1, rotation: 90 },
        { row: 3, col: 2, rotation: 270 },
        { row: 5, col: 2, rotation: 270 },
        { row: 6, col: 1, rotation: 180 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 56, twoStars: 74 },
      rewardCoins: 235,
      description: "Welcome to Grandmaster: intricate multi-branch architecture.",
    }),

    // Level 82 — Infinity Maze (Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 82,
      name: "Infinity Maze",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 1, rotation: 0 },
        { row: 1, col: 3, rotation: 90 },
        { row: 1, col: 6, rotation: 90 },
        { row: 4, col: 2, rotation: 90 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 57, twoStars: 75 },
      rewardCoins: 240,
      description: "Avoid false dead ends in a deeply folded infinity maze.",
    }),

    // Level 83 — Plasma Dimension (Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 83,
      name: "Plasma Dimension",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 2, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 1, rotation: 0 },
        { row: 2, col: 4, rotation: 90 },
        { row: 2, col: 6, rotation: 0 },
        { row: 4, col: 1, rotation: 270 },
        { row: 5, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 3, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 54, twoStars: 71 },
      rewardCoins: 240,
      description: "Cross-wired plasma relays feed six isolated cells.",
    }),

    // Level 84 — Thunder Empire (Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 84,
      name: "Thunder Empire",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 1, rotation: 180 },
      bulbs: [
        { row: 1, col: 4, rotation: 270 },
        { row: 2, col: 6, rotation: 0 },
        { row: 3, col: 2, rotation: 0 },
        { row: 4, col: 0, rotation: 270 },
        { row: 4, col: 1, rotation: 90 },
        { row: 5, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 58, twoStars: 77 },
      rewardCoins: 245,
      description: "Command five T-junctions to reach every imperial lamp.",
    }),

    // Level 85 — Ultimate Voltage (Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 85,
      name: "Ultimate Voltage",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 3, rotation: 0 },
        { row: 1, col: 5, rotation: 0 },
        { row: 4, col: 2, rotation: 270 },
        { row: 4, col: 3, rotation: 90 },
        { row: 5, col: 6, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 47, twoStars: 62 },
      rewardCoins: 245,
      description: "Precision alignment across an ultra-dense circuit web.",
    }),

    // Level 86 — Quantum Labyrinth (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 86,
      name: "Quantum Labyrinth",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 5, rotation: 0 },
      bulbs: [
        { row: 1, col: 4, rotation: 90 },
        { row: 1, col: 5, rotation: 270 },
        { row: 1, col: 6, rotation: 90 },
        { row: 2, col: 0, rotation: 90 },
        { row: 2, col: 4, rotation: 180 },
        { row: 3, col: 3, rotation: 0 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 56, twoStars: 74 },
      rewardCoins: 250,
      description: "Seven quantum endpoints hidden inside a tangled grid.",
    }),

    // Level 87 — Electric Galaxy (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 87,
      name: "Electric Galaxy",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 0, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 2, rotation: 0 },
        { row: 1, col: 4, rotation: 180 },
        { row: 1, col: 6, rotation: 90 },
        { row: 3, col: 1, rotation: 270 },
        { row: 4, col: 2, rotation: 0 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 65, twoStars: 86 },
      rewardCoins: 255,
      description: "Six junctions spiral outward to ignite seven stars.",
    }),

    // Level 88 — Neon Universe (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 88,
      name: "Neon Universe",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 4, rotation: 90 },
      bulbs: [
        { row: 2, col: 2, rotation: 270 },
        { row: 3, col: 1, rotation: 90 },
        { row: 3, col: 5, rotation: 270 },
        { row: 4, col: 6, rotation: 0 },
        { row: 5, col: 1, rotation: 90 },
        { row: 6, col: 2, rotation: 0 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 53, twoStars: 70 },
      rewardCoins: 260,
      description: "Multi-forked neon rays span every quadrant of the board.",
    }),

    // Level 89 — Power Infinity II (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 89,
      name: "Power Infinity II",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 6, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 3, rotation: 270 },
        { row: 1, col: 6, rotation: 270 },
        { row: 2, col: 1, rotation: 0 },
        { row: 3, col: 5, rotation: 0 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 56, twoStars: 74 },
      rewardCoins: 265,
      description: "No wasted cells: route seven bulbs under strict move limits.",
    }),

    // Level 90 — Master of Circuits (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 90,
      name: "Master of Circuits",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 5, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 2, col: 4, rotation: 90 },
        { row: 3, col: 0, rotation: 180 },
        { row: 3, col: 2, rotation: 180 },
        { row: 4, col: 0, rotation: 180 },
        { row: 5, col: 4, rotation: 270 },
        { row: 6, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 49, twoStars: 65 },
      rewardCoins: 275,
      description: "Prove true mastery across a seven-beacon Grandmaster web.",
    }),

    // Level 91 — Cosmic Current (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 91,
      name: "Cosmic Current",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 3, rotation: 90 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 3, col: 6, rotation: 90 },
        { row: 4, col: 4, rotation: 0 },
        { row: 5, col: 2, rotation: 90 },
        { row: 5, col: 3, rotation: 90 },
        { row: 6, col: 4, rotation: 90 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 60, twoStars: 79 },
      rewardCoins: 280,
      description: "Ultimate tier: cosmic currents split through twin nexuses.",
    }),

    // Level 92 — Dark Energy Matrix (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 92,
      name: "Dark Energy Matrix",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 5, rotation: 90 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 1, rotation: 90 },
        { row: 1, col: 2, rotation: 270 },
        { row: 4, col: 5, rotation: 0 },
        { row: 4, col: 6, rotation: 90 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 4, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 56, twoStars: 74 },
      rewardCoins: 285,
      description: "Decode dark-sector relays with surgical rotation control.",
    }),

    // Level 93 — Supernova Circuit (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 93,
      name: "Supernova Circuit",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 5, rotation: 180 },
      bulbs: [
        { row: 1, col: 1, rotation: 0 },
        { row: 2, col: 0, rotation: 270 },
        { row: 2, col: 3, rotation: 270 },
        { row: 2, col: 4, rotation: 90 },
        { row: 4, col: 1, rotation: 270 },
        { row: 4, col: 6, rotation: 90 },
        { row: 6, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 4, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "tee", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 57, twoStars: 75 },
      rewardCoins: 290,
      description: "Radiate burst energy outward to seven peripheral bulbs.",
    }),

    // Level 94 — Hyper Network (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 94,
      name: "Hyper Network",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 6, rotation: 270 },
      bulbs: [
        { row: 1, col: 1, rotation: 180 },
        { row: 2, col: 1, rotation: 0 },
        { row: 3, col: 5, rotation: 270 },
        { row: 3, col: 6, rotation: 270 },
        { row: 5, col: 1, rotation: 0 },
        { row: 5, col: 5, rotation: 90 },
        { row: 6, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 50, twoStars: 66 },
      rewardCoins: 295,
      description: "Interlocking T-hubs drive high-load hyper channels.",
    }),

    // Level 95 — Eternal Voltage (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 95,
      name: "Eternal Voltage",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 0, rotation: 90 },
      bulbs: [
        { row: 1, col: 2, rotation: 270 },
        { row: 2, col: 5, rotation: 180 },
        { row: 3, col: 3, rotation: 270 },
        { row: 3, col: 5, rotation: 270 },
        { row: 4, col: 1, rotation: 90 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 300,
      description: "Sustain continuous flow through endless corner loops.",
    }),

    // Level 96 — Quantum Infinity (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 96,
      name: "Quantum Infinity",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 1, rotation: 180 },
      bulbs: [
        { row: 1, col: 4, rotation: 0 },
        { row: 2, col: 1, rotation: 180 },
        { row: 2, col: 4, rotation: 0 },
        { row: 2, col: 5, rotation: 180 },
        { row: 3, col: 5, rotation: 0 },
        { row: 5, col: 1, rotation: 90 },
        { row: 5, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 48, twoStars: 63 },
      rewardCoins: 310,
      description: "Seven entangled paths demand flawless phase alignment.",
    }),

    // Level 97 — Ultimate Power Grid (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 97,
      name: "Ultimate Power Grid",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 6, rotation: 90 },
      bulbs: [
        { row: 0, col: 5, rotation: 270 },
        { row: 1, col: 4, rotation: 180 },
        { row: 2, col: 1, rotation: 270 },
        { row: 4, col: 1, rotation: 0 },
        { row: 5, col: 1, rotation: 270 },
        { row: 5, col: 2, rotation: 90 },
        { row: 5, col: 3, rotation: 90 },
      ],
      wires: [
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 47, twoStars: 62 },
      rewardCoins: 320,
      description: "Nearly saturated 7x7 blueprint with zero spare slack.",
    }),

    // Level 98 — Galactic Connection (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 98,
      name: "Galactic Connection",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 3, rotation: 270 },
      bulbs: [
        { row: 2, col: 2, rotation: 0 },
        { row: 2, col: 6, rotation: 90 },
        { row: 3, col: 5, rotation: 90 },
        { row: 3, col: 6, rotation: 270 },
        { row: 5, col: 1, rotation: 0 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 330,
      description: "Bridge seven galactic sectors using six branched forks.",
    }),

    // Level 99 — Final Dimension (Ultimate Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 99,
      name: "Final Dimension",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 0, rotation: 0 },
      bulbs: [
        { row: 1, col: 6, rotation: 270 },
        { row: 2, col: 3, rotation: 90 },
        { row: 3, col: 1, rotation: 0 },
        { row: 3, col: 5, rotation: 90 },
        { row: 4, col: 2, rotation: 90 },
        { row: 4, col: 3, rotation: 180 },
        { row: 5, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 340,
      description: "Penultimate Grandmaster grid before the Century finale.",
    }),

    // Level 100 — CENTURY OF LIGHT (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 100,
      name: "CENTURY OF LIGHT",
      difficulty: "Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 1, rotation: 270 },
      bulbs: [
        { row: 0, col: 5, rotation: 0 },
        { row: 2, col: 3, rotation: 0 },
        { row: 3, col: 2, rotation: 270 },
        { row: 3, col: 4, rotation: 270 },
        { row: 3, col: 5, rotation: 180 },
        { row: 5, col: 1, rotation: 180 },
        { row: 5, col: 3, rotation: 0 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 54, twoStars: 71 },
      rewardCoins: 400,
      description: "Milestone 100: awaken eight radiant beacons across the ultimate grid!",
    }),

    // Level 101 — Solar Dominion (Expert Grandmaster, 6x6, 5 Bulbs)
    defineLevel({
      id: 101,
      name: "Solar Dominion",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 0, col: 4, rotation: 180 },
      bulbs: [
        { row: 2, col: 1, rotation: 90 },
        { row: 3, col: 5, rotation: 90 },
        { row: 4, col: 2, rotation: 180 },
        { row: 4, col: 5, rotation: 0 },
        { row: 5, col: 1, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 32, twoStars: 43 },
      rewardCoins: 410,
      description: "Command five solar relays across a tight high-voltage core.",
    }),

    // Level 102 — Neon Eclipse (Expert Grandmaster, 6x6, 5 Bulbs)
    defineLevel({
      id: 102,
      name: "Neon Eclipse",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 3, col: 2, rotation: 180 },
      bulbs: [
        { row: 1, col: 2, rotation: 0 },
        { row: 1, col: 5, rotation: 0 },
        { row: 2, col: 1, rotation: 0 },
        { row: 2, col: 2, rotation: 180 },
        { row: 5, col: 1, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 48, twoStars: 64 },
      rewardCoins: 415,
      description: "Route current past deceptive bends to break the eclipse.",
    }),

    // Level 103 — Quantum Horizon (Expert Grandmaster, 6x6, 6 Bulbs)
    defineLevel({
      id: 103,
      name: "Quantum Horizon",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 1, col: 1, rotation: 180 },
      bulbs: [
        { row: 0, col: 5, rotation: 270 },
        { row: 2, col: 1, rotation: 180 },
        { row: 3, col: 3, rotation: 90 },
        { row: 4, col: 4, rotation: 90 },
        { row: 5, col: 2, rotation: 0 },
        { row: 5, col: 3, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 45, twoStars: 60 },
      rewardCoins: 420,
      description: "Balance six horizon beacons across parallel branches.",
    }),

    // Level 104 — Electric Crown (Expert Grandmaster, 6x6, 6 Bulbs)
    defineLevel({
      id: 104,
      name: "Electric Crown",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 6, cols: 6 },
      battery: { row: 3, col: 1, rotation: 90 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 2, col: 5, rotation: 0 },
        { row: 3, col: 0, rotation: 90 },
        { row: 3, col: 5, rotation: 270 },
        { row: 4, col: 0, rotation: 270 },
        { row: 5, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 38, twoStars: 51 },
      rewardCoins: 425,
      description: "Link the perimeter crown without leaving a single node dark.",
    }),

    // Level 105 — Crystal Dominion (Expert Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 105,
      name: "Crystal Dominion",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 4, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 270 },
        { row: 1, col: 4, rotation: 270 },
        { row: 3, col: 4, rotation: 270 },
        { row: 3, col: 6, rotation: 0 },
        { row: 4, col: 1, rotation: 90 },
        { row: 4, col: 6, rotation: 270 },
      ],
      wires: [
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 46, twoStars: 61 },
      rewardCoins: 430,
      description: "Step into 7x7 crystal architecture with interlocking junctions.",
    }),

    // Level 106 — Thunder Frontier (Expert Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 106,
      name: "Thunder Frontier",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 4, rotation: 90 },
      bulbs: [
        { row: 2, col: 1, rotation: 90 },
        { row: 2, col: 3, rotation: 0 },
        { row: 4, col: 1, rotation: 180 },
        { row: 5, col: 0, rotation: 180 },
        { row: 5, col: 6, rotation: 90 },
        { row: 6, col: 0, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 54, twoStars: 72 },
      rewardCoins: 435,
      description: "Split high-amperage thunder across six frontier terminals.",
    }),

    // Level 107 — Plasma Horizon (Expert Grandmaster, 7x7, 6 Bulbs)
    defineLevel({
      id: 107,
      name: "Plasma Horizon",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 2, col: 0, rotation: 270 },
        { row: 2, col: 4, rotation: 0 },
        { row: 3, col: 5, rotation: 0 },
        { row: 4, col: 5, rotation: 270 },
        { row: 4, col: 6, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 58, twoStars: 77 },
      rewardCoins: 440,
      description: "Guide twin plasma conduits cleanly to every outer bulb.",
    }),

    // Level 108 — Magnetic Infinity (Expert Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 108,
      name: "Magnetic Infinity",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 6, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 1, rotation: 180 },
        { row: 3, col: 1, rotation: 180 },
        { row: 3, col: 4, rotation: 0 },
        { row: 4, col: 1, rotation: 0 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 48, twoStars: 64 },
      rewardCoins: 445,
      description: "Navigate dense magnetic reversals across seven terminals.",
    }),

    // Level 109 — Cyber Dimension (Expert Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 109,
      name: "Cyber Dimension",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 5, rotation: 0 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 5, rotation: 180 },
        { row: 1, col: 4, rotation: 180 },
        { row: 2, col: 0, rotation: 270 },
        { row: 2, col: 2, rotation: 180 },
        { row: 5, col: 1, rotation: 0 },
        { row: 5, col: 4, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 35, twoStars: 47 },
      rewardCoins: 450,
      description: "Thread seven cybernetic bulbs through layered T-junctions.",
    }),

    // Level 110 — LEGENDARY CIRCUIT (Expert Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 110,
      name: "LEGENDARY CIRCUIT",
      difficulty: "Expert",
      tier: "Expert Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 2, col: 1, rotation: 90 },
        { row: 2, col: 4, rotation: 180 },
        { row: 2, col: 6, rotation: 90 },
        { row: 4, col: 6, rotation: 90 },
        { row: 6, col: 2, rotation: 0 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 480,
      description: "First milestone: master the complete Expert Grandmaster circuit.",
    }),

    // Level 111 — Cosmic Voltage (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 111,
      name: "Cosmic Voltage",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 1, col: 5, rotation: 270 },
        { row: 2, col: 1, rotation: 90 },
        { row: 4, col: 6, rotation: 90 },
        { row: 5, col: 5, rotation: 0 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 2, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 64, twoStars: 85 },
      rewardCoins: 465,
      description: "Ignite cosmic nodes through winding peripheral conduits.",
    }),

    // Level 112 — Stellar Network (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 112,
      name: "Stellar Network",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 6, rotation: 270 },
        { row: 2, col: 0, rotation: 270 },
        { row: 3, col: 3, rotation: 90 },
        { row: 3, col: 5, rotation: 0 },
        { row: 5, col: 2, rotation: 270 },
        { row: 6, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 470,
      description: "Unite a seven-star constellation with a single battery core.",
    }),

    // Level 113 — Dark Matter Circuit (Grandmaster, 7x7, 7 Bulbs)
    defineLevel({
      id: 113,
      name: "Dark Matter Circuit",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 2, rotation: 180 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 0 },
        { row: 1, col: 0, rotation: 180 },
        { row: 3, col: 5, rotation: 270 },
        { row: 4, col: 6, rotation: 90 },
        { row: 5, col: 1, rotation: 90 },
        { row: 6, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 61, twoStars: 81 },
      rewardCoins: 475,
      description: "Uncover hidden conductive lanes through dark-matter bends.",
    }),

    // Level 114 — Supernova Path (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 114,
      name: "Supernova Path",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 4, rotation: 90 },
      bulbs: [
        { row: 0, col: 3, rotation: 180 },
        { row: 0, col: 5, rotation: 270 },
        { row: 1, col: 2, rotation: 180 },
        { row: 3, col: 3, rotation: 90 },
        { row: 4, col: 0, rotation: 90 },
        { row: 5, col: 2, rotation: 180 },
        { row: 5, col: 6, rotation: 270 },
        { row: 6, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 51, twoStars: 68 },
      rewardCoins: 480,
      description: "Radiate energy outward to trigger eight supernova bulbs.",
    }),

    // Level 115 — Galactic Matrix (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 115,
      name: "Galactic Matrix",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 5, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 4, rotation: 180 },
        { row: 2, col: 1, rotation: 0 },
        { row: 2, col: 4, rotation: 270 },
        { row: 3, col: 3, rotation: 270 },
        { row: 4, col: 1, rotation: 270 },
        { row: 4, col: 4, rotation: 180 },
        { row: 5, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 66, twoStars: 88 },
      rewardCoins: 485,
      description: "Synchronize a dense eight-bulb galactic distribution matrix.",
    }),

    // Level 116 — Eternal Sparks (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 116,
      name: "Eternal Sparks",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 4, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 1, rotation: 270 },
        { row: 4, col: 0, rotation: 90 },
        { row: 4, col: 1, rotation: 90 },
        { row: 4, col: 5, rotation: 180 },
        { row: 5, col: 2, rotation: 90 },
        { row: 6, col: 1, rotation: 180 },
        { row: 6, col: 4, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 58, twoStars: 77 },
      rewardCoins: 490,
      description: "Keep the spark alive across eight finely balanced branches.",
    }),

    // Level 117 — Infinity Dominion (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 117,
      name: "Infinity Dominion",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 1, rotation: 0 },
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 6, rotation: 90 },
        { row: 3, col: 0, rotation: 270 },
        { row: 3, col: 1, rotation: 270 },
        { row: 3, col: 6, rotation: 0 },
        { row: 5, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 2, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 1, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 57, twoStars: 76 },
      rewardCoins: 495,
      description: "Claim dominion over an intricate 7x7 high-density grid.",
    }),

    // Level 118 — Quantum Galaxy (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 118,
      name: "Quantum Galaxy",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 3, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 3, rotation: 180 },
        { row: 0, col: 6, rotation: 0 },
        { row: 3, col: 0, rotation: 90 },
        { row: 3, col: 3, rotation: 270 },
        { row: 4, col: 4, rotation: 270 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 0, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 51, twoStars: 68 },
      rewardCoins: 500,
      description: "Split quantum current across nested spiral arms.",
    }),

    // Level 119 — Hypernova Network (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 119,
      name: "Hypernova Network",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 6, rotation: 180 },
      bulbs: [
        { row: 0, col: 3, rotation: 180 },
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 5, rotation: 270 },
        { row: 4, col: 3, rotation: 90 },
        { row: 5, col: 1, rotation: 0 },
        { row: 5, col: 2, rotation: 90 },
        { row: 5, col: 3, rotation: 270 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 53, twoStars: 70 },
      rewardCoins: 510,
      description: "Channel hypernova surges through every cross and tee hub.",
    }),

    // Level 120 — COSMIC MASTER (Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 120,
      name: "COSMIC MASTER",
      difficulty: "Grandmaster",
      tier: "Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 6, rotation: 270 },
      bulbs: [
        { row: 0, col: 2, rotation: 180 },
        { row: 0, col: 4, rotation: 180 },
        { row: 1, col: 0, rotation: 90 },
        { row: 1, col: 4, rotation: 180 },
        { row: 3, col: 0, rotation: 90 },
        { row: 4, col: 0, rotation: 180 },
        { row: 6, col: 1, rotation: 0 },
        { row: 6, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 56, twoStars: 74 },
      rewardCoins: 540,
      description: "Grandmaster milestone: power all eight cosmic beacons cleanly.",
    }),

    // Level 121 — Celestial Current (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 121,
      name: "Celestial Current",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 5, rotation: 0 },
      bulbs: [
        { row: 1, col: 3, rotation: 90 },
        { row: 3, col: 2, rotation: 0 },
        { row: 4, col: 4, rotation: 90 },
        { row: 5, col: 0, rotation: 90 },
        { row: 6, col: 1, rotation: 90 },
        { row: 6, col: 2, rotation: 90 },
        { row: 6, col: 3, rotation: 90 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 1, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 525,
      description: "Trace celestial arcs around mirrored junction hubs.",
    }),

    // Level 122 — Nebula Circuit (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 122,
      name: "Nebula Circuit",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 2, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 270 },
        { row: 1, col: 0, rotation: 270 },
        { row: 1, col: 5, rotation: 0 },
        { row: 2, col: 5, rotation: 270 },
        { row: 5, col: 5, rotation: 180 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 1, rotation: 90 },
        { row: 6, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 46, twoStars: 61 },
      rewardCoins: 530,
      description: "Weave power cleanly through dense nebula folds.",
    }),

    // Level 123 — Solar Infinity (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 123,
      name: "Solar Infinity",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 5, col: 0, rotation: 90 },
      bulbs: [
        { row: 1, col: 0, rotation: 90 },
        { row: 1, col: 2, rotation: 180 },
        { row: 1, col: 6, rotation: 270 },
        { row: 2, col: 5, rotation: 270 },
        { row: 3, col: 0, rotation: 180 },
        { row: 3, col: 3, rotation: 0 },
        { row: 5, col: 5, rotation: 0 },
        { row: 6, col: 5, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 535,
      description: "Extend unbroken solar lines across every quadrant.",
    }),

    // Level 124 — Dark Star Network (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 124,
      name: "Dark Star Network",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 0, rotation: 90 },
      bulbs: [
        { row: 0, col: 5, rotation: 180 },
        { row: 2, col: 1, rotation: 270 },
        { row: 3, col: 2, rotation: 0 },
        { row: 3, col: 3, rotation: 180 },
        { row: 4, col: 6, rotation: 90 },
        { row: 5, col: 5, rotation: 90 },
        { row: 5, col: 6, rotation: 270 },
        { row: 6, col: 2, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 60, twoStars: 80 },
      rewardCoins: 540,
      description: "Awaken eight dark-star terminals from deep inside the core.",
    }),

    // Level 125 — Plasma Universe (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 125,
      name: "Plasma Universe",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 2, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 0 },
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 6, rotation: 0 },
        { row: 2, col: 0, rotation: 270 },
        { row: 3, col: 6, rotation: 90 },
        { row: 5, col: 0, rotation: 270 },
        { row: 6, col: 4, rotation: 90 },
        { row: 6, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 4, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 4, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 80, twoStars: 106 },
      rewardCoins: 545,
      description: "Stabilize plasma conduits across long multi-turn detours.",
    }),

    // Level 126 — Quantum Dominion (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 126,
      name: "Quantum Dominion",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 4, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 4, rotation: 180 },
        { row: 2, col: 3, rotation: 270 },
        { row: 2, col: 6, rotation: 270 },
        { row: 3, col: 0, rotation: 90 },
        { row: 4, col: 0, rotation: 270 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 49, twoStars: 65 },
      rewardCoins: 550,
      description: "Solve tight quantum bottlenecks with zero wasted turns.",
    }),

    // Level 127 — Galactic Storm (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 127,
      name: "Galactic Storm",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 0, rotation: 90 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 0, col: 4, rotation: 270 },
        { row: 0, col: 5, rotation: 270 },
        { row: 1, col: 1, rotation: 180 },
        { row: 2, col: 0, rotation: 90 },
        { row: 2, col: 5, rotation: 0 },
        { row: 4, col: 6, rotation: 270 },
        { row: 5, col: 4, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 51, twoStars: 68 },
      rewardCoins: 555,
      description: "Tame swirling currents feeding eight storm terminals.",
    }),

    // Level 128 — Eternal Dimension (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 128,
      name: "Eternal Dimension",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 6, col: 6, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 0, rotation: 180 },
        { row: 3, col: 0, rotation: 90 },
        { row: 3, col: 2, rotation: 180 },
        { row: 4, col: 0, rotation: 180 },
        { row: 4, col: 3, rotation: 180 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 53, twoStars: 70 },
      rewardCoins: 560,
      description: "Bridge distant corners through nested dimension relays.",
    }),

    // Level 129 — Infinite Voltage (Ultimate Grandmaster, 7x7, 8 Bulbs)
    defineLevel({
      id: 129,
      name: "Infinite Voltage",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 0, col: 0, rotation: 0 },
      bulbs: [
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 0, rotation: 180 },
        { row: 2, col: 1, rotation: 180 },
        { row: 4, col: 1, rotation: 270 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 3, rotation: 180 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 58, twoStars: 77 },
      rewardCoins: 570,
      description: "Energize nearly every square of a packed 7x7 lattice.",
    }),

    // Level 130 — ULTIMATE CIRCUIT (Ultimate Grandmaster, 7x7, 9 Bulbs)
    defineLevel({
      id: 130,
      name: "ULTIMATE CIRCUIT",
      difficulty: "Ultimate Grandmaster",
      tier: "Ultimate Grandmaster",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 2, rotation: 270 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 1, rotation: 270 },
        { row: 0, col: 6, rotation: 0 },
        { row: 3, col: 6, rotation: 90 },
        { row: 4, col: 0, rotation: 270 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 5, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 3, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 55, twoStars: 73 },
      rewardCoins: 600,
      description: "Ultimate Grandmaster milestone: ignite nine beacons at once.",
    }),

    // Level 131 — Cosmic Labyrinth (Legendary Master, 7x7, 8 Bulbs)
    defineLevel({
      id: 131,
      name: "Cosmic Labyrinth",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 4, rotation: 0 },
      bulbs: [
        { row: 0, col: 2, rotation: 270 },
        { row: 0, col: 3, rotation: 270 },
        { row: 0, col: 4, rotation: 180 },
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 0, rotation: 270 },
        { row: 2, col: 1, rotation: 270 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 5, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 5, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 54, twoStars: 72 },
      rewardCoins: 585,
      description: "Enter Legendary Master tier with a true labyrinth of turns.",
    }),

    // Level 132 — Stellar Dominion (Legendary Master, 7x7, 8 Bulbs)
    defineLevel({
      id: 132,
      name: "Stellar Dominion",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 3, col: 1, rotation: 0 },
      bulbs: [
        { row: 0, col: 4, rotation: 270 },
        { row: 0, col: 5, rotation: 180 },
        { row: 2, col: 1, rotation: 0 },
        { row: 3, col: 5, rotation: 180 },
        { row: 4, col: 0, rotation: 180 },
        { row: 5, col: 2, rotation: 90 },
        { row: 6, col: 4, rotation: 180 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 5, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 54, twoStars: 72 },
      rewardCoins: 590,
      description: "Balance competing branches across eight stellar terminals.",
    }),

    // Level 133 — Hyperdimensional Grid (Legendary Master, 7x7, 9 Bulbs)
    defineLevel({
      id: 133,
      name: "Hyperdimensional Grid",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 2, col: 0, rotation: 270 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 5, rotation: 180 },
        { row: 1, col: 1, rotation: 0 },
        { row: 1, col: 5, rotation: 0 },
        { row: 3, col: 0, rotation: 270 },
        { row: 5, col: 5, rotation: 270 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 1, rotation: 180 },
        { row: 6, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "cross", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 52, twoStars: 69 },
      rewardCoins: 600,
      description: "Master nine bulbs woven tightly inside a 7x7 hypergrid.",
    }),

    // Level 134 — Eternal Power (Legendary Master, 7x7, 9 Bulbs)
    defineLevel({
      id: 134,
      name: "Eternal Power",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 1, col: 1, rotation: 180 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 2, rotation: 90 },
        { row: 1, col: 4, rotation: 180 },
        { row: 2, col: 2, rotation: 0 },
        { row: 3, col: 6, rotation: 270 },
        { row: 4, col: 5, rotation: 270 },
        { row: 5, col: 1, rotation: 90 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 1, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 75, twoStars: 99 },
      rewardCoins: 605,
      description: "Channel continuous voltage to nine isolated nodes.",
    }),

    // Level 135 — Nova Connection (Legendary Master, 7x7, 9 Bulbs)
    defineLevel({
      id: 135,
      name: "Nova Connection",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 7, cols: 7 },
      battery: { row: 4, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 5, rotation: 0 },
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 1, rotation: 270 },
        { row: 2, col: 4, rotation: 90 },
        { row: 5, col: 6, rotation: 0 },
        { row: 6, col: 1, rotation: 180 },
        { row: 6, col: 4, rotation: 90 },
        { row: 6, col: 5, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 3, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 4, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 5, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 57, twoStars: 76 },
      rewardCoins: 615,
      description: "Align every T-junction to detonate a nine-bulb nova.",
    }),

    // Level 136 — Quantum Overload (Legendary Master, 8x8, 9 Bulbs)
    defineLevel({
      id: 136,
      name: "Quantum Overload",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 5, col: 7, rotation: 90 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 4, rotation: 270 },
        { row: 1, col: 6, rotation: 180 },
        { row: 2, col: 0, rotation: 90 },
        { row: 3, col: 7, rotation: 270 },
        { row: 4, col: 1, rotation: 90 },
        { row: 5, col: 0, rotation: 270 },
        { row: 5, col: 1, rotation: 180 },
        { row: 6, col: 2, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 5, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 7, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 6, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 3, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 4, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 7, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 7, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 85, twoStars: 113 },
      rewardCoins: 630,
      description: "Expand onto an 8x8 quantum grid packed with forks.",
    }),

    // Level 137 — Galactic Infinity (Legendary Master, 8x8, 9 Bulbs)
    defineLevel({
      id: 137,
      name: "Galactic Infinity",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 5, col: 6, rotation: 0 },
      bulbs: [
        { row: 0, col: 1, rotation: 0 },
        { row: 0, col: 6, rotation: 270 },
        { row: 0, col: 7, rotation: 270 },
        { row: 1, col: 3, rotation: 180 },
        { row: 2, col: 0, rotation: 180 },
        { row: 2, col: 3, rotation: 270 },
        { row: 5, col: 0, rotation: 270 },
        { row: 7, col: 0, rotation: 180 },
        { row: 7, col: 7, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 6, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 7, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 7, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 5, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 7, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 7, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 7, col: 6, type: "corner", initialRotation: 90, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 68, twoStars: 90 },
      rewardCoins: 640,
      description: "Traverse 8x8 galactic corridors to light nine outer bulbs.",
    }),

    // Level 138 — Absolute Voltage (Legendary Master, 8x8, 9 Bulbs)
    defineLevel({
      id: 138,
      name: "Absolute Voltage",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 7, col: 7, rotation: 180 },
      bulbs: [
        { row: 0, col: 1, rotation: 180 },
        { row: 0, col: 6, rotation: 270 },
        { row: 1, col: 2, rotation: 0 },
        { row: 3, col: 4, rotation: 0 },
        { row: 3, col: 6, rotation: 180 },
        { row: 4, col: 2, rotation: 270 },
        { row: 4, col: 6, rotation: 270 },
        { row: 5, col: 1, rotation: 270 },
        { row: 5, col: 5, rotation: 270 },
      ],
      wires: [
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 7, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 3, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 7, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 7, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 2, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 6, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 7, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 7, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 4, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 7, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 7, col: 6, type: "tee", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 64, twoStars: 85 },
      rewardCoins: 650,
      description: "Sustain absolute current through wide multi-stage branches.",
    }),

    // Level 139 — Universal Circuit (Legendary Master, 8x8, 9 Bulbs)
    defineLevel({
      id: 139,
      name: "Universal Circuit",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 4, col: 1, rotation: 270 },
      bulbs: [
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 3, rotation: 0 },
        { row: 1, col: 6, rotation: 0 },
        { row: 2, col: 2, rotation: 0 },
        { row: 4, col: 6, rotation: 0 },
        { row: 4, col: 7, rotation: 90 },
        { row: 5, col: 5, rotation: 0 },
        { row: 7, col: 0, rotation: 90 },
        { row: 7, col: 6, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 7, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 2, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 3, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 3, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 7, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 7, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 7, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 76, twoStars: 101 },
      rewardCoins: 660,
      description: "Unite every sector of an expansive 8x8 power grid.",
    }),

    // Level 140 — MASTER OF THE UNIVERSE (Legendary Master, 8x8, 10 Bulbs)
    defineLevel({
      id: 140,
      name: "MASTER OF THE UNIVERSE",
      difficulty: "Legendary Master",
      tier: "Legendary Master",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 0, col: 1, rotation: 90 },
      bulbs: [
        { row: 0, col: 0, rotation: 270 },
        { row: 0, col: 2, rotation: 180 },
        { row: 1, col: 2, rotation: 0 },
        { row: 3, col: 2, rotation: 0 },
        { row: 3, col: 5, rotation: 90 },
        { row: 4, col: 3, rotation: 0 },
        { row: 5, col: 4, rotation: 90 },
        { row: 6, col: 4, rotation: 0 },
        { row: 6, col: 6, rotation: 90 },
        { row: 7, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 6, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 0, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 4, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 84, twoStars: 111 },
      rewardCoins: 720,
      description: "Legendary milestone: illuminate ten beacons across an 8x8 cosmos.",
    }),

    // Level 141 — Beyond Infinity (Final Legendary Challenge, 8x8, 9 Bulbs)
    defineLevel({
      id: 141,
      name: "Beyond Infinity",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 1, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 3, rotation: 0 },
        { row: 2, col: 7, rotation: 0 },
        { row: 3, col: 2, rotation: 90 },
        { row: 3, col: 7, rotation: 0 },
        { row: 4, col: 7, rotation: 270 },
        { row: 5, col: 1, rotation: 90 },
        { row: 5, col: 6, rotation: 0 },
        { row: 6, col: 2, rotation: 90 },
        { row: 7, col: 4, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 3, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 7, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 7, col: 6, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 7, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 68, twoStars: 90 },
      rewardCoins: 680,
      description: "Final Challenge begins: navigate ultra-deep branching paths.",
    }),

    // Level 142 — Cosmic Overdrive (Final Legendary Challenge, 8x8, 9 Bulbs)
    defineLevel({
      id: 142,
      name: "Cosmic Overdrive",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 6, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 7, rotation: 270 },
        { row: 1, col: 0, rotation: 270 },
        { row: 1, col: 1, rotation: 180 },
        { row: 3, col: 1, rotation: 90 },
        { row: 3, col: 4, rotation: 90 },
        { row: 5, col: 2, rotation: 180 },
        { row: 6, col: 0, rotation: 270 },
        { row: 6, col: 7, rotation: 0 },
        { row: 7, col: 7, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 6, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 6, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 1, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 7, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 7, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 6, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 6, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 6, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 7, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 2, type: "tee", initialRotation: 90, targetRotation: 270 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 82, twoStars: 109 },
      rewardCoins: 690,
      description: "Push every conduit into overdrive across an 8x8 lattice.",
    }),

    // Level 143 — Ultimate Dimension (Final Legendary Challenge, 8x8, 9 Bulbs)
    defineLevel({
      id: 143,
      name: "Ultimate Dimension",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 1, col: 3, rotation: 0 },
      bulbs: [
        { row: 0, col: 7, rotation: 0 },
        { row: 1, col: 6, rotation: 0 },
        { row: 3, col: 0, rotation: 90 },
        { row: 4, col: 0, rotation: 270 },
        { row: 4, col: 6, rotation: 90 },
        { row: 5, col: 2, rotation: 90 },
        { row: 7, col: 0, rotation: 180 },
        { row: 7, col: 4, rotation: 180 },
        { row: 7, col: 7, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 4, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 0, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 6, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 7, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 3, col: 1, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 7, col: 6, type: "corner", initialRotation: 180, targetRotation: 0 },
      ],
      moveLimits: { threeStars: 75, twoStars: 99 },
      rewardCoins: 700,
      description: "Untangle layered reversals hidden deep inside the matrix.",
    }),

    // Level 144 — Eternal Network (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 144,
      name: "Eternal Network",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 3, col: 3, rotation: 180 },
      bulbs: [
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 6, rotation: 180 },
        { row: 2, col: 7, rotation: 270 },
        { row: 4, col: 3, rotation: 0 },
        { row: 5, col: 0, rotation: 90 },
        { row: 5, col: 5, rotation: 270 },
        { row: 5, col: 6, rotation: 180 },
        { row: 6, col: 0, rotation: 180 },
        { row: 7, col: 0, rotation: 180 },
        { row: 7, col: 3, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 6, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 7, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 0, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 2, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 4, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 6, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 1, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 2, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 7, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 5, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 2, type: "tee", initialRotation: 0, targetRotation: 0 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 5, col: 7, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 6, col: 2, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 6, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 7, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 2, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 7, col: 4, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 6, type: "corner", initialRotation: 90, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 65, twoStars: 86 },
      rewardCoins: 710,
      description: "Feed ten eternal nodes with zero broken seams.",
    }),

    // Level 145 — Supernova Dominion (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 145,
      name: "Supernova Dominion",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 3, col: 4, rotation: 0 },
      bulbs: [
        { row: 0, col: 3, rotation: 270 },
        { row: 0, col: 5, rotation: 180 },
        { row: 1, col: 2, rotation: 0 },
        { row: 2, col: 2, rotation: 0 },
        { row: 3, col: 3, rotation: 90 },
        { row: 5, col: 0, rotation: 90 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 4, rotation: 180 },
        { row: 7, col: 0, rotation: 180 },
        { row: 7, col: 7, rotation: 90 },
      ],
      wires: [
        { row: 0, col: 6, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 1, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 5, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 6, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 5, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 4, col: 0, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 6, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 7, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 4, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "tee", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 6, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 5, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 6, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 2, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 5, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 7, col: 6, type: "corner", initialRotation: 270, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 73, twoStars: 97 },
      rewardCoins: 720,
      description: "Route twin cascading spines to ten supernova bulbs.",
    }),

    // Level 146 — Infinite Galaxy (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 146,
      name: "Infinite Galaxy",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 4, col: 7, rotation: 180 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 4, rotation: 0 },
        { row: 0, col: 5, rotation: 270 },
        { row: 0, col: 6, rotation: 180 },
        { row: 2, col: 0, rotation: 90 },
        { row: 2, col: 7, rotation: 270 },
        { row: 4, col: 1, rotation: 180 },
        { row: 5, col: 0, rotation: 180 },
        { row: 6, col: 0, rotation: 270 },
        { row: 6, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 1, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 4, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 5, type: "tee", initialRotation: 0, targetRotation: 270 },
        { row: 1, col: 6, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 5, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 2, col: 6, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 2, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 7, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 5, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 6, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 5, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 5, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 6, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 7, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 1, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 5, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 7, col: 6, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 7, col: 7, type: "corner", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 77, twoStars: 102 },
      rewardCoins: 735,
      description: "Link spiral arms spanning all four quadrants of the 8x8 board.",
    }),

    // Level 147 — Final Quantum (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 147,
      name: "Final Quantum",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 1, col: 6, rotation: 270 },
      bulbs: [
        { row: 1, col: 1, rotation: 0 },
        { row: 1, col: 2, rotation: 180 },
        { row: 2, col: 0, rotation: 270 },
        { row: 2, col: 6, rotation: 180 },
        { row: 5, col: 2, rotation: 0 },
        { row: 5, col: 4, rotation: 90 },
        { row: 6, col: 0, rotation: 180 },
        { row: 6, col: 6, rotation: 90 },
        { row: 6, col: 7, rotation: 90 },
        { row: 7, col: 7, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 2, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 5, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 6, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 3, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 4, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 1, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 2, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 3, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 3, col: 2, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 3, col: 4, type: "tee", initialRotation: 180, targetRotation: 180 },
        { row: 3, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 6, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 3, col: 7, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 1, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 6, col: 2, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 3, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 4, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 6, col: 5, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 7, col: 5, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 7, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 73, twoStars: 97 },
      rewardCoins: 750,
      description: "Align complex quantum tees feeding ten scattered relays.",
    }),

    // Level 148 — Absolute Power Grid (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 148,
      name: "Absolute Power Grid",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 0, col: 6, rotation: 180 },
      bulbs: [
        { row: 0, col: 7, rotation: 270 },
        { row: 1, col: 0, rotation: 90 },
        { row: 1, col: 2, rotation: 180 },
        { row: 2, col: 0, rotation: 270 },
        { row: 3, col: 6, rotation: 180 },
        { row: 5, col: 3, rotation: 180 },
        { row: 5, col: 7, rotation: 90 },
        { row: 6, col: 0, rotation: 270 },
        { row: 6, col: 7, rotation: 0 },
        { row: 7, col: 6, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 0, type: "corner", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 0, col: 3, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 1, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 6, type: "tee", initialRotation: 0, targetRotation: 90 },
        { row: 1, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 2, col: 1, type: "tee", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 4, type: "tee", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 6, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 7, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 3, col: 0, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 1, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 3, col: 7, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 4, col: 0, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 1, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 2, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 4, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "tee", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 6, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 4, col: 7, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 1, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 5, col: 2, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 6, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 6, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 2, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 6, col: 3, type: "straight", initialRotation: 270, targetRotation: 90 },
        { row: 6, col: 4, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 6, col: 6, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 0, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 1, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 7, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
      ],
      moveLimits: { threeStars: 83, twoStars: 110 },
      rewardCoins: 770,
      description: "Command the full 8x8 grid with relentless electrical precision.",
    }),

    // Level 149 — The Last Connection (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 149,
      name: "The Last Connection",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 0, col: 2, rotation: 0 },
      bulbs: [
        { row: 0, col: 0, rotation: 180 },
        { row: 0, col: 6, rotation: 0 },
        { row: 1, col: 0, rotation: 270 },
        { row: 2, col: 5, rotation: 90 },
        { row: 5, col: 0, rotation: 90 },
        { row: 5, col: 1, rotation: 180 },
        { row: 6, col: 4, rotation: 90 },
        { row: 6, col: 6, rotation: 90 },
        { row: 7, col: 1, rotation: 0 },
        { row: 7, col: 3, rotation: 180 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 0, col: 3, type: "tee", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 4, type: "tee", initialRotation: 90, targetRotation: 90 },
        { row: 0, col: 5, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 1, col: 4, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 5, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 1, col: 6, type: "tee", initialRotation: 270, targetRotation: 90 },
        { row: 1, col: 7, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 2, col: 0, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 2, type: "cross", initialRotation: 0, targetRotation: 0 },
        { row: 2, col: 3, type: "tee", initialRotation: 270, targetRotation: 180 },
        { row: 2, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 6, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 2, type: "corner", initialRotation: 270, targetRotation: 270 },
        { row: 3, col: 3, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 4, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 3, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 7, type: "straight", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 1, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 2, type: "corner", initialRotation: 180, targetRotation: 180 },
        { row: 4, col: 3, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 4, col: 4, type: "corner", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 5, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 4, col: 6, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 2, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 5, col: 3, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 5, col: 4, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 5, col: 5, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 6, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 6, col: 0, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 1, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "corner", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 7, col: 0, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 7, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 5, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 7, type: "corner", initialRotation: 0, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 74, twoStars: 98 },
      rewardCoins: 800,
      description: "Penultimate masterwork before the Infinity of Light.",
    }),

    // Level 150 — INFINITY OF LIGHT (Final Legendary Challenge, 8x8, 10 Bulbs)
    defineLevel({
      id: 150,
      name: "INFINITY OF LIGHT",
      difficulty: "Legendary Master",
      tier: "Final Legendary Challenge",
      gridSize: { rows: 8, cols: 8 },
      battery: { row: 5, col: 7, rotation: 180 },
      bulbs: [
        { row: 0, col: 2, rotation: 0 },
        { row: 0, col: 3, rotation: 270 },
        { row: 0, col: 4, rotation: 180 },
        { row: 1, col: 0, rotation: 270 },
        { row: 1, col: 4, rotation: 180 },
        { row: 5, col: 4, rotation: 180 },
        { row: 6, col: 0, rotation: 90 },
        { row: 6, col: 7, rotation: 0 },
        { row: 7, col: 0, rotation: 180 },
        { row: 7, col: 7, rotation: 0 },
      ],
      wires: [
        { row: 0, col: 1, type: "corner", initialRotation: 0, targetRotation: 90 },
        { row: 0, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 6, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 0, col: 7, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 1, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 1, col: 2, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 1, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 1, col: 6, type: "corner", initialRotation: 90, targetRotation: 180 },
        { row: 1, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 0, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 2, col: 1, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 2, col: 2, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 2, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 2, col: 4, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 2, col: 5, type: "corner", initialRotation: 180, targetRotation: 90 },
        { row: 2, col: 6, type: "corner", initialRotation: 0, targetRotation: 270 },
        { row: 2, col: 7, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 0, type: "straight", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 1, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 2, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 3, col: 3, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 4, type: "straight", initialRotation: 270, targetRotation: 0 },
        { row: 3, col: 5, type: "corner", initialRotation: 0, targetRotation: 0 },
        { row: 3, col: 6, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 3, col: 7, type: "straight", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 0, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 4, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 4, col: 2, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 4, col: 3, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 4, col: 4, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 4, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 4, col: 6, type: "cross", initialRotation: 90, targetRotation: 0 },
        { row: 4, col: 7, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 0, type: "corner", initialRotation: 270, targetRotation: 90 },
        { row: 5, col: 1, type: "corner", initialRotation: 270, targetRotation: 180 },
        { row: 5, col: 2, type: "corner", initialRotation: 270, targetRotation: 0 },
        { row: 5, col: 3, type: "corner", initialRotation: 90, targetRotation: 270 },
        { row: 5, col: 5, type: "corner", initialRotation: 0, targetRotation: 180 },
        { row: 5, col: 6, type: "tee", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 1, type: "corner", initialRotation: 180, targetRotation: 0 },
        { row: 6, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 4, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 6, col: 5, type: "tee", initialRotation: 180, targetRotation: 270 },
        { row: 6, col: 6, type: "cross", initialRotation: 180, targetRotation: 0 },
        { row: 7, col: 1, type: "straight", initialRotation: 90, targetRotation: 90 },
        { row: 7, col: 2, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 3, type: "straight", initialRotation: 0, targetRotation: 90 },
        { row: 7, col: 4, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 5, type: "straight", initialRotation: 180, targetRotation: 90 },
        { row: 7, col: 6, type: "tee", initialRotation: 180, targetRotation: 270 },
      ],
      moveLimits: { threeStars: 81, twoStars: 107 },
      rewardCoins: 1000,
      description: "Milestone 150: ignite ten radiant beacons across the ultimate grid!",
    }),
  ];

  function getLevelById(levelId) {
    for (let i = 0; i < LEVEL_DATABASE.length; i++) {
      if (LEVEL_DATABASE[i].id === levelId) {
        return LEVEL_DATABASE[i];
      }
    }
    return LEVEL_DATABASE[0];
  }

  function buildLevelGrid(levelDef, useSolution) {
    const rows = levelDef.gridSize.rows;
    const cols = levelDef.gridSize.cols;
    const grid = [];

    for (let r = 0; r < rows; r++) {
      const rowArr = [];
      for (let c = 0; c < cols; c++) {
        rowArr.push({ type: "empty", rotation: 0 });
      }
      grid.push(rowArr);
    }

    const bat = levelDef.battery;
    grid[bat.row][bat.col] = {
      type: "battery",
      rotation: bat.rotation,
      solvedRotation: bat.rotation,
    };

    levelDef.bulbs.forEach(function (bulb) {
      grid[bulb.row][bulb.col] = {
        type: "bulb",
        rotation: bulb.rotation,
        solvedRotation: bulb.rotation,
      };
    });

    levelDef.wires.forEach(function (wire) {
      grid[wire.row][wire.col] = {
        type: wire.type,
        rotation: useSolution ? wire.targetRotation : wire.initialRotation,
        solvedRotation: wire.targetRotation,
      };
    });

    return grid;
  }

  const gameState = {
    levelNumber: LEVEL_DATABASE[0].id,
    levelName: LEVEL_DATABASE[0].name,
    difficulty: LEVEL_DATABASE[0].difficulty,
    gridSize: LEVEL_DATABASE[0].gridSize,
    stars: 3,
    moveLimits: LEVEL_DATABASE[0].moveLimits,
    rewardCoins: LEVEL_DATABASE[0].rewardCoins,
    moves: 0,
    completedThisRun: false,
    board: [],
    initialized: false,
    hintTimerId: null,
    victoryTimerId: null,
    hintedTileKey: null,
    flowSummary: {
      poweredBulbs: 0,
      totalBulbs: LEVEL_DATABASE[0].bulbs.length,
      allBulbsPowered: false,
    },
  };

  /* ------------------------------------------------------------------------
     Web Audio Synth Engine (Sound FX + Ambient Futuristic Music)
     ------------------------------------------------------------------------ */
  let audioCtx = null;
  let musicTimerId = null;
  let musicMasterGain = null;
  let musicStepIndex = 0;
  const MUSIC_CHORDS = [
    [130.81, 196.0, 246.94], // C3, G3, B3
    [110.0, 164.81, 220.0],  // A2, E3, A3
    [98.0, 146.83, 196.0],   // G2, D3, G3
    [116.54, 174.61, 220.0], // Bb2, F3, A3
  ];

  function getAudioContext() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!audioCtx) {
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    } catch (_err) {
      return null;
    }
  }

  function playUiTone(freqStart, freqEnd, durationSec, gainPeak) {
    if (!state.prefs.soundEnabled) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== "running") return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch (_err) {
      /* Ignore browser autoplay restrictions */
    }
  }

  function playTapFeedback() {
    playUiTone(540, 880, 0.085, 0.07);
    if (state.prefs.hapticsEnabled && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (_err) {
        /* Ignore unsupported vibrate */
      }
    }
  }

  function playVictoryFeedback() {
    playUiTone(523.25, 1046.5, 0.24, 0.09);
    setTimeout(function () {
      playUiTone(659.25, 1318.5, 0.28, 0.08);
    }, 110);
    if (state.prefs.hapticsEnabled && navigator.vibrate) {
      try {
        navigator.vibrate([20, 35, 30]);
      } catch (_err) {
        /* Ignore unsupported vibrate */
      }
    }
  }

  function scheduleMusicBar() {
    if (!state.prefs.musicEnabled || document.hidden) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== "running") return;

    if (!musicMasterGain) {
      musicMasterGain = ctx.createGain();
      musicMasterGain.gain.value = 0.045;
      musicMasterGain.connect(ctx.destination);
    }

    const chord = MUSIC_CHORDS[musicStepIndex % MUSIC_CHORDS.length];
    musicStepIndex += 1;
    const now = ctx.currentTime;
    const barDuration = 2.6;

    chord.forEach(function (freq) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const noteGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.28, now + 0.45);
      noteGain.gain.linearRampToValueAtTime(0.0001, now + barDuration);

      osc.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(musicMasterGain);

      osc.start(now);
      osc.stop(now + barDuration + 0.05);
    });
  }

  function startMusicLoop() {
    if (!state.prefs.musicEnabled || document.hidden) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    if (musicTimerId !== null) return;
    scheduleMusicBar();
    musicTimerId = setInterval(scheduleMusicBar, 2400);
  }

  function stopMusicLoop() {
    if (musicTimerId !== null) {
      clearInterval(musicTimerId);
      musicTimerId = null;
    }
  }

  function unlockAudioOnGesture() {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().then(function () {
        if (state.prefs.musicEnabled) startMusicLoop();
      }).catch(function () {});
    } else if (state.prefs.musicEnabled) {
      startMusicLoop();
    }
  }

  /* ------------------------------------------------------------------------
     LocalStorage Persistence (Versioned + Phase 4 Safe Migration)
     ------------------------------------------------------------------------ */
  function recomputeDerivedProgress() {
    const completedIds = [];
    let starsSum = 0;

    LEVEL_DATABASE.forEach(function (lvl) {
      const rec = state.levels[String(lvl.id)];
      if (rec && rec.completed) {
        completedIds.push(lvl.id);
        starsSum += Math.max(0, Math.min(3, rec.bestStars || 0));
      }
    });

    // Sequential unlock rule: Level N+1 unlocks only once Level N is completed
    let sequentialUnlocked = 1;
    for (let i = 0; i < LEVEL_DATABASE.length; i++) {
      const id = LEVEL_DATABASE[i].id;
      const rec = state.levels[String(id)];
      if (rec && rec.completed && id < LEVEL_DATABASE.length) {
        sequentialUnlocked = id + 1;
      } else {
        break;
      }
    }

    state.completedLevelIds = completedIds;
    state.totalStars = starsSum;
    state.unlockedLevel = Math.max(1, Math.min(LEVEL_DATABASE.length, sequentialUnlocked));
    if (state.currentLevel < 1 || state.currentLevel > state.unlockedLevel) {
      state.currentLevel = state.unlockedLevel;
    }
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        recomputeDerivedProgress();
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        recomputeDerivedProgress();
        return;
      }

      if (typeof parsed.coins === "number" && Number.isFinite(parsed.coins) && parsed.coins >= 0) {
        state.coins = Math.floor(parsed.coins);
      }
      if (typeof parsed.currentLevel === "number" && Number.isFinite(parsed.currentLevel) && parsed.currentLevel >= 1) {
        state.currentLevel = Math.floor(parsed.currentLevel);
      }
      if (parsed.levels && typeof parsed.levels === "object" && !Array.isArray(parsed.levels)) {
        const cleanLevels = {};
        Object.keys(parsed.levels).forEach(function (lvlKey) {
          if (!/^\d+$/.test(lvlKey)) return;
          const entry = parsed.levels[lvlKey];
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
          const isCompleted = Boolean(entry.completed);
          cleanLevels[lvlKey] = {
            completed: isCompleted,
            bestStars:
              typeof entry.bestStars === "number" && Number.isFinite(entry.bestStars)
                ? Math.max(0, Math.min(3, Math.floor(entry.bestStars)))
                : 0,
            bestMoves:
              typeof entry.bestMoves === "number" && Number.isFinite(entry.bestMoves) && entry.bestMoves >= 0
                ? Math.floor(entry.bestMoves)
                : null,
            rewardClaimed: typeof entry.rewardClaimed === "boolean" ? entry.rewardClaimed : isCompleted,
          };
        });
        state.levels = cleanLevels;
      }
      if (parsed.prefs && typeof parsed.prefs === "object" && !Array.isArray(parsed.prefs)) {
        if (typeof parsed.prefs.soundEnabled === "boolean") state.prefs.soundEnabled = parsed.prefs.soundEnabled;
        if (typeof parsed.prefs.musicEnabled === "boolean") state.prefs.musicEnabled = parsed.prefs.musicEnabled;
        if (typeof parsed.prefs.hapticsEnabled === "boolean") state.prefs.hapticsEnabled = parsed.prefs.hapticsEnabled;
      }
      if (typeof parsed.lastDailyBonusAt === "number" && Number.isFinite(parsed.lastDailyBonusAt) && parsed.lastDailyBonusAt >= 0) {
        state.lastDailyBonusAt = Math.floor(parsed.lastDailyBonusAt);
      }
      if (typeof parsed.lastSpinAt === "number" && Number.isFinite(parsed.lastSpinAt) && parsed.lastSpinAt >= 0) {
        state.lastSpinAt = Math.floor(parsed.lastSpinAt);
      }
      recomputeDerivedProgress();
      const parsedVer =
        typeof parsed.version === "number" && Number.isFinite(parsed.version) ? parsed.version : 1;
      if (
        parsedVer < 3 &&
        state.levels["10"] &&
        state.levels["10"].completed &&
        state.currentLevel === 10 &&
        state.unlockedLevel > 10
      ) {
        state.currentLevel = 11;
      }
      if (
        parsedVer < 4 &&
        state.levels["30"] &&
        state.levels["30"].completed &&
        state.currentLevel === 30 &&
        state.unlockedLevel > 30
      ) {
        state.currentLevel = 31;
      }
      if (
        parsedVer < 5 &&
        state.levels["60"] &&
        state.levels["60"].completed &&
        state.currentLevel === 60 &&
        state.unlockedLevel > 60
      ) {
        state.currentLevel = 61;
      }
      if (
        parsedVer < 6 &&
        state.levels["100"] &&
        state.levels["100"].completed &&
        state.currentLevel === 100 &&
        state.unlockedLevel > 100
      ) {
        state.currentLevel = 101;
      }
    } catch (_err) {
      /* Retain clean defaults if storage is corrupted */
      recomputeDerivedProgress();
    }
  }

  function saveState() {
    try {
      recomputeDerivedProgress();
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 6,
          coins: state.coins,
          currentLevel: state.currentLevel,
          unlockedLevel: state.unlockedLevel,
          completedLevelIds: state.completedLevelIds,
          totalStars: state.totalStars,
          levels: state.levels,
          lastDailyBonusAt: state.lastDailyBonusAt,
          lastSpinAt: state.lastSpinAt,
          prefs: state.prefs,
        })
      );
    } catch (_err) {
      /* Storage unavailable */
    }
  }

  function resetSavedProgress() {
    state.coins = DEFAULT_COINS;
    state.currentLevel = 1;
    state.unlockedLevel = 1;
    state.completedLevelIds = [];
    state.totalStars = 0;
    state.levels = {};
    state.lastDailyBonusAt = 0;
    state.lastSpinAt = 0;
    state.isSpinning = false;
    state.prefs.soundEnabled = true;
    state.prefs.musicEnabled = true;
    state.prefs.hapticsEnabled = true;
    gameState.initialized = false;
    saveState();
    syncAllUi();
    startMusicLoop();
  }

  /* ------------------------------------------------------------------------
     Reusable SVG Visual Components
     ------------------------------------------------------------------------ */
  function buildCircuitBackdropSvg() {
    return `
      <svg viewBox="0 0 400 840" preserveAspectRatio="xMidYMid slice" class="circuit-svg">
        <defs>
          <linearGradient id="bg-trace-cyan" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#00E5FF" stop-opacity="0.92" />
            <stop offset="50%" stop-color="#146EFF" stop-opacity="0.7" />
            <stop offset="100%" stop-color="#B04DFF" stop-opacity="0.88" />
          </linearGradient>
          <linearGradient id="skyline-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#1A5BFF" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#030816" stop-opacity="0.05" />
          </linearGradient>
        </defs>

        <!-- Futuristic Cyber City Horizon Pillars -->
        <g fill="url(#skyline-grad)">
          <rect x="6" y="610" width="22" height="140" />
          <rect x="34" y="575" width="18" height="175" />
          <rect x="58" y="630" width="24" height="120" />
          <rect x="318" y="622" width="22" height="128" />
          <rect x="346" y="582" width="20" height="168" />
          <rect x="372" y="606" width="22" height="144" />
        </g>

        <!-- Static Deep Circuit Traces -->
        <g fill="none" stroke="#0E44A8" stroke-width="1.8" opacity="0.74" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 0 V110 L54 142 V240 L30 264 V390" />
          <path d="M52 0 V84 L88 120 V195" />
          <path d="M104 0 V58 L130 84 V145" />
          <path d="M378 0 V116 L344 150 V260 L370 286 V410" />
          <path d="M348 0 V74 L310 112 V188" />
          <path d="M292 0 V52 L268 76 V136" />

          <path d="M22 840 V710 L56 676 V560 L28 532 V440" />
          <path d="M64 840 V735 L98 701 V615" />
          <path d="M378 840 V704 L342 668 V550 L368 524 V445" />
          <path d="M336 840 V742 L302 708 V622" />
        </g>

        <!-- Purple Side Accent Circuits -->
        <g fill="none" stroke="#9B3BFF" stroke-width="5.5" opacity="0.22" stroke-linecap="round" stroke-linejoin="round">
          <path d="M0 326 H28 L48 346 V418" />
          <path d="M400 326 H372 L352 346 V418" />
        </g>
        <g fill="none" stroke="#B05CFF" stroke-width="2.2" opacity="0.78" stroke-linecap="round" stroke-linejoin="round">
          <path d="M0 326 H28 L48 346 V418" />
          <path d="M400 326 H372 L352 346 V418" />
        </g>

        <!-- Animated Traveling Energy Pulses -->
        <g fill="none" stroke="url(#bg-trace-cyan)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path class="circuit-trace-pulse" d="M22 0 V110 L54 142 V240 L30 264 V390" />
          <path class="circuit-trace-pulse--reverse" d="M378 0 V116 L344 150 V260 L370 286 V410" />
          <path class="circuit-trace-pulse" d="M52 0 V84 L88 120 V195" />
          <path class="circuit-trace-pulse--reverse" d="M348 0 V74 L310 112 V188" />
          <path class="circuit-trace-pulse" d="M22 840 V710 L56 676 V560 L28 532" />
          <path class="circuit-trace-pulse--reverse" d="M378 840 V704 L342 668 V550 L368 524" />
        </g>

        <!-- Glowing Circuit Nodes -->
        <g>
          <circle cx="88" cy="195" r="7" fill="#00EAFF" opacity="0.24" />
          <circle cx="310" cy="188" r="7" fill="#00EAFF" opacity="0.24" />
          <circle class="circuit-node-blink" cx="88" cy="195" r="4" fill="#00EAFF" />
          <circle class="circuit-node-blink circuit-node-blink--delay" cx="310" cy="188" r="4" fill="#00EAFF" />
          <circle class="circuit-node-blink" cx="130" cy="145" r="3.5" fill="#9B3BFF" />
          <circle class="circuit-node-blink circuit-node-blink--delay" cx="268" cy="136" r="3.5" fill="#9B3BFF" />
          <circle class="circuit-node-blink" cx="48" cy="418" r="4" fill="#C264FF" />
          <circle class="circuit-node-blink circuit-node-blink--delay" cx="352" cy="418" r="4" fill="#C264FF" />
          <circle class="circuit-node-blink" cx="98" cy="615" r="4" fill="#00EAFF" />
          <circle class="circuit-node-blink circuit-node-blink--delay" cx="302" cy="622" r="4" fill="#00EAFF" />
        </g>
      </svg>
    `;
  }

  function buildNeonFrameSvg() {
    return `
      <svg viewBox="0 0 390 844" preserveAspectRatio="none" class="frame-svg">
        <defs>
          <linearGradient id="frame-cyan-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00F0FF" />
            <stop offset="50%" stop-color="#1E88FF" />
            <stop offset="100%" stop-color="#00F0FF" />
          </linearGradient>
        </defs>
        <path
          d="M 24 4 L 366 4 L 386 24 L 386 820 L 366 840 L 24 840 L 4 820 L 4 24 Z"
          fill="none"
          stroke="#00E5FF"
          stroke-width="5.5"
          opacity="0.22"
        />
        <path
          d="M 24 4 L 366 4 L 386 24 L 386 820 L 366 840 L 24 840 L 4 820 L 4 24 Z"
          fill="none"
          stroke="url(#frame-cyan-grad)"
          stroke-width="2.2"
          opacity="0.9"
        />
        <path d="M 10 46 L 10 26 L 26 10 L 58 10" fill="none" stroke="#8BF7FF" stroke-width="2.6" stroke-linecap="round" />
        <path d="M 332 10 L 364 10 L 380 26 L 380 46" fill="none" stroke="#8BF7FF" stroke-width="2.6" stroke-linecap="round" />
        <path d="M 10 798 L 10 818 L 26 834 L 58 834" fill="none" stroke="#8BF7FF" stroke-width="2.6" stroke-linecap="round" />
        <path d="M 332 834 L 364 834 L 380 818 L 380 798" fill="none" stroke="#8BF7FF" stroke-width="2.6" stroke-linecap="round" />
      </svg>
    `;
  }

  function buildPedestalSvg() {
    return `
      <svg viewBox="0 0 420 150" preserveAspectRatio="xMidYMax meet" class="pedestal-svg">
        <defs>
          <radialGradient id="pedestal-flare" cx="50%" cy="62%" r="52%">
            <stop offset="0%" stop-color="#7AF7FF" stop-opacity="0.95" />
            <stop offset="28%" stop-color="#00B8FF" stop-opacity="0.62" />
            <stop offset="68%" stop-color="#7A2EFF" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#030816" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="pedestal-ring-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#8A33FF" />
            <stop offset="50%" stop-color="#00F0FF" />
            <stop offset="100%" stop-color="#8A33FF" />
          </linearGradient>
        </defs>

        <ellipse cx="210" cy="96" rx="198" ry="52" fill="url(#pedestal-flare)" class="pedestal-core" />
        <ellipse cx="210" cy="110" rx="176" ry="30" fill="#06163E" fill-opacity="0.72" stroke="url(#pedestal-ring-grad)" stroke-width="2.5" />
        <ellipse cx="210" cy="107" rx="142" ry="22" fill="#071E54" fill-opacity="0.82" stroke="#00E5FF" stroke-width="2.2" />
        <ellipse cx="210" cy="104" rx="102" ry="15" fill="#0B307D" fill-opacity="0.88" stroke="#6EF7FF" stroke-width="2" />
        <ellipse cx="210" cy="102" rx="58" ry="8.5" fill="#9AF9FF" class="pedestal-core" />
        <ellipse cx="210" cy="101" rx="34" ry="4.5" fill="#FFFFFF" />
      </svg>
    `;
  }

  function buildHeroLogoSvg(prefix, variantClass) {
    const id = function (name) {
      return prefix + "-" + name;
    };

    return `
      <div class="hero-emblem ${variantClass}">
        <svg viewBox="0 0 360 288" class="logo-svg" role="img" aria-label="Light Master Logo">
          <defs>
            <radialGradient id="${id("bulb-aura")}" cx="50%" cy="48%" r="50%">
              <stop offset="0%" stop-color="#FFF9B8" stop-opacity="0.95" />
              <stop offset="35%" stop-color="#FFC400" stop-opacity="0.6" />
              <stop offset="72%" stop-color="#FF7A00" stop-opacity="0.18" />
              <stop offset="100%" stop-color="#FF7A00" stop-opacity="0" />
            </radialGradient>

            <radialGradient id="${id("bulb-glass")}" cx="44%" cy="38%" r="60%">
              <stop offset="0%" stop-color="#FFFEE8" />
              <stop offset="38%" stop-color="#FFE033" />
              <stop offset="78%" stop-color="#FF9D00" />
              <stop offset="100%" stop-color="#D95E00" />
            </radialGradient>

            <linearGradient id="${id("screw-metal")}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#193A7A" />
              <stop offset="28%" stop-color="#87B8F5" />
              <stop offset="52%" stop-color="#E1F0FF" />
              <stop offset="78%" stop-color="#3E6BB3" />
              <stop offset="100%" stop-color="#112754" />
            </linearGradient>

            <linearGradient id="${id("shield-bg")}" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stop-color="#0B2463" />
              <stop offset="55%" stop-color="#051338" />
              <stop offset="100%" stop-color="#030A22" />
            </linearGradient>

            <linearGradient id="${id("shield-border")}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#00F6FF" />
              <stop offset="55%" stop-color="#1A84FF" />
              <stop offset="100%" stop-color="#B04BFF" />
            </linearGradient>

            <linearGradient id="${id("text-light")}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#FFFFFF" />
              <stop offset="52%" stop-color="#DDF9FF" />
              <stop offset="100%" stop-color="#5BD8FF" />
            </linearGradient>

            <linearGradient id="${id("text-master")}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#FFF58A" />
              <stop offset="48%" stop-color="#FFC800" />
              <stop offset="100%" stop-color="#FF7F00" />
            </linearGradient>
          </defs>

          <!-- Background Electric Lightning Bolts (Dual-Stroke Glow) -->
          <g class="lightning-bolt" fill="none" stroke="#00D4FF" stroke-width="7" opacity="0.28" stroke-linecap="round" stroke-linejoin="round">
            <path d="M 122 104 L 94 74 L 106 66 L 78 36" />
            <path d="M 238 104 L 266 74 L 254 66 L 282 36" />
            <path d="M 96 132 L 56 112 L 66 102 L 36 88" />
            <path d="M 264 132 L 304 112 L 294 102 L 324 88" />
          </g>
          <g class="lightning-bolt" fill="none" stroke="#66F4FF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M 122 104 L 94 74 L 106 66 L 78 36" />
            <path d="M 238 104 L 266 74 L 254 66 L 282 36" />
            <path d="M 96 132 L 56 112 L 66 102 L 36 88" />
            <path d="M 264 132 L 304 112 L 294 102 L 324 88" />
          </g>

          <!-- Cyber-Tech Shield Backdrop (Cyan + Purple Bevel, Zero-Filter Glow) -->
          <g>
            <polygon
              points="76,128 284,128 312,148 342,148 348,176 330,198 344,224 316,252 246,252 228,266 132,266 114,252 44,252 16,224 30,198 12,176 18,148 48,148"
              fill="none"
              stroke="#00EAFF"
              stroke-width="8"
              opacity="0.24"
              stroke-linejoin="round"
            />
            <polygon
              points="76,128 284,128 312,148 342,148 348,176 330,198 344,224 316,252 246,252 228,266 132,266 114,252 44,252 16,224 30,198 12,176 18,148 48,148"
              fill="url(#${id("shield-bg")})"
              stroke="url(#${id("shield-border")})"
              stroke-width="3.4"
              stroke-linejoin="round"
            />
            <polygon
              points="82,136 278,136 302,155 332,155 336,174 320,196 332,218 309,243 242,243 225,256 135,256 118,243 51,243 28,218 40,196 24,174 28,155 58,155"
              fill="none"
              stroke="#197CFF"
              stroke-width="1.4"
              opacity="0.82"
              stroke-linejoin="round"
            />
          </g>

          <!-- Glowing Electric Lightbulb -->
          <g>
            <circle cx="180" cy="76" r="76" fill="url(#${id("bulb-aura")})" class="bulb-aura" />

            <g stroke="#FFE875" stroke-width="2" stroke-linecap="round" opacity="0.65">
              <line x1="180" y1="6" x2="180" y2="18" />
              <line x1="126" y1="26" x2="135" y2="36" />
              <line x1="234" y1="26" x2="225" y2="36" />
              <line x1="108" y1="68" x2="121" y2="70" />
              <line x1="252" y1="68" x2="239" y2="70" />
            </g>

            <path
              d="M 180 26
                 C 145 26 124 50 124 78
                 C 124 98 138 112 148 126
                 C 154 134 157 141 158 148
                 L 202 148
                 C 203 141 206 134 212 126
                 C 222 112 236 98 236 78
                 C 236 50 215 26 180 26 Z"
              fill="url(#${id("bulb-glass")})"
              stroke="#FFF2A6"
              stroke-width="2.2"
            />

            <path
              d="M 142 64 C 143 47 156 36 172 35"
              fill="none"
              stroke="#FFFFFF"
              stroke-width="5.2"
              stroke-linecap="round"
              opacity="0.82"
            />
            <circle cx="139" cy="78" r="3.2" fill="#FFFFFF" opacity="0.78" />

            <path
              d="M 168 144 L 166 96 L 155 74 L 166 84 L 174 72 L 180 86 L 186 72 L 194 84 L 205 74 L 194 96 L 192 144"
              fill="none"
              stroke="#FFFFFF"
              stroke-width="2.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path d="M 168 116 L 192 116" fill="none" stroke="#FFF8C9" stroke-width="1.8" opacity="0.85" />

            <rect x="157" y="146" width="46" height="8" rx="4" fill="url(#${id("screw-metal")})" stroke="#94C8FF" stroke-width="0.9" />
            <rect x="159" y="155" width="42" height="7.5" rx="3.75" fill="url(#${id("screw-metal")})" stroke="#94C8FF" stroke-width="0.9" />
            <rect x="161" y="163.5" width="38" height="7" rx="3.5" fill="url(#${id("screw-metal")})" stroke="#94C8FF" stroke-width="0.9" />
            <path d="M 168 171 L 192 171 L 187 178 C 185 180 175 180 173 178 Z" fill="#17346E" stroke="#6FB1FF" stroke-width="1" />
          </g>

          <!-- LIGHT MASTER Title (Layered 3D Extrusion Shadow) -->
          <g transform="translate(180, 223) skewX(-8) translate(-180, -223)">
            <text
              x="180"
              y="204"
              text-anchor="middle"
              font-family="Arial Black, Impact, system-ui, sans-serif"
              font-size="48"
              font-weight="900"
              letter-spacing="2"
              fill="#01071A"
            >LIGHT</text>
            <text
              x="180"
              y="200"
              text-anchor="middle"
              font-family="Arial Black, Impact, system-ui, sans-serif"
              font-size="48"
              font-weight="900"
              letter-spacing="2"
              fill="url(#${id("text-light")})"
              stroke="#031336"
              stroke-width="2.5"
              paint-order="stroke"
            >LIGHT</text>
            <text
              x="180"
              y="250"
              text-anchor="middle"
              font-family="Arial Black, Impact, system-ui, sans-serif"
              font-size="48"
              font-weight="900"
              letter-spacing="1.5"
              fill="#01071A"
            >MASTER</text>
            <text
              x="180"
              y="246"
              text-anchor="middle"
              font-family="Arial Black, Impact, system-ui, sans-serif"
              font-size="48"
              font-weight="900"
              letter-spacing="1.5"
              fill="url(#${id("text-master")})"
              stroke="#04102B"
              stroke-width="2.8"
              paint-order="stroke"
            >MASTER</text>
          </g>

          <!-- Bottom Golden Lightning Bolt Accent -->
          <polygon
            points="146,268 178,260 172,268 216,262 182,276 188,267"
            fill="#FFD426"
            stroke="#FFF4B0"
            stroke-width="1"
            stroke-linejoin="round"
          />
        </svg>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Screen Navigation & Modal Control
     ------------------------------------------------------------------------ */
  function isLevelUnlocked(levelId) {
    return typeof levelId === "number" && levelId >= 1 && levelId <= state.unlockedLevel;
  }

  function startLevel(levelId) {
    if (!isLevelUnlocked(levelId)) {
      return false;
    }
    const levelDef = getLevelById(levelId);
    state.currentLevel = levelDef.id;
    saveState();
    initLevel(levelDef);
    setActiveScreen("play");
    return true;
  }

  function setActiveScreen(targetId) {
    if (targetId === "play" && !gameState.initialized) {
      initLevel(getLevelById(state.currentLevel));
    }
    if (targetId === "levels") {
      syncLevelProgressUi();
      renderLevelSelection();
    }
    if (targetId === "achievements") {
      renderAchievements();
    }
    if (targetId === "freecoins") {
      syncDailyBonusUi();
    }
    if (targetId === "spin") {
      syncSpinWheelUi();
    }
    if (targetId !== "play") {
      clearHintFeedback();
      clearPendingVictoryTimer();
    }

    const screens = document.querySelectorAll(".screen");
    screens.forEach(function (el) {
      const isTarget = el.id === "screen-" + targetId;
      el.classList.toggle("screen--active", isTarget);
      el.setAttribute("aria-hidden", isTarget ? "false" : "true");
    });
    state.currentScreen = targetId;
  }

  function openModal(modalId) {
    closeAllModals();
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("modal-backdrop--open");
    modal.setAttribute("aria-hidden", "false");
    state.activeModal = modalId;
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop").forEach(function (el) {
      el.classList.remove("modal-backdrop--open");
      el.setAttribute("aria-hidden", "true");
    });
    state.activeModal = null;
  }

  function handleBack() {
    if (state.activeModal) {
      playTapFeedback();
      closeAllModals();
      return "handled";
    }
    if (state.currentScreen === "settings" && state.settingsReturnTarget === "play") {
      playTapFeedback();
      state.settingsReturnTarget = "home";
      setActiveScreen("play");
      return "handled";
    }
    if (state.currentScreen !== "home" && state.currentScreen !== "loading") {
      playTapFeedback();
      setActiveScreen("home");
      return "handled";
    }
    return "exit";
  }

  /* ------------------------------------------------------------------------
     Loading Sequence
     ------------------------------------------------------------------------ */
  function startLoadingSequence() {
    if (state.loadingRafId) {
      cancelAnimationFrame(state.loadingRafId);
      state.loadingRafId = null;
    }

    const fillEl = document.getElementById("loading-fill");
    const percentEl = document.getElementById("loading-percent");
    const trackEl = document.getElementById("loading-progressbar");

    setActiveScreen("loading");
    if (fillEl) fillEl.style.width = "0%";
    if (percentEl) percentEl.textContent = "0%";
    if (trackEl) trackEl.setAttribute("aria-valuenow", "0");

    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const rawProgress = Math.min(1, elapsed / LOADING_DURATION_MS);
      const eased = 1 - Math.pow(1 - rawProgress, 2.1);
      const pct = Math.min(100, Math.round(eased * 100));

      if (fillEl) fillEl.style.width = pct + "%";
      if (percentEl) percentEl.textContent = pct + "%";
      if (trackEl) trackEl.setAttribute("aria-valuenow", String(pct));

      if (rawProgress < 1) {
        state.loadingRafId = requestAnimationFrame(tick);
      } else {
        state.loadingRafId = null;
        setTimeout(function () {
          setActiveScreen("home");
        }, 250);
      }
    }

    state.loadingRafId = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     UI Synchronization
     ------------------------------------------------------------------------ */
  function syncCoinsUi() {
    const coinText = String(state.coins);
    const hudCoins = document.getElementById("coin-balance");
    const gameCoins = document.getElementById("game-coin-balance");
    const modalCoins = document.getElementById("modal-coin-value");
    const dailyCoins = document.getElementById("daily-coin-balance");
    if (hudCoins) hudCoins.textContent = coinText;
    if (gameCoins) gameCoins.textContent = coinText;
    if (modalCoins) modalCoins.textContent = coinText;
    if (dailyCoins) dailyCoins.textContent = coinText;
  }

  function formatCooldownRemaining(msRemaining) {
    const totalMins = Math.max(1, Math.ceil(msRemaining / 60000));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return hrs > 0 ? hrs + "h " + mins + "m" : mins + "m";
  }

  function syncDailyBonusUi() {
    const statusEl = document.getElementById("daily-bonus-status");
    const btnEl = document.getElementById("btn-claim-daily");
    const btnLabel = document.getElementById("btn-claim-daily-label");
    const elapsed = Date.now() - state.lastDailyBonusAt;
    const ready = state.lastDailyBonusAt === 0 || elapsed >= DAILY_COOLDOWN_MS;
    if (statusEl) {
      statusEl.textContent = ready
        ? "Daily reward ready to claim!"
        : "Already claimed • Next bonus in " + formatCooldownRemaining(DAILY_COOLDOWN_MS - elapsed);
    }
    if (btnEl) {
      btnEl.disabled = !ready;
      btnEl.setAttribute("aria-disabled", String(!ready));
    }
    if (btnLabel) {
      btnLabel.textContent = ready ? "Claim +" + DAILY_BONUS_COINS + " Coins" : "Come Back Tomorrow";
    }
    syncCoinsUi();
  }

  function claimDailyBonus() {
    const elapsed = Date.now() - state.lastDailyBonusAt;
    if (state.lastDailyBonusAt > 0 && elapsed < DAILY_COOLDOWN_MS) return;
    state.lastDailyBonusAt = Date.now();
    state.coins += DAILY_BONUS_COINS;
    saveState();
    syncDailyBonusUi();
    playVictoryFeedback();
  }

  function syncSpinWheelUi() {
    const statusEl = document.getElementById("spin-status-text");
    const btnEl = document.getElementById("btn-spin-action");
    const btnLabel = document.getElementById("btn-spin-action-label");
    const alertDot = document.querySelector("#btn-spin-win .alert-dot");
    const elapsed = Date.now() - state.lastSpinAt;
    const ready = state.lastSpinAt === 0 || elapsed >= DAILY_COOLDOWN_MS;
    if (alertDot) {
      alertDot.classList.toggle("is-hidden", !ready);
    }
    if (btnEl) {
      const disabled = !ready || state.isSpinning;
      btnEl.disabled = disabled;
      btnEl.setAttribute("aria-disabled", String(disabled));
    }
    if (btnLabel) {
      if (state.isSpinning) {
        btnLabel.textContent = "Spinning...";
      } else {
        btnLabel.textContent = ready ? "Spin Wheel" : "Come Back Tomorrow";
      }
    }
    if (statusEl && !state.isSpinning) {
      statusEl.textContent = ready
        ? "Spin once every 24 hours for free offline bonus coins!"
        : "Next free spin unlocks in " + formatCooldownRemaining(DAILY_COOLDOWN_MS - elapsed) + ".";
    }
  }

  function spinEnergyWheel() {
    const elapsed = Date.now() - state.lastSpinAt;
    if (state.isSpinning || (state.lastSpinAt > 0 && elapsed < DAILY_COOLDOWN_MS)) return;
    state.isSpinning = true;
    syncSpinWheelUi();

    const sliceIndex = Math.floor(Math.random() * SPIN_REWARDS.length);
    const reward = SPIN_REWARDS[sliceIndex];
    const targetSectorAngle = 360 - (sliceIndex * 60 + 30);
    const currentMod = ((state.spinRotationDeg % 360) + 360) % 360;
    const delta = ((targetSectorAngle - currentMod) + 360) % 360;
    state.spinRotationDeg += 1440 + delta;

    const rotor = document.getElementById("spin-wheel-rotor");
    const statusEl = document.getElementById("spin-status-text");
    if (rotor) {
      rotor.style.transform = "rotate(" + state.spinRotationDeg + "deg)";
    }
    if (statusEl) {
      statusEl.textContent = "Charging the Energy Wheel...";
    }

    setTimeout(function () {
      state.isSpinning = false;
      state.lastSpinAt = Date.now();
      state.coins += reward;
      saveState();
      syncCoinsUi();
      syncSpinWheelUi();
      if (statusEl) {
        statusEl.textContent = "You won +" + reward + " Bonus Coins! Next spin in 24h.";
      }
      playVictoryFeedback();
    }, 2450);
  }

  function renderAchievements() {
    const listEl = document.getElementById("achievements-list");
    const summaryEl = document.getElementById("achievements-summary");
    if (!listEl) return;

    const cleared = state.completedLevelIds.length;
    const stars = state.totalStars;
    const milestones = [
      { title: "First Spark", desc: "Complete Level 1", unlocked: cleared >= 1, progress: Math.min(1, cleared) + "/1" },
      { title: "Apprentice Electrician", desc: "Clear 10 Puzzle Levels", unlocked: cleared >= 10, progress: Math.min(10, cleared) + "/10" },
      { title: "Power Specialist", desc: "Clear 30 Puzzle Levels", unlocked: cleared >= 30, progress: Math.min(30, cleared) + "/30" },
      { title: "Circuit Master", desc: "Clear 60 Puzzle Levels", unlocked: cleared >= 60, progress: Math.min(60, cleared) + "/60" },
      { title: "Century Legend", desc: "Clear 100 Puzzle Levels", unlocked: cleared >= 100, progress: Math.min(100, cleared) + "/100" },
      { title: "Infinity of Light", desc: "Clear All 150 Levels", unlocked: cleared >= 150, progress: Math.min(150, cleared) + "/150" },
      { title: "Star Collector", desc: "Earn 150 Total Stars", unlocked: stars >= 150, progress: Math.min(150, stars) + "/150" },
      { title: "Supreme Starlight", desc: "Earn All 450 Stars", unlocked: stars >= 450, progress: Math.min(450, stars) + "/450" },
    ];

    const unlockedCount = milestones.filter(function (m) { return m.unlocked; }).length;
    if (summaryEl) {
      summaryEl.textContent = unlockedCount + " / " + milestones.length + " Unlocked";
    }

    listEl.innerHTML = milestones
      .map(function (m) {
        return (
          '<div class="trophy-item' +
          (m.unlocked ? " trophy-item--unlocked" : "") +
          '" role="listitem">' +
          '<div class="trophy-item__info">' +
          '<span class="trophy-item__title">' + m.title + "</span>" +
          '<span class="trophy-item__desc">' + m.desc + "</span>" +
          "</div>" +
          '<span class="trophy-item__badge">' + (m.unlocked ? "Unlocked" : m.progress) + "</span>" +
          "</div>"
        );
      })
      .join("");
  }

  function syncPreferencesUi() {
    const soundBtn = document.getElementById("btn-sound-toggle");
    if (soundBtn) {
      soundBtn.setAttribute("aria-pressed", String(state.prefs.soundEnabled));
      const onIcon = soundBtn.querySelector(".icon-sound-on");
      const offIcon = soundBtn.querySelector(".icon-sound-off");
      if (onIcon && offIcon) {
        onIcon.classList.toggle("is-hidden", !state.prefs.soundEnabled);
        offIcon.classList.toggle("is-hidden", state.prefs.soundEnabled);
      }
    }

    const musicBtn = document.getElementById("btn-music-toggle");
    if (musicBtn) {
      musicBtn.setAttribute("aria-pressed", String(state.prefs.musicEnabled));
      const onIcon = musicBtn.querySelector(".icon-music-on");
      const offIcon = musicBtn.querySelector(".icon-music-off");
      if (onIcon && offIcon) {
        onIcon.classList.toggle("is-hidden", !state.prefs.musicEnabled);
        offIcon.classList.toggle("is-hidden", state.prefs.musicEnabled);
      }
    }

    const toggleSound = document.getElementById("toggle-sound");
    const toggleMusic = document.getElementById("toggle-music");
    const toggleHaptics = document.getElementById("toggle-haptics");

    if (toggleSound) toggleSound.setAttribute("aria-checked", String(state.prefs.soundEnabled));
    if (toggleMusic) toggleMusic.setAttribute("aria-checked", String(state.prefs.musicEnabled));
    if (toggleHaptics) toggleHaptics.setAttribute("aria-checked", String(state.prefs.hapticsEnabled));
  }

  function syncLevelProgressUi() {
    const completedCount = state.completedLevelIds.length;
    const maxLevels = LEVEL_DATABASE.length;
    const maxStars = maxLevels * 3;
    const pct = Math.round((completedCount / maxLevels) * 100);

    const homeVal = document.getElementById("home-progress-value");
    const homeFill = document.getElementById("home-progress-fill");
    if (homeVal) homeVal.textContent = completedCount + " / " + maxLevels;
    if (homeFill) homeFill.style.width = pct + "%";

    const starPill = document.getElementById("levels-star-pill-text");
    const totalStarsEl = document.getElementById("levels-total-stars");
    const completedEl = document.getElementById("levels-completed-count");
    const currentEl = document.getElementById("levels-current-label");
    const unlockedEl = document.getElementById("levels-unlocked-label");
    const levelsFill = document.getElementById("levels-progress-fill");

    if (starPill) starPill.textContent = state.totalStars + "/" + maxStars;
    if (totalStarsEl) totalStarsEl.textContent = state.totalStars + " / " + maxStars;
    if (completedEl) completedEl.textContent = completedCount + " / " + maxLevels;
    if (currentEl) currentEl.textContent = "Current: Lv " + state.currentLevel;
    if (unlockedEl) unlockedEl.textContent = "Unlocked: Lv " + state.unlockedLevel;
    if (levelsFill) levelsFill.style.width = pct + "%";

    const progressHeading = document.getElementById("progress-stage-heading");
    const progressCopy = document.getElementById("progress-stage-copy");
    if (progressHeading) progressHeading.textContent = completedCount + " / " + maxLevels + " Stages Cleared";
    if (progressCopy) {
      progressCopy.textContent =
        "Earned " +
        state.totalStars +
        " / " +
        maxStars +
        " stars. Level " +
        state.unlockedLevel +
        " unlocked out of " +
        maxLevels +
        " available stages (" +
        maxLevels +
        " / " +
        TOTAL_CAMPAIGN_LEVELS +
        " campaign).";
    }
  }

  function buildStarSvgString(className) {
    return (
      '<svg viewBox="0 0 24 24" class="' +
      className +
      '" aria-hidden="true"><polygon points="12,2 15,8.5 22,9.4 17,14.2 18.2,21 12,17.7 5.8,21 7,14.2 2,9.4 9,8.5" stroke-width="1.4" stroke-linejoin="round" /></svg>'
    );
  }

  function renderLevelSelection() {
    const listEl = document.getElementById("level-cards-list");
    if (!listEl) return;

    listEl.innerHTML = "";
    const fragment = typeof document.createDocumentFragment === "function"
      ? document.createDocumentFragment()
      : null;

    LEVEL_DATABASE.forEach(function (levelDef) {
      const unlocked = isLevelUnlocked(levelDef.id);
      const isCurrent = unlocked && levelDef.id === state.currentLevel;
      const record = state.levels[String(levelDef.id)];
      const completed = Boolean(record && record.completed);
      const bestStars = record ? record.bestStars || 0 : 0;
      const diffSlug = levelDef.difficulty.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const diffClass = "level-card__diff--" + diffSlug;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card";
      card.setAttribute("role", "listitem");
      card.setAttribute("data-level-id", String(levelDef.id));

      if (!unlocked) {
        card.classList.add("level-card--locked");
        card.disabled = true;
        card.setAttribute("aria-disabled", "true");
        card.setAttribute("aria-label", "Level " + levelDef.id + " " + levelDef.name + ", locked");
      } else if (completed) {
        card.classList.add("level-card--completed");
        card.setAttribute("aria-disabled", "false");
        card.setAttribute(
          "aria-label",
          "Level " + levelDef.id + " " + levelDef.name + ", completed with " + bestStars + " stars"
        );
      } else {
        card.classList.add("level-card--unlocked");
        card.setAttribute("aria-disabled", "false");
        card.setAttribute("aria-label", "Level " + levelDef.id + " " + levelDef.name + ", unlocked, play now");
      }

      if (isCurrent) {
        card.classList.add("level-card--current");
      }

      const numLabel = levelDef.id < 10 ? "0" + levelDef.id : String(levelDef.id);
      const gridLabel = levelDef.gridSize.rows + "\u00d7" + levelDef.gridSize.cols;
      const currentBadgeHtml = isCurrent ? '<span class="level-card__current-tag">Current</span>' : "";
      const tierBadgeHtml =
        levelDef.id >= 101 && levelDef.tier && levelDef.tier !== levelDef.difficulty
          ? '<span class="level-card__tier-tag">' + levelDef.tier + "</span>"
          : "";

      let rightHtml = "";
      if (!unlocked) {
        rightHtml =
          '<span class="level-card__status level-card__status--locked">' +
          '<svg viewBox="0 0 24 24" class="level-lock-svg" aria-hidden="true">' +
          '<rect x="5" y="11" width="14" height="10" rx="2.5" fill="#3B5998" stroke="#8FB4F5" stroke-width="1.5" />' +
          '<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#8FB4F5" stroke-width="2" stroke-linecap="round" />' +
          "</svg>Locked</span>";
      } else {
        let starsHtml = '<div class="level-card__stars" aria-hidden="true">';
        for (let s = 0; s < 3; s++) {
          starsHtml += buildStarSvgString(
            s < bestStars ? "level-card__star level-card__star--lit" : "level-card__star level-card__star--dim"
          );
        }
        starsHtml += "</div>";
        const statusText = completed
          ? "Cleared" + (record && typeof record.bestMoves === "number" ? " \u2022 " + record.bestMoves + "m" : "")
          : "Play";
        const statusCls = completed ? "level-card__status" : "level-card__status level-card__status--next";
        rightHtml = starsHtml + '<span class="' + statusCls + '">' + statusText + "</span>";
      }

      card.innerHTML =
        '<div class="level-card__left">' +
        '<span class="level-card__num">' +
        numLabel +
        "</span>" +
        '<div class="level-card__info">' +
        '<span class="level-card__name">' +
        levelDef.name +
        "</span>" +
        '<div class="level-card__meta">' +
        '<span class="level-card__diff ' +
        diffClass +
        '">' +
        levelDef.difficulty +
        "</span>" +
        tierBadgeHtml +
        currentBadgeHtml +
        '<span class="level-card__grid-tag">' +
        gridLabel +
        " \u2022 " +
        levelDef.bulbs.length +
        (levelDef.bulbs.length === 1 ? " Bulb" : " Bulbs") +
        "</span>" +
        "</div>" +
        "</div>" +
        "</div>" +
        '<div class="level-card__right">' +
        rightHtml +
        "</div>";

      card.addEventListener("click", function () {
        if (!isLevelUnlocked(levelDef.id)) return;
        playTapFeedback();
        startLevel(levelDef.id);
      });

      if (fragment) {
        fragment.appendChild(card);
      } else {
        listEl.appendChild(card);
      }
    });

    if (fragment) {
      listEl.appendChild(fragment);
    }
  }

  function syncAllUi() {
    syncCoinsUi();
    syncPreferencesUi();
    syncLevelProgressUi();
    renderLevelSelection();
    syncDailyBonusUi();
    syncSpinWheelUi();
    renderAchievements();
  }

  function togglePref(key) {
    state.prefs[key] = !state.prefs[key];
    saveState();
    syncPreferencesUi();

    if (key === "musicEnabled") {
      if (state.prefs.musicEnabled) {
        startMusicLoop();
      } else {
        stopMusicLoop();
      }
    }
    playTapFeedback();
  }

  /* ------------------------------------------------------------------------
     Phase 4 Puzzle Board Rendering, BFS Power Flow & Star Scoring
     ------------------------------------------------------------------------ */
  function normalizeAngle(deg) {
    const mod = deg % 360;
    return mod < 0 ? mod + 360 : mod;
  }

  function computeTileConnections(type, rotationDeg) {
    const base = BASE_CONNECTIONS[type] || [];
    const steps = (normalizeAngle(rotationDeg) / 90) % 4;
    return base.map(function (dir) {
      const idx = DIRECTIONS.indexOf(dir);
      return DIRECTIONS[(idx + steps) % 4];
    });
  }

  function createTileData(row, col, spec) {
    const type = spec.type || "empty";
    const rotation = normalizeAngle(spec.rotation || 0);
    return {
      row: row,
      col: col,
      type: type,
      rotation: rotation,
      visualAngle: rotation,
      solvedRotation: typeof spec.solvedRotation === "number" ? normalizeAngle(spec.solvedRotation) : rotation,
      rotatable: Boolean(ROTATABLE_TYPES[type]),
      powered: type === "battery",
      connections: computeTileConnections(type, rotation),
    };
  }

  function evaluatePowerFlow(board) {
    const rows = board.length;
    const cols = rows > 0 ? board[0].length : 0;
    const queue = [];
    const visited = new Set();
    let totalBulbs = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = board[r][c];
        tile.powered = false;
        if (tile.type === "bulb") {
          totalBulbs += 1;
        } else if (tile.type === "battery") {
          tile.powered = true;
          const key = r + "," + c;
          visited.add(key);
          queue.push(tile);
        }
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      if (curr.type === "bulb") continue;

      const conns = curr.connections || [];
      for (let i = 0; i < conns.length; i++) {
        const dir = conns[i];
        const delta = DIR_DELTA[dir];
        if (!delta) continue;
        const nr = curr.row + delta[0];
        const nc = curr.col + delta[1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;

        const neighbor = board[nr][nc];
        const neededBack = OPPOSITE_DIR[dir];
        if (!neighbor.connections || neighbor.connections.indexOf(neededBack) === -1) continue;

        const nKey = nr + "," + nc;
        if (visited.has(nKey)) continue;

        visited.add(nKey);
        neighbor.powered = true;
        queue.push(neighbor);
      }
    }

    let poweredBulbs = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = board[r][c];
        if (tile.type === "bulb" && tile.powered) {
          poweredBulbs += 1;
        }
      }
    }

    return {
      poweredBulbs: poweredBulbs,
      totalBulbs: totalBulbs,
      allBulbsPowered: totalBulbs > 0 && poweredBulbs === totalBulbs,
    };
  }

  function calculateStars(moves, moveLimits) {
    const limits = moveLimits || { threeStars: 14, twoStars: 22 };
    if (moves <= limits.threeStars) return 3;
    if (moves <= limits.twoStars) return 2;
    return 1;
  }

  function clearPendingVictoryTimer() {
    if (gameState.victoryTimerId) {
      clearTimeout(gameState.victoryTimerId);
      gameState.victoryTimerId = null;
    }
  }

  function mountTileSharedDefs() {
    if (document.getElementById("tile-shared-defs")) return;
    const svgNS = "http://www.w3.org/2000/svg";
    const holder = document.createElement("div");
    holder.style.position = "absolute";
    holder.style.width = "0";
    holder.style.height = "0";
    holder.style.overflow = "hidden";
    holder.setAttribute("aria-hidden", "true");
    holder.innerHTML = `
      <svg id="tile-shared-defs" xmlns="${svgNS}" width="0" height="0">
        <defs>
          <linearGradient id="pipe-steel-v" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#22437D" />
            <stop offset="22%" stop-color="#9AC1F5" />
            <stop offset="44%" stop-color="#F2F8FF" />
            <stop offset="68%" stop-color="#6992CF" />
            <stop offset="100%" stop-color="#193363" />
          </linearGradient>
          <linearGradient id="pipe-steel-h" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#22437D" />
            <stop offset="22%" stop-color="#9AC1F5" />
            <stop offset="44%" stop-color="#F2F8FF" />
            <stop offset="68%" stop-color="#6992CF" />
            <stop offset="100%" stop-color="#193363" />
          </linearGradient>
          <linearGradient id="pipe-flange-v" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0B63CC" />
            <stop offset="35%" stop-color="#7AF3FF" />
            <stop offset="55%" stop-color="#FFFFFF" />
            <stop offset="100%" stop-color="#0A3A8A" />
          </linearGradient>
          <linearGradient id="pipe-flange-h" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0B63CC" />
            <stop offset="35%" stop-color="#7AF3FF" />
            <stop offset="55%" stop-color="#FFFFFF" />
            <stop offset="100%" stop-color="#0A3A8A" />
          </linearGradient>
          <linearGradient id="wire-cyan-flow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00EAFF" />
            <stop offset="50%" stop-color="#8CF7FF" />
            <stop offset="100%" stop-color="#00BFFF" />
          </linearGradient>
          <linearGradient id="battery-shell" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#152447" />
            <stop offset="30%" stop-color="#35558C" />
            <stop offset="55%" stop-color="#1D325E" />
            <stop offset="100%" stop-color="#0B142C" />
          </linearGradient>
          <linearGradient id="battery-live-stub" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#00D4FF" />
            <stop offset="45%" stop-color="#B8FCFF" />
            <stop offset="100%" stop-color="#008CFF" />
          </linearGradient>
          <radialGradient id="tile-bulb-glass" cx="44%" cy="38%" r="58%">
            <stop offset="0%" stop-color="#FFFEE8" />
            <stop offset="42%" stop-color="#FFE033" />
            <stop offset="82%" stop-color="#FF9D00" />
            <stop offset="100%" stop-color="#D95E00" />
          </radialGradient>
          <radialGradient id="tile-bulb-glass-dim" cx="44%" cy="38%" r="58%">
            <stop offset="0%" stop-color="#5672A8" />
            <stop offset="48%" stop-color="#293E6E" />
            <stop offset="100%" stop-color="#121E3D" />
          </radialGradient>
        </defs>
      </svg>
    `;
    document.body.appendChild(holder);
  }

  function buildTileSvg(type) {
    if (type === "battery") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Output Pipe Stub (EAST) -->
          <rect x="64" y="39" width="36" height="22" fill="url(#battery-live-stub)" />
          <line x1="68" y1="50" x2="96" y2="50" stroke="#E6FFFF" stroke-width="4" stroke-linecap="round" opacity="0.9" />
          <rect x="90" y="33" width="10" height="34" rx="2" fill="url(#pipe-flange-v)" stroke="#072152" stroke-width="1" />
          <!-- Battery Positive Cap -->
          <rect x="34" y="8" width="22" height="9" rx="2.5" fill="url(#pipe-steel-h)" stroke="#88C8FF" stroke-width="1" />
          <rect x="20" y="15" width="50" height="10" rx="4" fill="url(#pipe-steel-h)" stroke="#98D6FF" stroke-width="1.2" />
          <!-- Battery Body -->
          <rect x="21" y="23" width="48" height="56" rx="4" fill="url(#battery-shell)" stroke="#42C6FF" stroke-width="1.4" />
          <!-- Bottom Cap -->
          <rect x="20" y="76" width="50" height="11" rx="4" fill="url(#pipe-steel-h)" stroke="#98D6FF" stroke-width="1.2" />
          <!-- Golden Lightning Symbol -->
          <polygon points="47,33 34,53 44,53 41,69 57,47 47,47" fill="#FFD426" stroke="#FFF4B0" stroke-width="1.1" stroke-linejoin="round" />
        </svg>
      `;
    }

    if (type === "straight") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Vertical Pipe Body (NORTH-SOUTH at 0 deg) -->
          <rect x="36" y="0" width="28" height="100" fill="url(#pipe-steel-h)" />
          <line x1="36.5" y1="0" x2="36.5" y2="100" stroke="#0C2658" stroke-width="1.2" />
          <line x1="63.5" y1="0" x2="63.5" y2="100" stroke="#0C2658" stroke-width="1.2" />
          <!-- Powered Cyan Energy Core -->
          <line class="wire-flow-glow" x1="50" y1="0" x2="50" y2="100" stroke="url(#wire-cyan-flow)" stroke-width="10" stroke-linecap="butt" />
          <line class="wire-flow-pulse" x1="50" y1="0" x2="50" y2="100" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <!-- Flanges (NORTH & SOUTH) -->
          <rect x="31" y="0" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
          <rect x="31" y="90" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
        </svg>
      `;
    }

    if (type === "corner") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Outer Dark Pipe Edge -->
          <path d="M 50 0 L 50 32 A 18 18 0 0 0 68 50 L 100 50" fill="none" stroke="#183466" stroke-width="30" stroke-linecap="butt" />
          <!-- Metallic Steel Body -->
          <path d="M 50 0 L 50 32 A 18 18 0 0 0 68 50 L 100 50" fill="none" stroke="#7AA5E0" stroke-width="26" stroke-linecap="butt" />
          <!-- Specular Highlight Arc -->
          <path d="M 46 0 L 46 32 A 22 22 0 0 0 68 54 L 100 54" fill="none" stroke="#E8F4FF" stroke-width="7" stroke-linecap="butt" opacity="0.85" />
          <!-- Powered Cyan Energy Core -->
          <path class="wire-flow-glow" d="M 50 0 L 50 32 A 18 18 0 0 0 68 50 L 100 50" fill="none" stroke="url(#wire-cyan-flow)" stroke-width="10" stroke-linecap="butt" />
          <path class="wire-flow-pulse" d="M 50 0 L 50 32 A 18 18 0 0 0 68 50 L 100 50" fill="none" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <!-- Flanges (NORTH & EAST) -->
          <rect x="31" y="0" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
          <rect x="90" y="31" width="10" height="38" rx="2" fill="url(#pipe-flange-v)" stroke="#08245C" stroke-width="1.1" />
        </svg>
      `;
    }

    if (type === "tee") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Vertical Pipe (NORTH-SOUTH) -->
          <rect x="36" y="0" width="28" height="100" fill="url(#pipe-steel-h)" />
          <!-- Right Branch (EAST) -->
          <rect x="50" y="36" width="50" height="28" fill="url(#pipe-steel-v)" />
          <!-- Central Junction Hub -->
          <rect x="32" y="32" width="36" height="36" rx="6" fill="url(#pipe-steel-h)" stroke="#193A78" stroke-width="1.5" />
          <!-- Powered Cyan Energy Core -->
          <line class="wire-flow-glow" x1="50" y1="0" x2="50" y2="100" stroke="url(#wire-cyan-flow)" stroke-width="10" />
          <line class="wire-flow-glow" x1="50" y1="50" x2="100" y2="50" stroke="url(#wire-cyan-flow)" stroke-width="10" />
          <line class="wire-flow-pulse" x1="50" y1="0" x2="50" y2="100" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <line class="wire-flow-pulse" x1="50" y1="50" x2="100" y2="50" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <!-- Flanges (NORTH, EAST, SOUTH) -->
          <rect x="31" y="0" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
          <rect x="90" y="31" width="10" height="38" rx="2" fill="url(#pipe-flange-v)" stroke="#08245C" stroke-width="1.1" />
          <rect x="31" y="90" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
        </svg>
      `;
    }

    if (type === "cross") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Horizontal & Vertical Pipes -->
          <rect x="0" y="36" width="100" height="28" fill="url(#pipe-steel-v)" />
          <rect x="36" y="0" width="28" height="100" fill="url(#pipe-steel-h)" />
          <!-- Central Hub -->
          <rect x="32" y="32" width="36" height="36" rx="7" fill="url(#pipe-steel-h)" stroke="#193A78" stroke-width="1.5" />
          <!-- Powered Cyan Energy Core -->
          <line class="wire-flow-glow" x1="0" y1="50" x2="100" y2="50" stroke="url(#wire-cyan-flow)" stroke-width="10" />
          <line class="wire-flow-glow" x1="50" y1="0" x2="50" y2="100" stroke="url(#wire-cyan-flow)" stroke-width="10" />
          <line class="wire-flow-pulse" x1="0" y1="50" x2="100" y2="50" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <line class="wire-flow-pulse" x1="50" y1="0" x2="50" y2="100" stroke="#E8FFFF" stroke-width="4.5" stroke-linecap="round" />
          <circle cx="50" cy="50" r="6.5" fill="#D5EAFF" stroke="#1E448A" stroke-width="1.5" />
          <!-- Flanges (ALL 4 DIRECTIONS) -->
          <rect x="31" y="0" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
          <rect x="90" y="31" width="10" height="38" rx="2" fill="url(#pipe-flange-v)" stroke="#08245C" stroke-width="1.1" />
          <rect x="31" y="90" width="38" height="10" rx="2" fill="url(#pipe-flange-h)" stroke="#08245C" stroke-width="1.1" />
          <rect x="0" y="31" width="10" height="38" rx="2" fill="url(#pipe-flange-v)" stroke="#08245C" stroke-width="1.1" />
        </svg>
      `;
    }

    if (type === "bulb") {
      return `
        <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
          <!-- Input Connector Stub (WEST) -->
          <rect x="0" y="40" width="28" height="20" fill="url(#pipe-steel-v)" />
          <line class="wire-flow-glow" x1="0" y1="50" x2="28" y2="50" stroke="url(#wire-cyan-flow)" stroke-width="8" />
          <line class="wire-flow-pulse" x1="0" y1="50" x2="28" y2="50" stroke="#E8FFFF" stroke-width="3.8" stroke-linecap="round" />
          <rect x="0" y="34" width="10" height="32" rx="2" fill="url(#pipe-flange-v)" stroke="#08245C" stroke-width="1.1" />

          <!-- Unlit Bulb State (Default) -->
          <g class="bulb-unlit-group">
            <path
              d="M 56 14
                 C 37 14 25 27 25 43
                 C 25 54 33 62 39 70
                 C 42 74 43 77 44 80
                 L 68 80
                 C 69 77 70 74 73 70
                 C 79 62 87 54 87 43
                 C 87 27 75 14 56 14 Z"
              fill="url(#tile-bulb-glass-dim)"
              stroke="#6789C7"
              stroke-width="1.8"
            />
            <path d="M 35 35 C 36 26 43 21 51 20" fill="none" stroke="#99B9EE" stroke-width="2.6" stroke-linecap="round" opacity="0.45" />
            <path d="M 49 76 L 48 52 L 42 40 L 49 46 L 56 38 L 63 46 L 70 40 L 64 52 L 63 76" fill="none" stroke="#7692C4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.7" />
          </g>

          <!-- Lit Bulb State (Powered) -->
          <g class="bulb-lit-group">
            <circle cx="56" cy="46" r="35" fill="#FFD426" opacity="0.28" />
            <path
              d="M 56 14
                 C 37 14 25 27 25 43
                 C 25 54 33 62 39 70
                 C 42 74 43 77 44 80
                 L 68 80
                 C 69 77 70 74 73 70
                 C 79 62 87 54 87 43
                 C 87 27 75 14 56 14 Z"
              fill="url(#tile-bulb-glass)"
              stroke="#FFF2A6"
              stroke-width="2"
            />
            <path d="M 35 35 C 36 26 43 21 51 20" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.88" />
            <path d="M 49 76 L 48 52 L 42 40 L 49 46 L 56 38 L 63 46 L 70 40 L 64 52 L 63 76" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </g>

          <!-- Screw Base -->
          <rect x="43" y="79" width="26" height="5" rx="2.5" fill="url(#pipe-steel-h)" stroke="#7FC1FF" stroke-width="0.8" />
          <rect x="45" y="85" width="22" height="5" rx="2.5" fill="url(#pipe-steel-h)" stroke="#7FC1FF" stroke-width="0.8" />
          <path d="M 49 90 L 63 90 L 60 95 L 52 95 Z" fill="#1E448A" />
        </svg>
      `;
    }

    // Empty tile
    return `
      <svg viewBox="0 0 100 100" class="tile-svg" aria-hidden="true">
        <rect x="10" y="10" width="80" height="80" rx="8" fill="none" stroke="#184396" stroke-width="1.4" opacity="0.55" />
        <circle cx="19" cy="19" r="2.2" fill="#2A62C8" opacity="0.55" />
        <circle cx="81" cy="19" r="2.2" fill="#2A62C8" opacity="0.55" />
        <circle cx="19" cy="81" r="2.2" fill="#2A62C8" opacity="0.55" />
        <circle cx="81" cy="81" r="2.2" fill="#2A62C8" opacity="0.55" />
      </svg>
    `;
  }

  function syncGameHeaderUi() {
    const levelTitle = document.getElementById("hud-level-title");
    const levelDiff = document.getElementById("hud-level-diff");
    const pauseTitle = document.getElementById("modal-pause-title");
    if (levelTitle) levelTitle.textContent = "Level " + gameState.levelNumber;
    if (levelDiff) {
      const diffSlug = gameState.difficulty.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      levelDiff.textContent = gameState.difficulty;
      levelDiff.className = "level-badge__diff level-badge__diff--" + diffSlug;
    }
    if (pauseTitle) {
      pauseTitle.textContent =
        "Level " + gameState.levelNumber + " \u2022 " + gameState.levelName + " (" + gameState.difficulty + ")";
    }
    syncCoinsUi();
  }

  function syncTelemetryAndStarsUi() {
    const flow = gameState.flowSummary || { poweredBulbs: 0, totalBulbs: 0 };
    const bulbsChip = document.getElementById("hud-bulbs-chip");
    const movesChip = document.getElementById("hud-moves-chip");
    if (bulbsChip) {
      bulbsChip.innerHTML = "Bulbs: <strong>" + flow.poweredBulbs + "/" + flow.totalBulbs + "</strong>";
    }
    if (movesChip) {
      movesChip.innerHTML = "Moves: <strong>" + gameState.moves + "</strong>";
    }

    const projectedStars = calculateStars(gameState.moves, gameState.moveLimits);
    gameState.stars = projectedStars;

    const hudStars = document.querySelectorAll("#game-stars .hud-star");
    hudStars.forEach(function (starEl, idx) {
      const isLit = idx < projectedStars;
      starEl.classList.toggle("hud-star--lit", isLit);
      starEl.classList.toggle("hud-star--dim", !isLit);
    });
  }

  function applyPowerStateToDom(flowResult) {
    gameState.flowSummary = flowResult;
    const tileButtons = document.querySelectorAll("#puzzle-board .puzzle-tile");
    tileButtons.forEach(function (btn) {
      const r = Number(btn.getAttribute("data-row"));
      const c = Number(btn.getAttribute("data-col"));
      const tile = gameState.board[r] && gameState.board[r][c];
      if (!tile) return;
      btn.classList.toggle("puzzle-tile--powered", Boolean(tile.powered));
    });
    syncTelemetryAndStarsUi();
  }

  function recordLevelCompletion(earnedStars, moves) {
    const levelKey = String(gameState.levelNumber);
    const existing = state.levels[levelKey];
    const isFirstClear = !(existing && existing.completed);
    const alreadyClaimed = Boolean(existing && (existing.rewardClaimed || existing.completed));
    const previousBestStars = existing ? existing.bestStars || 0 : 0;
    const previousBestMoves =
      existing && typeof existing.bestMoves === "number" ? existing.bestMoves : null;
    let coinsGranted = 0;

    if (isFirstClear && !alreadyClaimed) {
      coinsGranted = gameState.rewardCoins || DEFAULT_LEVEL_REWARD;
      state.coins += coinsGranted;
    }

    state.levels[levelKey] = {
      completed: true,
      bestStars: Math.max(previousBestStars, earnedStars),
      bestMoves: previousBestMoves === null ? moves : Math.min(previousBestMoves, moves),
      rewardClaimed: true,
    };

    if (gameState.levelNumber < LEVEL_DATABASE.length) {
      state.currentLevel = gameState.levelNumber + 1;
    } else {
      state.currentLevel = gameState.levelNumber;
    }

    saveState();
    syncCoinsUi();
    syncLevelProgressUi();
    renderLevelSelection();

    return {
      isFirstClear: isFirstClear,
      coinsGranted: coinsGranted,
      previousBestStars: previousBestStars,
      previousBestMoves: previousBestMoves,
      bestStars: state.levels[levelKey].bestStars,
      bestMoves: state.levels[levelKey].bestMoves,
    };
  }

  function showVictoryModal(flowResult) {
    const earnedStars = calculateStars(gameState.moves, gameState.moveLimits);
    const completionRecord = recordLevelCompletion(earnedStars, gameState.moves);
    const isFinalLevel = gameState.levelNumber >= LEVEL_DATABASE.length;
    const maxTotalStars = LEVEL_DATABASE.length * 3;

    const modalCard = document.querySelector("#modal-victory .modal-card");
    const headingEl = document.getElementById("modal-victory-title");
    const badgeEl = document.getElementById("victory-level-badge");
    if (modalCard) {
      modalCard.classList.toggle("modal-card--victory-master", isFinalLevel);
      modalCard.classList.toggle("modal-card--victory-century", isFinalLevel);
      modalCard.classList.toggle("modal-card--victory-infinity", isFinalLevel);
    }
    if (headingEl) {
      headingEl.textContent = isFinalLevel ? "INFINITY OF LIGHT!" : "LEVEL COMPLETED!";
    }
    if (badgeEl) {
      badgeEl.textContent =
        "LEVEL " + gameState.levelNumber + " \u2022 " + gameState.levelName.toUpperCase();
    }

    const victoryStars = document.querySelectorAll("#victory-stars .victory-star");
    victoryStars.forEach(function (starEl, idx) {
      const isLit = idx < earnedStars;
      starEl.classList.toggle("victory-star--lit", isLit);
      starEl.classList.toggle("victory-star--dim", !isLit);
    });

    const bulbsEl = document.getElementById("victory-bulbs");
    const movesEl = document.getElementById("victory-moves");
    const bestEl = document.getElementById("victory-best");
    const rewardEl = document.getElementById("victory-reward-note");
    const masterEl = document.getElementById("victory-master-note");
    const nextBtnLabel = document.getElementById("btn-victory-next-label");
    const levelsBtnLabel = document.getElementById("btn-victory-levels-label");

    if (bulbsEl) {
      bulbsEl.textContent = flowResult.poweredBulbs + " / " + flowResult.totalBulbs;
    }
    if (movesEl) {
      movesEl.textContent = String(gameState.moves);
    }
    if (bestEl) {
      if (completionRecord.previousBestStars > 0) {
        bestEl.textContent =
          completionRecord.previousBestStars +
          "\u2605" +
          (completionRecord.previousBestMoves !== null ? " (" + completionRecord.previousBestMoves + ")" : "");
      } else {
        bestEl.textContent = earnedStars + "\u2605 New!";
      }
    }
    if (rewardEl) {
      if (completionRecord.coinsGranted > 0) {
        rewardEl.textContent = "+" + completionRecord.coinsGranted + " Coins Earned!";
        rewardEl.classList.remove("victory-reward-note--replay");
      } else {
        rewardEl.textContent = "Replay Cleared \u2022 Best: " + completionRecord.bestStars + "\u2605";
        rewardEl.classList.add("victory-reward-note--replay");
      }
    }
    if (masterEl) {
      masterEl.classList.toggle("is-hidden", !isFinalLevel);
      if (isFinalLevel) {
        masterEl.textContent =
          "150 LEVELS MASTERED! Completed: " +
          state.completedLevelIds.length +
          " / " +
          LEVEL_DATABASE.length +
          " \u2022 Total Stars: " +
          state.totalStars +
          " / " +
          maxTotalStars +
          "\u2605 \u2022 Campaign Progress: " +
          LEVEL_DATABASE.length +
          " / " +
          TOTAL_CAMPAIGN_LEVELS +
          " \u2022 Total Coins: " +
          state.coins +
          " \u2022 The next 50 campaign levels are planned for a future update.";
      }
    }
    if (nextBtnLabel) {
      nextBtnLabel.textContent = isFinalLevel ? "Home" : "Next Level";
    }
    if (levelsBtnLabel) {
      levelsBtnLabel.textContent = isFinalLevel ? "Level Selection" : "Levels";
    }

    playVictoryFeedback();
    openModal("modal-victory");
  }

  function refreshElectricalFlow(triggerVictory) {
    const flowResult = evaluatePowerFlow(gameState.board);
    applyPowerStateToDom(flowResult);

    if (triggerVictory && flowResult.allBulbsPowered && !gameState.completedThisRun) {
      gameState.completedThisRun = true;
      clearHintFeedback();
      clearPendingVictoryTimer();
      gameState.victoryTimerId = setTimeout(function () {
        gameState.victoryTimerId = null;
        if (state.currentScreen === "play" && gameState.completedThisRun && state.activeModal === null) {
          showVictoryModal(flowResult);
        }
      }, 380);
    }
    return flowResult;
  }

  function initLevel(levelDef) {
    clearPendingVictoryTimer();
    clearHintFeedback();

    const gridMatrix = buildLevelGrid(levelDef, false);

    gameState.levelNumber = levelDef.id;
    gameState.levelName = levelDef.name;
    gameState.difficulty = levelDef.difficulty;
    gameState.gridSize = levelDef.gridSize;
    gameState.moveLimits = levelDef.moveLimits || { threeStars: 14, twoStars: 22 };
    gameState.rewardCoins = levelDef.rewardCoins || DEFAULT_LEVEL_REWARD;
    gameState.moves = 0;
    gameState.stars = 3;
    gameState.completedThisRun = false;
    gameState.board = gridMatrix.map(function (rowArr, rIdx) {
      return rowArr.map(function (cellSpec, cIdx) {
        return createTileData(rIdx, cIdx, cellSpec);
      });
    });
    gameState.initialized = true;
    syncGameHeaderUi();
    renderPuzzleBoard();
    refreshElectricalFlow(false);
  }

  function renderPuzzleBoard() {
    const boardEl = document.getElementById("puzzle-board");
    const frameEl = document.getElementById("board-frame");
    if (!boardEl) return;

    const rows = gameState.gridSize ? gameState.gridSize.rows : 5;
    const cols = gameState.gridSize ? gameState.gridSize.cols : 5;

    boardEl.style.setProperty("--grid-cols", String(cols));
    boardEl.style.setProperty("--grid-rows", String(rows));
    boardEl.className = "puzzle-board puzzle-board--size-" + Math.max(rows, cols);
    boardEl.setAttribute("aria-label", rows + " by " + cols + " Electrical Puzzle Grid");

    if (frameEl) {
      frameEl.classList.toggle("board-frame--dense", Math.max(rows, cols) >= 6);
    }

    boardEl.innerHTML = "";

    gameState.board.forEach(function (rowArr, rIdx) {
      rowArr.forEach(function (tile, cIdx) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "puzzle-tile puzzle-tile--" + tile.type;
        if (tile.rotatable) {
          btn.classList.add("puzzle-tile--rotatable");
        }
        if (tile.powered) {
          btn.classList.add("puzzle-tile--powered");
        }
        btn.setAttribute("role", "gridcell");
        btn.setAttribute("data-row", String(rIdx));
        btn.setAttribute("data-col", String(cIdx));
        btn.setAttribute(
          "aria-label",
          tile.rotatable
            ? tile.type + " wire at row " + (rIdx + 1) + " column " + (cIdx + 1) + ", rotated " + tile.rotation + " degrees"
            : tile.type + " tile at row " + (rIdx + 1) + " column " + (cIdx + 1)
        );

        const rotor = document.createElement("div");
        rotor.className = "tile-rotor";
        rotor.style.transform = "rotate(" + tile.visualAngle + "deg)";
        rotor.innerHTML = buildTileSvg(tile.type);

        btn.appendChild(rotor);

        if (tile.rotatable) {
          btn.addEventListener("click", function () {
            rotateTileAt(rIdx, cIdx, btn, rotor);
          });
        }

        boardEl.appendChild(btn);
      });
    });
  }

  function rotateTileAt(row, col, tileBtn, rotorEl) {
    if (state.activeModal !== null || gameState.completedThisRun) return;
    const tile = gameState.board[row] && gameState.board[row][col];
    if (!tile || !tile.rotatable) return;

    clearHintFeedback();

    tile.rotation = normalizeAngle(tile.rotation + 90);
    tile.visualAngle += 90;
    tile.connections = computeTileConnections(tile.type, tile.rotation);
    gameState.moves += 1;

    if (rotorEl) {
      rotorEl.style.transform = "rotate(" + tile.visualAngle + "deg)";
    }
    if (tileBtn) {
      tileBtn.setAttribute(
        "aria-label",
        tile.type + " wire at row " + (row + 1) + " column " + (col + 1) + ", rotated " + tile.rotation + " degrees"
      );
      tileBtn.classList.remove("puzzle-tile--tapped");
      void tileBtn.offsetWidth;
      tileBtn.classList.add("puzzle-tile--tapped");
    }

    playTapFeedback();
    refreshElectricalFlow(true);
  }

  function clearHintFeedback() {
    if (gameState.hintTimerId) {
      clearTimeout(gameState.hintTimerId);
      gameState.hintTimerId = null;
    }
    document.querySelectorAll(".puzzle-tile--hint").forEach(function (el) {
      el.classList.remove("puzzle-tile--hint");
    });
    const toast = document.getElementById("game-hint-toast");
    if (toast) {
      toast.textContent = "";
      toast.classList.remove("board-status-note--visible");
    }
    gameState.hintedTileKey = null;
  }

  function isAdjacentToPoweredTile(row, col) {
    const rows = gameState.board.length;
    const cols = rows > 0 ? gameState.board[0].length : 0;
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const delta = DIR_DELTA[DIRECTIONS[i]];
      const nr = row + delta[0];
      const nc = col + delta[1];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (gameState.board[nr][nc].powered) {
        return true;
      }
    }
    return false;
  }

  function showHintGuidance() {
    if (state.activeModal !== null || gameState.completedThisRun) return;
    clearHintFeedback();

    let targetTile = null;

    // 1. Prioritize a misaligned wire adjacent to currently powered tiles
    for (let r = 0; r < gameState.board.length && !targetTile; r++) {
      for (let c = 0; c < gameState.board[r].length; c++) {
        const candidate = gameState.board[r][c];
        if (
          candidate.rotatable &&
          candidate.rotation !== candidate.solvedRotation &&
          isAdjacentToPoweredTile(r, c)
        ) {
          targetTile = candidate;
          break;
        }
      }
    }

    // 2. Fallback: any misaligned rotatable wire
    for (let r = 0; r < gameState.board.length && !targetTile; r++) {
      for (let c = 0; c < gameState.board[r].length; c++) {
        const candidate = gameState.board[r][c];
        if (candidate.rotatable && candidate.rotation !== candidate.solvedRotation) {
          targetTile = candidate;
          break;
        }
      }
    }

    // 3. Fallback: first unpowered rotatable wire
    for (let r = 0; r < gameState.board.length && !targetTile; r++) {
      for (let c = 0; c < gameState.board[r].length; c++) {
        const candidate = gameState.board[r][c];
        if (candidate.rotatable && !candidate.powered) {
          targetTile = candidate;
          break;
        }
      }
    }

    const toast = document.getElementById("game-hint-toast");
    if (targetTile) {
      const tileEl = document.querySelector(
        '.puzzle-tile[data-row="' + targetTile.row + '"][data-col="' + targetTile.col + '"]'
      );
      if (tileEl) {
        tileEl.classList.add("puzzle-tile--hint");
      }
      if (toast) {
        toast.textContent = "Tip: Rotate the highlighted wire to extend the power flow.";
        toast.classList.add("board-status-note--visible");
      }
    } else if (toast) {
      toast.textContent = "Trace the cyan flow from the battery toward every bulb.";
      toast.classList.add("board-status-note--visible");
    }

    gameState.hintTimerId = setTimeout(clearHintFeedback, 3200);
  }

  function restartCurrentLevel() {
    initLevel(getLevelById(gameState.levelNumber));
  }

  /* ------------------------------------------------------------------------
     Internal Development Validation Tool (Not shown to normal players)
     ------------------------------------------------------------------------ */
  function validateAllLevels() {
    const results = LEVEL_DATABASE.map(function (levelDef) {
      const initialMatrix = buildLevelGrid(levelDef, false);
      const initialBoard = initialMatrix.map(function (rowArr, rIdx) {
        return rowArr.map(function (cellSpec, cIdx) {
          return createTileData(rIdx, cIdx, cellSpec);
        });
      });
      const initialFlow = evaluatePowerFlow(initialBoard);

      // Compute exact minimum CW clicks from initialRotation to targetRotation
      let solutionMoveCount = 0;
      const simulatedBoard = initialMatrix.map(function (rowArr, rIdx) {
        return rowArr.map(function (cellSpec, cIdx) {
          return createTileData(rIdx, cIdx, cellSpec);
        });
      });

      levelDef.wires.forEach(function (wireSpec) {
        const simTile = simulatedBoard[wireSpec.row][wireSpec.col];
        let clicks = 0;
        if (wireSpec.type === "cross") {
          clicks = 0;
        } else if (wireSpec.type === "straight") {
          clicks = normalizeAngle(wireSpec.initialRotation) % 180 === normalizeAngle(wireSpec.targetRotation) % 180 ? 0 : 1;
        } else {
          clicks = normalizeAngle(wireSpec.targetRotation - wireSpec.initialRotation) / 90;
        }
        solutionMoveCount += clicks;
        for (let k = 0; k < clicks; k++) {
          simTile.rotation = normalizeAngle(simTile.rotation + 90);
          simTile.connections = computeTileConnections(simTile.type, simTile.rotation);
        }
      });

      const solvedFlow = evaluatePowerFlow(simulatedBoard);

      // Verify mutual directional symmetry on all powered edges
      let mutualEdgesValid = true;
      for (let r = 0; r < simulatedBoard.length; r++) {
        for (let c = 0; c < simulatedBoard[r].length; c++) {
          const tile = simulatedBoard[r][c];
          if (!tile.powered) continue;
          tile.connections.forEach(function (dir) {
            const delta = DIR_DELTA[dir];
            const nr = r + delta[0];
            const nc = c + delta[1];
            if (nr >= 0 && nr < simulatedBoard.length && nc >= 0 && nc < simulatedBoard[0].length) {
              const neighbor = simulatedBoard[nr][nc];
              if (neighbor.powered && neighbor.connections.indexOf(OPPOSITE_DIR[dir]) !== -1) {
                if (tile.connections.indexOf(dir) === -1) {
                  mutualEdgesValid = false;
                }
              }
            }
          });
        }
      }

      const isValid =
        !initialFlow.allBulbsPowered &&
        solvedFlow.allBulbsPowered &&
        mutualEdgesValid &&
        levelDef.bulbs.length === solvedFlow.totalBulbs &&
        solutionMoveCount <= levelDef.moveLimits.threeStars;

      return {
        levelId: levelDef.id,
        name: levelDef.name,
        difficulty: levelDef.difficulty,
        gridDimensions: levelDef.gridSize.rows + "x" + levelDef.gridSize.cols,
        wireCount: levelDef.wires.length,
        requiredBulbs: levelDef.bulbs.length,
        solutionMoveCount: solutionMoveCount,
        threeStarLimit: levelDef.moveLimits.threeStars,
        startsUnsolved: !initialFlow.allBulbsPowered,
        allBulbsPowered: solvedFlow.allBulbsPowered,
        valid: isValid,
      };
    });

    const validCount = results.filter(function (r) {
      return r.valid;
    }).length;

    return {
      totalLevels: LEVEL_DATABASE.length,
      validCount: validCount,
      allValid: validCount === LEVEL_DATABASE.length,
      results: results,
    };
  }

  /* ------------------------------------------------------------------------
     Initialization & Event Wiring
     ------------------------------------------------------------------------ */
  function mountSharedVisuals() {
    mountTileSharedDefs();
    const backdrop = document.getElementById("backdrop-layer");
    const frame = document.getElementById("frame-layer");
    const pedestal = document.getElementById("pedestal-layer");
    const loadingLogoMount = document.querySelector('[data-logo-mount="loading"]');
    const homeLogoMount = document.querySelector('[data-logo-mount="home"]');

    if (backdrop) backdrop.innerHTML = buildCircuitBackdropSvg();
    if (frame) frame.innerHTML = buildNeonFrameSvg();
    if (pedestal) pedestal.innerHTML = buildPedestalSvg();
    if (loadingLogoMount) loadingLogoMount.innerHTML = buildHeroLogoSvg("loading", "hero-emblem--loading");
    if (homeLogoMount) homeLogoMount.innerHTML = buildHeroLogoSvg("home", "hero-emblem--home");
  }

  function bindEvents() {
    // Unlock Web Audio smoothly on first user interaction
    document.addEventListener("pointerdown", unlockAudioOnGesture, { once: true, passive: true });

    // Pause background music when app goes to background
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopMusicLoop();
      } else if (state.prefs.musicEnabled) {
        startMusicLoop();
      }
    });

    // Prevent accidental keyboard reload shortcuts
    document.addEventListener("keydown", function (event) {
      const key = event.key ? event.key.toLowerCase() : "";
      if (key === "f5" || ((event.ctrlKey || event.metaKey) && key === "r")) {
        event.preventDefault();
      }
    });

    // Primary & side menu navigation buttons
    document.querySelectorAll("[data-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const target = btn.getAttribute("data-nav");
        playTapFeedback();
        if (target === "settings") {
          state.settingsReturnTarget = "home";
        }
        if (target === "play") {
          startLevel(state.currentLevel);
          return;
        }
        if (target) setActiveScreen(target);
      });
    });

    // Back buttons on subscreens
    document.querySelectorAll("[data-back]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        playTapFeedback();
        if (state.currentScreen === "settings" && state.settingsReturnTarget === "play") {
          state.settingsReturnTarget = "home";
          setActiveScreen("play");
        } else {
          setActiveScreen("home");
        }
      });
    });

    // Top HUD buttons
    const hudSettingsBtn = document.getElementById("btn-hud-settings");
    if (hudSettingsBtn) {
      hudSettingsBtn.addEventListener("click", function () {
        playTapFeedback();
        state.settingsReturnTarget = "home";
        setActiveScreen("settings");
      });
    }

    // Gameplay HUD & Bottom Controls
    const gameHomeBtn = document.getElementById("btn-game-home");
    if (gameHomeBtn) {
      gameHomeBtn.addEventListener("click", function () {
        playTapFeedback();
        setActiveScreen("home");
      });
    }

    const gameBottomHomeBtn = document.getElementById("btn-game-bottom-home");
    if (gameBottomHomeBtn) {
      gameBottomHomeBtn.addEventListener("click", function () {
        playTapFeedback();
        setActiveScreen("home");
      });
    }

    const gameCoinAddBtn = document.getElementById("btn-game-coin-add");
    if (gameCoinAddBtn) {
      gameCoinAddBtn.addEventListener("click", function () {
        playTapFeedback();
        openModal("modal-coins");
      });
    }

    const gamePauseBtn = document.getElementById("btn-game-pause");
    if (gamePauseBtn) {
      gamePauseBtn.addEventListener("click", function () {
        playTapFeedback();
        openModal("modal-pause");
      });
    }

    const gameBottomPauseBtn = document.getElementById("btn-game-bottom-pause");
    if (gameBottomPauseBtn) {
      gameBottomPauseBtn.addEventListener("click", function () {
        playTapFeedback();
        openModal("modal-pause");
      });
    }

    const gameRestartBtn = document.getElementById("btn-game-restart");
    if (gameRestartBtn) {
      gameRestartBtn.addEventListener("click", function () {
        playTapFeedback();
        restartCurrentLevel();
      });
    }

    const gameHintBtn = document.getElementById("btn-game-hint");
    if (gameHintBtn) {
      gameHintBtn.addEventListener("click", function () {
        playTapFeedback();
        showHintGuidance();
      });
    }

    // Pause Modal Controls
    const pauseResumeBtn = document.getElementById("btn-pause-resume");
    if (pauseResumeBtn) {
      pauseResumeBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
      });
    }

    const pauseRestartBtn = document.getElementById("btn-pause-restart");
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener("click", function () {
        playTapFeedback();
        restartCurrentLevel();
        closeAllModals();
      });
    }

    const pauseSettingsBtn = document.getElementById("btn-pause-settings");
    if (pauseSettingsBtn) {
      pauseSettingsBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
        state.settingsReturnTarget = "play";
        setActiveScreen("settings");
      });
    }

    const pauseHomeBtn = document.getElementById("btn-pause-home");
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
        setActiveScreen("home");
      });
    }

    // Victory Modal Controls
    const victoryNextBtn = document.getElementById("btn-victory-next");
    if (victoryNextBtn) {
      victoryNextBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
        if (gameState.levelNumber < LEVEL_DATABASE.length) {
          startLevel(gameState.levelNumber + 1);
        } else {
          setActiveScreen("home");
        }
      });
    }

    const victoryRestartBtn = document.getElementById("btn-victory-restart");
    if (victoryRestartBtn) {
      victoryRestartBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
        restartCurrentLevel();
      });
    }

    const victoryLevelsBtn = document.getElementById("btn-victory-levels");
    if (victoryLevelsBtn) {
      victoryLevelsBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
        setActiveScreen("levels");
      });
    }

    const soundToggleBtn = document.getElementById("btn-sound-toggle");
    if (soundToggleBtn) {
      soundToggleBtn.addEventListener("click", function () {
        togglePref("soundEnabled");
      });
    }

    const musicToggleBtn = document.getElementById("btn-music-toggle");
    if (musicToggleBtn) {
      musicToggleBtn.addEventListener("click", function () {
        togglePref("musicEnabled");
      });
    }

    const coinAddBtn = document.getElementById("btn-coin-add");
    if (coinAddBtn) {
      coinAddBtn.addEventListener("click", function () {
        playTapFeedback();
        openModal("modal-coins");
      });
    }

    const closeCoinModalBtn = document.getElementById("btn-close-coin-modal");
    if (closeCoinModalBtn) {
      closeCoinModalBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
      });
    }

    // Settings switches & actions
    const toggleSound = document.getElementById("toggle-sound");
    if (toggleSound) {
      toggleSound.addEventListener("click", function () {
        togglePref("soundEnabled");
      });
    }

    const toggleMusic = document.getElementById("toggle-music");
    if (toggleMusic) {
      toggleMusic.addEventListener("click", function () {
        togglePref("musicEnabled");
      });
    }

    const toggleHaptics = document.getElementById("toggle-haptics");
    if (toggleHaptics) {
      toggleHaptics.addEventListener("click", function () {
        togglePref("hapticsEnabled");
      });
    }

    const resetBtn = document.getElementById("btn-reset-progress");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        playTapFeedback();
        openModal("modal-reset");
      });
    }

    const cancelResetBtn = document.getElementById("btn-cancel-reset");
    if (cancelResetBtn) {
      cancelResetBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
      });
    }

    const confirmResetBtn = document.getElementById("btn-confirm-reset");
    if (confirmResetBtn) {
      confirmResetBtn.addEventListener("click", function () {
        resetSavedProgress();
        playTapFeedback();
        closeAllModals();
      });
    }

    const replayIntroBtn = document.getElementById("btn-replay-intro");
    if (replayIntroBtn) {
      replayIntroBtn.addEventListener("click", function () {
        playTapFeedback();
        startLoadingSequence();
      });
    }

    // Exit button & confirmation modal
    const exitBtn = document.getElementById("btn-exit");
    if (exitBtn) {
      exitBtn.addEventListener("click", function () {
        playTapFeedback();
        const exitCopy = document.getElementById("modal-exit-copy");
        if (exitCopy) {
          exitCopy.textContent = "Are you sure you want to close Light Master?";
        }
        openModal("modal-exit");
      });
    }

    const cancelExitBtn = document.getElementById("btn-cancel-exit");
    if (cancelExitBtn) {
      cancelExitBtn.addEventListener("click", function () {
        playTapFeedback();
        closeAllModals();
      });
    }

    const confirmExitBtn = document.getElementById("btn-confirm-exit");
    if (confirmExitBtn) {
      confirmExitBtn.addEventListener("click", function () {
        playTapFeedback();
        if (window.AndroidBridge && typeof window.AndroidBridge.exitApp === "function") {
          window.AndroidBridge.exitApp();
        } else {
          const exitCopy = document.getElementById("modal-exit-copy");
          if (exitCopy) {
            exitCopy.textContent = "Game paused. You can safely close this preview tab.";
          }
        }
      });
    }

    const claimDailyBtn = document.getElementById("btn-claim-daily");
    if (claimDailyBtn) {
      claimDailyBtn.addEventListener("click", function () {
        playTapFeedback();
        claimDailyBonus();
      });
    }

    const spinActionBtn = document.getElementById("btn-spin-action");
    if (spinActionBtn) {
      spinActionBtn.addEventListener("click", function () {
        playTapFeedback();
        spinEnergyWheel();
      });
    }

    // Close modal when tapping backdrop outside card
    document.querySelectorAll(".modal-backdrop").forEach(function (backdrop) {
      backdrop.addEventListener("click", function (event) {
        if (event.target === backdrop) {
          playTapFeedback();
          closeAllModals();
        }
      });
    });
  }

  function init() {
    loadSavedState();
    saveState();
    mountSharedVisuals();
    syncAllUi();
    bindEvents();
    startLoadingSequence();
  }

  window.lightMasterApp = {
    navigateTo: setActiveScreen,
    handleBack: handleBack,
    replayIntro: startLoadingSequence,
    evaluatePowerFlow: evaluatePowerFlow,
    calculateStars: calculateStars,
    startLevel: startLevel,
    getLevelDatabase: function () {
      return LEVEL_DATABASE;
    },
    validateAllLevels: validateAllLevels,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
