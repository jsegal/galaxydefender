// Canvas
export const FPS = 60;

// Ship
export const SHIP_SIZE = 15;
export const SHIP_THRUST = 0.15;
export const SHIP_TURN_SPEED = 0.08; // Radians per frame
export const SHIP_FRICTION = 0.99;
export const SHIP_INVULNERABILITY = 180; // frames (3 seconds at 60fps)

// Powerups
export const SHIELD_DURATION = 3600; // 60 seconds * 60 fps
export const POWERUP_SIZE = 15;
export const POWERUP_SPAWN_RATE = 1800; // Average frames between spawn checks (30s)
export const POWERUP_LIFE = 600; // Disappears after 10 seconds if not shot

// Upgrades / Thresholds
export const SCORE_FOR_STATION = 5000;
// Rear cannon is now unlocked by killing a saucer

// Space Station
export const STATION_SIZE = 20;
export const STATION_SPEED = 0.5;
export const STATION_COOLDOWN = 40; // Fires slower than ship
export const STATION_RANGE = 400; // How far it can see

// Saucer (Enemy Ship)
export const SAUCER_SCORE = 1000;
export const SAUCER_SIZE = 15;
export const SAUCER_SPEED = 2.5;
export const SAUCER_SPAWN_RATE = 1000; // Base frames between potential spawns
export const SAUCER_SHOT_COOLDOWN = 120; // Fire every 2 seconds

// Weapons
export const BULLET_SPEED = 7;
export const BULLET_LIFE = 50; // frames
export const BULLET_COOLDOWN = 10; // frames

// Asteroids
export const ASTEROID_NUM = 3; // Starting number
export const ASTEROID_SIZE_LARGE = 50;
export const ASTEROID_SIZE_MEDIUM = 25;
export const ASTEROID_SIZE_SMALL = 12;
export const ASTEROID_SPEED = 1.5;
export const ASTEROID_VERTICES = 10; // Jaggeredness
export const ASTEROID_JAGGED = 0.4; // 0 = none, 1 = lots

// Scoring
export const SCORE_LARGE = 20;
export const SCORE_MEDIUM = 50;
export const SCORE_SMALL = 100;
export const EXTRA_LIFE_SCORE = 10000;

// Colors
export const COLOR_ACCENT = '#4ade80'; // tailwind green-400
export const COLOR_BG = '#000000';