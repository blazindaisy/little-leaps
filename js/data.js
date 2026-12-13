// Little Leaps — static game data (items, stages, care guide)
'use strict';

const DAY_SECONDS = 180;          // real seconds per in-game day at 1x speed
const START_BUDGET = 60;

const STAGES = [
  { id: 'sling',    name: 'Spiderling', scale: 0.20, hungerRate: 24, moltAfterDays: 5,  mealsNeeded: 4 },
  { id: 'juvenile', name: 'Juvenile',   scale: 0.28, hungerRate: 19, moltAfterDays: 7,  mealsNeeded: 3 },
  { id: 'subadult', name: 'Sub-adult',  scale: 0.37, hungerRate: 15, moltAfterDays: 9,  mealsNeeded: 3 },
  { id: 'adult',    name: 'Adult',      scale: 0.46, hungerRate: 12, moltAfterDays: Infinity, mealsNeeded: 0 },
];

// kind: enclosure | substrate | decor | equipment | feeder | upgrade
// decor items are drag-and-drop placed. "ground" decor snaps to the substrate.
const ITEMS = {
  // ---------- Enclosures ----------
  deli: {
    kind: 'enclosure', name: '32 oz Deli Cup', price: 4,
    desc: 'A small plastic cup with air holes. Fine for a tiny spiderling, but cramped once he grows.',
    tip: 'Deli cups are a common starter home for slings. Upgrade by the juvenile stage.',
    box: { x: 300, y: 300, w: 200, h: 230 }, vent: 0.6, shape: 'deli',
  },
  tank: {
    kind: 'enclosure', name: 'Wide Glass Tank', price: 22,
    desc: 'A long, low tank with a mesh lid on top. Lots of floor space, which feeder insects love.',
    tip: 'Jumping spiders live up high, not on the floor. A top-opening lid also wrecks the hammock they build in the top corners every time you open it.',
    box: { x: 110, y: 300, w: 580, h: 230 }, vent: 0.8, shape: 'tank',
  },
  tall: {
    kind: 'enclosure', name: 'Tall Acrylic Enclosure', price: 28,
    desc: '8" × 8" × 12", taller than wide, with top ventilation and a front door.',
    tip: 'Ideal: taller than wide, vents on top, and it opens from the front so the hammock at the top stays undisturbed.',
    box: { x: 235, y: 90, w: 330, h: 440 }, vent: 1.0, shape: 'tall',
  },
  deluxe: {
    kind: 'enclosure', name: 'Deluxe Front-Opening Glass', price: 95,
    desc: 'A roomy glass enclosure with magnetic doors, cross-ventilation and a crystal-clear view.',
    tip: 'Glass resists scratches, and the magnetic front doors make feeding and misting calm and easy.',
    box: { x: 175, y: 60, w: 450, h: 470 }, vent: 1.0, shape: 'deluxe', unlock: 'juvenile',
  },

  // ---------- Substrate ----------
  towel: {
    kind: 'substrate', name: 'Paper Towel', price: 1,
    desc: 'Simple, clean and easy to change.',
    tip: 'Clean and cheap, but it holds very little humidity.', humidity: 28, color: '#f4efe4',
  },
  coco: {
    kind: 'substrate', name: 'Coco Fiber', price: 4,
    desc: 'Fluffy coconut husk substrate.',
    tip: 'Coco fiber holds a gentle, steady humidity. A thin layer (about 1") is plenty.', humidity: 48, color: '#6b4429',
  },

  // ---------- Decor (drag & drop) ----------
  branch: {
    kind: 'decor', name: 'Twisty Branch', price: 3, climb: true, ground: true, h: 300, w: 120,
    desc: 'A tall, twisty branch to climb.',
    tip: 'Jumpers love vertical climbing paths that lead up to the top of the enclosure.',
  },
  cork: {
    kind: 'decor', name: 'Cork Bark Slab', price: 6, climb: true, ground: true, h: 210, w: 90,
    desc: 'A curved piece of natural cork bark.',
    tip: 'Cork bark is textured, so it is easy to grip and makes a cozy hiding nook.',
  },
  plant: {
    kind: 'decor', name: 'Silk Plant (suction cup)', price: 5, cover: true, ground: false, h: 120, w: 110,
    desc: 'A leafy artificial plant that sticks anywhere on the walls.',
    tip: 'Place leaves near the top corners. They give him anchor points to spin his sleeping hammock.',
  },
  pothos: {
    kind: 'decor', name: 'Live Pothos Cutting', price: 9, cover: true, ground: true, h: 190, w: 120, humidity: 7,
    desc: 'A real, hardy pothos plant.',
    tip: 'Live plants gently raise humidity and make the enclosure feel natural.', unlock: 'day3',
  },
  moss: {
    kind: 'decor', name: 'Moss Clump', price: 4, ground: true, h: 34, w: 80, humidity: 6,
    desc: 'Soft green sphagnum moss.',
    tip: 'Moss holds moisture and slightly raises humidity. Keep it damp, not soggy.',
  },
  ledge: {
    kind: 'decor', name: 'Magnetic Feeding Ledge', price: 12, ground: false, h: 30, w: 90, ledge: true,
    desc: 'A little shelf that sticks to the wall. Food placed here stays put.',
    tip: 'Mealworms burrow into substrate and escape. A feeding ledge keeps them in view.', unlock: 'day2',
  },

  // ---------- Equipment ----------
  mister: {
    kind: 'equipment', name: 'Fine Mist Spray Bottle', price: 5,
    desc: 'Lets you mist the enclosure.',
    tip: 'Mist one side of the enclosure every day or two. He drinks the droplets! Avoid spraying him directly.',
  },
  led: {
    kind: 'equipment', name: 'LED Grow Light', price: 15,
    desc: 'A bright, cool LED light for the top of the enclosure.',
    tip: 'Jumping spiders are visual hunters that love bright light. LEDs give light without much heat.',
  },
  heat: {
    kind: 'equipment', name: 'Heat Lamp', price: 12, hazard: true,
    desc: 'A warm basking lamp. Handy later for keeping crickets warm.',
    tip: 'Not needed! Normal room temperature is fine for jumping spiders. Heat lamps can overheat and dry out small enclosures.',
  },
  panel: {
    kind: 'upgrade', name: 'Cork Background Panel', price: 18,
    desc: 'Covers the back wall in climbable cork.',
    tip: 'Turns the whole back wall into a climbing surface.', unlock: 'juvenile',
  },
  springtails: {
    kind: 'upgrade', name: 'Springtail Cleanup Crew', price: 10,
    desc: 'Tiny harmless critters that eat mold and leftovers.',
    tip: 'A "bioactive" cleanup crew eats mold and food scraps, so you clean less.', unlock: 'day5',
  },

  // ---------- Feeders ----------
  fruitflies: {
    kind: 'feeder', name: 'Fruit Fly Culture (×30)', price: 3, gives: { fruitfly: 30 },
    desc: 'Flightless fruit flies: tiny, harmless prey, perfect for spiderlings. Each feeding adds 3.',
    tip: 'Spiderlings need prey no bigger than their body. Flightless fruit flies are the classic first food.',
  },
  crickets: {
    kind: 'feeder', name: 'Crickets (×6)', price: 4, gives: { cricket: 6 },
    desc: 'Lively, nutritious prey for juveniles and adults.',
    tip: 'Too big for spiderlings. Never leave uneaten crickets in overnight, since they can bother or even bite a sleeping or molting spider.',
  },
  mealworms: {
    kind: 'feeder', name: 'Mealworms (×10)', price: 3, gives: { mealworm: 10 },
    desc: 'Easy to keep, filling, and a bit fatty. For juveniles and adults.',
    tip: 'Too big for spiderlings. Mealworms burrow into substrate if he ignores them, and feeding ledges help.',
  },
};

