export type GameState = 'MENU' | 'PLAYING' | 'GAMEOVER';

export interface ScoreData {
  score: number;
  level: number;
  accuracy: number;
}

export interface HighScore {
  name: string;
  score: number;
  date: string;
  level: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Velocity {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  position: Point;
  velocity: Velocity;
  radius: number;
  angle: number;
  dead: boolean;
}

export interface Ship extends Entity {
  rotation: number;
  thrusting: boolean;
  cooldown: number;
  invulnerable: number; // frames
  shieldTimer: number; // frames (0 = no shield)
  hasRearCannon: boolean;
}

export interface SpaceStation extends Entity {
  cooldown: number;
  targetId: string | null;
}

export interface Saucer extends Entity {
  direction: number; // 1 for right, -1 for left
  nextShot: number;
  accuracyError: number; // Radians of error when shooting
}

export interface PowerUp extends Entity {
  type: 'SHIELD';
  life: number;
  hue: number; // For color cycling
}

export interface Asteroid extends Entity {
  size: 'LARGE' | 'MEDIUM' | 'SMALL';
  rotationSpeed: number;
  points: Point[]; // Polygon shape vertices (relative to center)
}

export interface Bullet extends Entity {
  life: number;
  color?: string;
  source: 'SHIP' | 'STATION' | 'SAUCER';
}

export interface Particle extends Entity {
  life: number;
  color?: string;
}

export interface GameStats {
    score: number;
    lives: number;
    level: number;
    shotsFired: number;
    shotsHit: number;
}