// Turbo Sprocket GP: the numbers and names the whole game shares.
// Sunset Cove Circuit, eight karts, three laps, one very smug trophy.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60; // fixed simulation timestep, seconds
export const TOTAL_LAPS = 3;
export const KART_COUNT = 8;

export const TRACK = {
  halfWidth: 88, // asphalt half-width in world units
  kerbWidth: 16,
  samples: 1600, // centerline samples around the loop
};

// The eight racers. The player picks a paint on the title screen; the seven
// rivals keep theirs, so a colour always means the same driver.
export const RACERS = [
  { name: 'YOU', color: '#e63b2e', dark: '#8f1d14', helmet: '#ffd23f', skill: 1.0 },
  { name: 'JUNO', color: '#2e7de6', dark: '#174a8f', helmet: '#ffffff', skill: 0.985 },
  { name: 'PIP', color: '#37b24d', dark: '#1e6b2d', helmet: '#ffe066', skill: 0.972 },
  { name: 'ZARA', color: '#9b3de6', dark: '#5b1e8f', helmet: '#ffd6ff', skill: 0.99 },
  { name: 'MILO', color: '#f08c00', dark: '#92550a', helmet: '#343a40', skill: 0.965 },
  { name: 'NOVA', color: '#e64980', dark: '#8f2450', helmet: '#c5f6fa', skill: 0.978 },
  { name: 'BRAM', color: '#12b5a5', dark: '#0a6b62', helmet: '#fff3bf', skill: 0.958 },
  { name: 'FELIX', color: '#f2f2f2', dark: '#868e96', helmet: '#e63b2e', skill: 0.969 },
];

export const PLAYER_PAINTS = [
  { name: 'Crimson', color: '#e63b2e', dark: '#8f1d14', helmet: '#ffd23f' },
  { name: 'Cobalt', color: '#2e7de6', dark: '#174a8f', helmet: '#ffffff' },
  { name: 'Lime', color: '#66a80f', dark: '#3d6607', helmet: '#fff3bf' },
  { name: 'Plum', color: '#9b3de6', dark: '#5b1e8f', helmet: '#ffd6ff' },
  { name: 'Tangerine', color: '#f08c00', dark: '#92550a', helmet: '#343a40' },
];

export const DIFFICULTIES = [
  { name: 'Cruise', aiSpeed: 0.93, rubber: 0.03 },
  { name: 'Grand Prix', aiSpeed: 0.985, rubber: 0.055 },
  { name: 'Turbo', aiSpeed: 1.03, rubber: 0.075 },
];

// Item kinds. Weights shift with race position in items.js: leaders get
// defence, stragglers get the comeback tools.
export const ITEMS = {
  boost: { label: 'TURBO CAN', icon: '»', color: '#ff922b' },
  slick: { label: 'SOAP SLICK', icon: '~', color: '#4dabf7' },
  shield: { label: 'BUBBLE SHIELD', icon: 'o', color: '#63e6be' },
  rocket: { label: 'HOMING ROCKET', icon: '▲', color: '#ff6b6b' },
};

export const KART = {
  radius: 17,
  topSpeed: 430, // world units per second on asphalt
  boostSpeed: 590,
  offroadSpeed: 215,
  dirtSpeed: 330, // the sandy shortcut is quicker than grass, slower than road
  accel: 340,
  brake: 520,
  reverseSpeed: 130,
  turnRate: 2.55, // radians per second at full lock
  grip: 9.5, // lateral velocity killed per second; drifting lowers it
  driftGrip: 2.1,
};

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return n + 'th';
}

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
