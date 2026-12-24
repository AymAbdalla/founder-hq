// The achievements: 14 families of 8, each a line of targets along one count. Nothing here is
// stored. Whether one is earned is worked out from the account's own items, projects and Daily
// ticks (see stats.ts). Every achievement has its own picture, named in `picture` and drawn in
// src/components/badges.

export type FamilyId =
  | "done"
  | "days"
  | "streak"
  | "high"
  | "ontime"
  | "busyday"
  | "ideas"
  | "features"
  | "reminders"
  | "projects"
  | "depth"
  | "captured"
  | "ticks"
  | "challenge";

export type Family = {
  id: FamilyId;
  name: string;
  // What the count is, for "12 of 25 ...".
  unit: (n: number) => string;
  // What to do to earn the one at `n`.
  how: (n: number) => string;
  // The soft color behind this family's pictures.
  tint: string;
  tiers: { target: number; title: string; picture: string }[];
};

const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const FAMILIES: Family[] = [
  {
    id: "done",
    name: "Tasks done",
    unit: (n) => s(n, "task done", "tasks done"),
    how: (n) => `Finish ${s(n, "task", "tasks")}.`,
    tint: "#dff3e4",
    tiers: [
      { target: 1, title: "First seed", picture: "a seed" },
      { target: 5, title: "Sprout", picture: "a sprout" },
      { target: 10, title: "Potted seedling", picture: "a seedling in a pot" },
      { target: 25, title: "In bud", picture: "a flower bud" },
      { target: 50, title: "In bloom", picture: "a flower in bloom" },
      { target: 100, title: "Sapling", picture: "a young tree" },
      { target: 250, title: "Tall tree", picture: "a tall tree" },
      { target: 500, title: "Orchard", picture: "an apple tree full of fruit" },
    ],
  },
  {
    id: "days",
    name: "Days with something done",
    unit: (n) => s(n, "day", "days"),
    how: (n) => `Finish at least one task on ${s(n, "day", "different days")}.`,
    tint: "#dceefb",
    tiers: [
      { target: 1, title: "First light", picture: "a sunrise" },
      { target: 3, title: "Morning sun", picture: "a sun" },
      { target: 7, title: "Fair week", picture: "a cloud" },
      { target: 14, title: "Rainbow fortnight", picture: "a rainbow" },
      { target: 30, title: "Moon month", picture: "a crescent moon" },
      { target: 60, title: "Bright star", picture: "a star" },
      { target: 100, title: "Comet", picture: "a comet" },
      { target: 200, title: "Ringed planet", picture: "a planet with a ring" },
    ],
  },
  {
    id: "streak",
    name: "Days in a row",
    unit: (n) => s(n, "day in a row", "days in a row"),
    how: (n) => `Finish at least one task ${n} days in a row.`,
    tint: "#ffe9d6",
    tiers: [
      { target: 2, title: "Spark", picture: "a lit match" },
      { target: 3, title: "Candle", picture: "a candle" },
      { target: 5, title: "Lantern", picture: "a lantern" },
      { target: 7, title: "Campfire", picture: "a campfire" },
      { target: 10, title: "Torch", picture: "a torch" },
      { target: 14, title: "Hearth", picture: "a fireplace" },
      { target: 21, title: "Lighthouse", picture: "a lighthouse" },
      { target: 30, title: "Fireworks", picture: "fireworks" },
    ],
  },
  {
    id: "high",
    name: "High priority done",
    unit: (n) => s(n, "high-priority task done", "high-priority tasks done"),
    how: (n) => `Finish ${s(n, "high-priority task", "high-priority tasks")}.`,
    tint: "#e6e4f7",
    tiers: [
      { target: 1, title: "Boots on", picture: "a hiking boot" },
      { target: 3, title: "Compass", picture: "a compass" },
      { target: 5, title: "Packed", picture: "a backpack" },
      { target: 10, title: "Base camp", picture: "a tent" },
      { target: 20, title: "Green hill", picture: "a hill with a tree" },
      { target: 35, title: "Snowy peak", picture: "a snowy mountain" },
      { target: 50, title: "Summit flag", picture: "a flag on a summit" },
      { target: 100, title: "Eagle", picture: "an eagle" },
    ],
  },
  {
    id: "ontime",
    name: "Done on time",
    unit: (n) => s(n, "task done on time", "tasks done on time"),
    how: (n) => `Finish ${s(n, "task", "tasks")} on or before the due date.`,
    tint: "#fdf0c8",
    tiers: [
      { target: 1, title: "On the dot", picture: "a stopwatch" },
      { target: 3, title: "Early riser", picture: "an alarm clock" },
      { target: 5, title: "Sand to spare", picture: "an hourglass" },
      { target: 10, title: "Like clockwork", picture: "a wall clock" },
      { target: 20, title: "Page turner", picture: "a calendar page" },
      { target: 35, title: "Sundial", picture: "a sundial" },
      { target: 50, title: "Pocket watch", picture: "a pocket watch" },
      { target: 100, title: "Clock tower", picture: "a clock tower" },
    ],
  },
  {
    id: "busyday",
    name: "Most done in one day",
    unit: (n) => s(n, "task in one day", "tasks in one day"),
    how: (n) => `Finish ${n} tasks in a single day.`,
    tint: "#fbe3ec",
    tiers: [
      { target: 2, title: "Busy bee", picture: "a bee" },
      { target: 3, title: "Ladybug", picture: "a ladybug" },
      { target: 4, title: "Butterfly", picture: "a butterfly" },
      { target: 5, title: "Quick bunny", picture: "a bunny" },
      { target: 6, title: "Sharp fox", picture: "a fox" },
      { target: 8, title: "Hedgehog", picture: "a hedgehog" },
      { target: 10, title: "Cool cat", picture: "a cat" },
      { target: 12, title: "Panda power", picture: "a panda" },
    ],
  },
  {
    id: "ideas",
    name: "Ideas captured",
    unit: (n) => s(n, "idea", "ideas"),
    how: (n) => `Add ${s(n, "idea", "ideas")}.`,
    tint: "#fff3bf",
    tiers: [
      { target: 1, title: "Light bulb", picture: "a light bulb" },
      { target: 3, title: "Sticky note", picture: "a sticky note" },
      { target: 5, title: "Notebook", picture: "a notebook" },
      { target: 10, title: "Sharp pencil", picture: "a pencil" },
      { target: 15, title: "Palette", picture: "a paint palette" },
      { target: 25, title: "Telescope", picture: "a telescope" },
      { target: 40, title: "Crystal ball", picture: "a crystal ball" },
      { target: 60, title: "Treasure chest", picture: "a treasure chest" },
    ],
  },
  {
    id: "features",
    name: "Features shipped",
    unit: (n) => s(n, "feature shipped", "features shipped"),
    how: (n) => `Finish ${s(n, "feature", "features")}.`,
    tint: "#d9f2f1",
    tiers: [
      { target: 1, title: "Paper plane", picture: "a paper plane" },
      { target: 2, title: "Paper boat", picture: "a paper boat" },
      { target: 3, title: "Kite", picture: "a kite" },
      { target: 5, title: "Bicycle", picture: "a bicycle" },
      { target: 8, title: "Sailboat", picture: "a sailboat" },
      { target: 12, title: "Balloon ride", picture: "a hot-air balloon" },
      { target: 20, title: "Airplane", picture: "an airplane" },
      { target: 30, title: "Rocket", picture: "a rocket" },
    ],
  },
  {
    id: "reminders",
    name: "Reminders kept",
    unit: (n) => s(n, "reminder done", "reminders done"),
    how: (n) => `Finish ${s(n, "reminder", "reminders")}.`,
    tint: "#e3f0d9",
    tiers: [
      { target: 1, title: "Ring ring", picture: "a bell" },
      { target: 3, title: "Pinned note", picture: "a note with a pin" },
      { target: 5, title: "Letter", picture: "an envelope" },
      { target: 10, title: "Mailbox", picture: "a mailbox" },
      { target: 15, title: "Megaphone", picture: "a megaphone" },
      { target: 25, title: "Carrier pigeon", picture: "a pigeon" },
      { target: 40, title: "Never forgets", picture: "an elephant" },
      { target: 60, title: "Wind chime", picture: "a wind chime" },
    ],
  },
  {
    id: "projects",
    name: "Projects started",
    unit: (n) => s(n, "project", "projects"),
    how: (n) => `Create ${s(n, "project", "projects")}.`,
    tint: "#f3e6d8",
    tiers: [
      { target: 1, title: "First brick", picture: "a brick" },
      { target: 2, title: "Garden shed", picture: "a shed" },
      { target: 3, title: "Cottage", picture: "a cottage" },
      { target: 4, title: "Town house", picture: "a house" },
      { target: 5, title: "Corner shop", picture: "a shop" },
      { target: 6, title: "Workshop", picture: "a factory" },
      { target: 8, title: "Tower block", picture: "a tall building" },
      { target: 10, title: "Castle", picture: "a castle" },
    ],
  },
  {
    id: "depth",
    name: "Deep in one project",
    unit: (n) => s(n, "task done in one project", "tasks done in one project"),
    how: (n) => `Finish ${s(n, "task", "tasks")} in a single project.`,
    tint: "#e4e9f0",
    tiers: [
      { target: 1, title: "Pebble", picture: "a pebble" },
      { target: 5, title: "Pickaxe", picture: "a pickaxe" },
      { target: 10, title: "Mine cart", picture: "a mine cart" },
      { target: 20, title: "Amethyst", picture: "a purple crystal" },
      { target: 35, title: "Emerald", picture: "an emerald" },
      { target: 50, title: "Ruby", picture: "a ruby" },
      { target: 75, title: "Diamond", picture: "a diamond" },
      { target: 100, title: "Crown", picture: "a crown" },
    ],
  },
  {
    id: "captured",
    name: "Things written down",
    unit: (n) => s(n, "item added", "items added"),
    how: (n) => `Add ${s(n, "item", "items")} of any kind.`,
    tint: "#d8ecf7",
    tiers: [
      { target: 1, title: "Shell", picture: "a seashell" },
      { target: 10, title: "Starfish", picture: "a starfish" },
      { target: 25, title: "Little fish", picture: "a fish" },
      { target: 50, title: "Crab", picture: "a crab" },
      { target: 100, title: "Seahorse", picture: "a seahorse" },
      { target: 200, title: "Turtle", picture: "a turtle" },
      { target: 350, title: "Octopus", picture: "an octopus" },
      { target: 500, title: "Whale", picture: "a whale" },
    ],
  },
  {
    id: "ticks",
    name: "Must-dos ticked",
    unit: (n) => s(n, "must-do ticked", "must-dos ticked"),
    how: (n) => `Tick ${s(n, "daily must-do", "daily must-dos")}.`,
    tint: "#fde4e0",
    tiers: [
      { target: 1, title: "Cherry on top", picture: "a pair of cherries" },
      { target: 5, title: "Strawberry", picture: "a strawberry" },
      { target: 10, title: "Cookie", picture: "a cookie" },
      { target: 25, title: "Donut", picture: "a donut" },
      { target: 50, title: "Cupcake", picture: "a cupcake" },
      { target: 100, title: "Ice cream", picture: "an ice cream cone" },
      { target: 200, title: "Slice of cake", picture: "a slice of cake" },
      { target: 365, title: "Whole cake", picture: "a layered cake" },
    ],
  },
  {
    id: "challenge",
    name: "Challenge days",
    unit: (n) => s(n, "full day in one challenge run", "full days in one challenge run"),
    how: (n) => `Finish ${s(n, "full day", "full days")} in one challenge run, with no missed day.`,
    tint: "#e0f0e9",
    tiers: [
      { target: 1, title: "Laced up", picture: "a sneaker" },
      { target: 3, title: "Hydrated", picture: "a water bottle" },
      { target: 5, title: "Jump rope", picture: "a jump rope" },
      { target: 7, title: "Dumbbell", picture: "a dumbbell" },
      { target: 10, title: "Whistle", picture: "a whistle" },
      { target: 14, title: "Kettlebell", picture: "a kettlebell" },
      { target: 21, title: "Medal", picture: "a medal on a ribbon" },
      { target: 30, title: "Champion", picture: "a trophy cup" },
    ],
  },
];

export type Achievement = { id: string; family: FamilyId; target: number; title: string; picture: string; how: string };

export const ACHIEVEMENTS: Achievement[] = FAMILIES.flatMap((f) =>
  f.tiers.map((t) => ({ id: `${f.id}-${t.target}`, family: f.id, target: t.target, title: t.title, picture: t.picture, how: f.how(t.target) })),
);