const SHOP_TABS = [
  { id: 'enclosure', label: 'Enclosures', kinds: ['enclosure'] },
  { id: 'substrate', label: 'Substrate', kinds: ['substrate'] },
  { id: 'decor', label: 'Decor', kinds: ['decor'] },
  { id: 'equipment', label: 'Gear', kinds: ['equipment', 'upgrade'] },
  { id: 'feeder', label: 'Feeders', kinds: ['feeder'] },
];

// size 0 = tiny prey a spiderling can handle; food can be per-stage
const FEEDERS = {
  fruitfly: { name: 'Fruit fly', plural: 'fruit flies', size: 0, perFeed: 3, food: [15, 8, 5, 3] },
  cricket: { name: 'Cricket', plural: 'crickets', size: 1, food: 34 },
  mealworm: { name: 'Mealworm', plural: 'mealworms', size: 1, food: 42 },
};

const FUTURE_FEATURES = [
  { id: 'mealworm-farm', name: 'Mealworm Farm', req: 'Raise your spider to Sub-adult', icon: '🪱',
    desc: 'Keep your own mealworm colony: oats, carrots, beetles, and a steady supply of food.' },
  { id: 'cricket-farm', name: 'Cricket Keeper', req: 'Raise your spider to Adult', icon: '🦗',
    desc: 'Breed crickets with egg-laying trays, warmth and gut-loading. A bigger challenge!' },
];

const CARE_GUIDE = [
  ['Enclosure', 'Jumping spiders live up high. Choose an enclosure that is taller than it is wide, with ventilation on top and a door on the front.'],
  ['Hammock', 'They sleep in a silk "hammock" spun in a high corner or between leaves. Give him anchor points near the top, and don\'t tear it down!'],
  ['Water', 'Mist one side of the enclosure every day or two. He drinks the droplets, so no water dish is needed.'],
  ['Humidity', 'Aim for moderate humidity (about 40–70%). Constantly soggy enclosures with poor airflow grow mold.'],
  ['Feeding', 'Prey should be no bigger than his body. Spiderlings eat flightless fruit flies; juveniles and adults can take small crickets and mealworms. A plump abdomen means he is full, so don\'t overfeed.'],
  ['Leftovers', 'Remove uneaten crickets. Spot-clean food leftovers (called "boluses"), which can grow mold.'],
  ['Molting', 'Before a molt he stops eating and seals himself in his hammock. Never feed during a molt, and don\'t disturb him. Wait a day after for his new fangs to harden.'],
  ['Light', 'Jumpers are visual hunters with amazing eyesight. Bright light (like an LED) keeps them active. Heat lamps aren\'t needed.'],
];
