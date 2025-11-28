import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  FPS, SHIP_SIZE, SHIP_THRUST, SHIP_TURN_SPEED, SHIP_FRICTION, SHIP_INVULNERABILITY,
  BULLET_SPEED, BULLET_LIFE, BULLET_COOLDOWN,
  ASTEROID_NUM, ASTEROID_SIZE_LARGE, ASTEROID_SIZE_MEDIUM, ASTEROID_SIZE_SMALL, 
  ASTEROID_SPEED, ASTEROID_JAGGED, ASTEROID_VERTICES,
  SCORE_LARGE, SCORE_MEDIUM, SCORE_SMALL, EXTRA_LIFE_SCORE,
  COLOR_ACCENT,
  SCORE_FOR_STATION,
  STATION_SIZE, STATION_SPEED, STATION_COOLDOWN, STATION_RANGE,
  SAUCER_SCORE, SAUCER_SIZE, SAUCER_SPEED, SAUCER_SPAWN_RATE, SAUCER_SHOT_COOLDOWN,
  SHIELD_DURATION, POWERUP_SIZE, POWERUP_SPAWN_RATE, POWERUP_LIFE
} from '../constants';
import { 
  Ship, Asteroid, Bullet, Particle, GameStats, Point, SpaceStation, Saucer, PowerUp, Entity 
} from '../types';

interface GameCanvasProps {
  onGameOver: (score: number, level: number, shotsFired: number, shotsHit: number) => void;
  audioContext: AudioContext | null;
  isAttractMode?: boolean;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ onGameOver, audioContext, isAttractMode = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  
  // Audio Refs
  const sirenRef = useRef<{ source: OscillatorNode, lfo: OscillatorNode, gain: GainNode } | null>(null);

  // Game Entities
  const ship = useRef<Ship>({
    id: 'ship',
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    rotation: -Math.PI / 2,
    radius: SHIP_SIZE,
    angle: 0,
    dead: false,
    thrusting: false,
    cooldown: 0,
    invulnerable: 0,
    shieldTimer: 0,
    hasRearCannon: false
  });

  const asteroids = useRef<Asteroid[]>([]);
  const bullets = useRef<Bullet[]>([]);
  const particles = useRef<Particle[]>([]);
  const station = useRef<SpaceStation>({
    id: 'station',
    position: { x: -100, y: -100 }, // Off screen initially
    velocity: { x: 0, y: 0 },
    radius: STATION_SIZE,
    angle: 0,
    dead: true,
    cooldown: 0,
    targetId: null
  });

  const saucer = useRef<Saucer>({
    id: 'saucer',
    position: { x: -100, y: -100 },
    velocity: { x: 0, y: 0 },
    radius: SAUCER_SIZE,
    angle: 0,
    dead: true,
    direction: 1,
    nextShot: 0,
    accuracyError: 0
  });

  const powerup = useRef<PowerUp>({
    id: 'powerup',
    position: { x: -100, y: -100 },
    velocity: { x: 0, y: 0 },
    radius: POWERUP_SIZE,
    angle: 0,
    dead: true,
    type: 'SHIELD',
    life: 0,
    hue: 0
  });

  const stats = useRef<GameStats>({
    score: 0,
    lives: 3,
    level: 1,
    shotsFired: 0,
    shotsHit: 0
  });

  const messageRef = useRef<{ text: string, opacity: number }>({ text: '', opacity: 0 });

  // Input State
  const keys = useRef<{ [key: string]: boolean }>({});

  const showMessage = (text: string) => {
    messageRef.current = { text, opacity: 1 };
  };

  const createAsteroids = (num: number, level: number) => {
    const newAsteroids: Asteroid[] = [];
    const canvas = canvasRef.current;
    if (!canvas) return [];

    // Increase speed slightly per level
    const speedMultiplier = 1 + (level * 0.1);

    for (let i = 0; i < num; i++) {
      let x, y;
      // Don't spawn on ship
      do {
        x = Math.random() * canvas.width;
        y = Math.random() * canvas.height;
      } while (dist({x, y}, ship.current.position) < 100);

      newAsteroids.push(createAsteroid(x, y, ASTEROID_SIZE_LARGE, 'LARGE', speedMultiplier));
    }
    return newAsteroids;
  };

  const createAsteroid = (x: number, y: number, r: number, size: Asteroid['size'], speedMult: number): Asteroid => {
    const angle = Math.random() * Math.PI * 2;
    const speed = ASTEROID_SPEED * speedMult * Math.random(); 
    
    // Create random polygon shape
    const points: Point[] = [];
    const numVerts = ASTEROID_VERTICES;
    for(let i=0; i<numVerts; i++) {
        const a = (i / numVerts) * Math.PI * 2 + angle;
        // Jaggedness
        const jag = 1 + (Math.random() * 2 - 1) * ASTEROID_JAGGED;
        points.push({
            x: Math.cos(a) * r * jag,
            y: Math.sin(a) * r * jag
        });
    }

    return {
      id: Math.random().toString(),
      position: { x, y },
      velocity: {
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed
      },
      radius: r,
      angle: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.1,
      dead: false,
      size,
      points
    };
  };

  const initGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    ship.current = {
      ...ship.current,
      position: { x: canvas.width / 2, y: canvas.height / 2 },
      velocity: { x: 0, y: 0 },
      rotation: -Math.PI / 2,
      dead: false,
      invulnerable: SHIP_INVULNERABILITY,
      shieldTimer: 0,
      hasRearCannon: false
    };

    stats.current = {
      score: 0,
      lives: isAttractMode ? 999 : 3, // Virtually infinite in attract
      level: 1,
      shotsFired: 0,
      shotsHit: 0
    };

    asteroids.current = createAsteroids(ASTEROID_NUM, 1);
    bullets.current = [];
    particles.current = [];
    
    // Reset entities
    station.current.dead = true;
    saucer.current.dead = true;
    powerup.current.dead = true;
    
    messageRef.current = { text: '', opacity: 0 };
    stopSiren();
  };

  const respawnShip = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    ship.current.position = { x: canvas.width / 2, y: canvas.height / 2 };
    ship.current.velocity = { x: 0, y: 0 };
    ship.current.rotation = -Math.PI / 2;
    ship.current.dead = false;
    ship.current.invulnerable = SHIP_INVULNERABILITY;
    ship.current.shieldTimer = 0; // Lost shield on death
  };

  // Sound Effects
  const playSound = (type: 'SHOOT' | 'EXPLODE' | 'THRUST' | 'SAUCER_SHOT' | 'POWERUP') => {
    if (!audioContext || audioContext.state === 'suspended' || isAttractMode) return;
    
    const ctx = audioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    const now = ctx.currentTime;

    if (type === 'SHOOT') {
      osc.type = 'square'; // Classic NES-like shot
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
      
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'EXPLODE') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, now);
      osc.frequency.exponentialRampToValueAtTime(10, now + 0.3);
      
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'THRUST') {
      // Noise buffer for thrust is better but hard to generate on fly without buffer
      // Use low triangle
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(50, now);
      
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'SAUCER_SHOT') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.linearRampToValueAtTime(800, now + 0.15);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
    } else if (type === 'POWERUP') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(800, now + 0.1);
        osc.frequency.linearRampToValueAtTime(1200, now + 0.2);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
  };

  const startSiren = () => {
      if (!audioContext || sirenRef.current || isAttractMode) return;
      
      const ctx = audioContext;
      const source = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const masterGain = ctx.createGain();

      // Siren tone
      source.type = 'sawtooth';
      source.frequency.value = 200; 

      // LFO for warble
      lfo.type = 'sine';
      lfo.frequency.value = 4; // 4 Hz warble
      lfoGain.gain.value = 50; // Modulate pitch by +/- 50Hz

      lfo.connect(lfoGain);
      lfoGain.connect(source.frequency);
      
      source.connect(masterGain);
      masterGain.connect(ctx.destination);
      
      masterGain.gain.value = 0.05; // Low volume background

      source.start();
      lfo.start();

      sirenRef.current = { source, lfo, gain: masterGain };
  };

  const stopSiren = () => {
      if (sirenRef.current) {
          try {
            sirenRef.current.source.stop();
            sirenRef.current.lfo.stop();
            sirenRef.current.source.disconnect();
          } catch(e) {}
          sirenRef.current = null;
      }
  };

  const createExplosion = (x: number, y: number, color: string = 'white', num: number = 10) => {
    for (let i = 0; i < num; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 3;
      particles.current.push({
        id: Math.random().toString(),
        position: { x, y },
        velocity: {
          x: Math.cos(angle) * speed,
          y: Math.sin(angle) * speed
        },
        life: 30 + Math.random() * 20,
        radius: Math.random() * 2,
        angle: 0,
        dead: false,
        color
      });
    }
  };

  const dist = (p1: Point, p2: Point) => {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  };

  // ---------------- GAME LOOP UPDATE ---------------- //
  const update = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // --- Message Fader ---
    if (messageRef.current.opacity > 0) {
        messageRef.current.opacity -= 0.01;
    }

    // --- Space Station Logic ---
    // Spawn check
    if (station.current.dead && stats.current.score >= SCORE_FOR_STATION && !stats.current.gameOver && !isAttractMode) {
         showMessage("ORBITAL STATION DEPLOYED");
         station.current = {
             ...station.current,
             dead: false,
             position: { x: Math.random() * canvas.width, y: -50 }, // Fly in from top
             velocity: { x: (Math.random() - 0.5) * STATION_SPEED, y: STATION_SPEED * 0.5 }
         };
    }

    if (!station.current.dead) {
        // Move
        station.current.position.x += station.current.velocity.x;
        station.current.position.y += station.current.velocity.y;
        
        // Wrap
        if (station.current.position.x < 0) station.current.position.x += canvas.width;
        if (station.current.position.x > canvas.width) station.current.position.x -= canvas.width;
        if (station.current.position.y < 0) station.current.position.y += canvas.height;
        if (station.current.position.y > canvas.height) station.current.position.y -= canvas.height;

        // Targeting AI
        let nearestAsteroid: Asteroid | null = null;
        let minDist = STATION_RANGE;

        asteroids.current.forEach(a => {
            const d = dist(station.current.position, a.position);
            if (d < minDist) {
                minDist = d;
                nearestAsteroid = a;
            }
        });

        // Fire
        if (nearestAsteroid && station.current.cooldown <= 0) {
            const dx = nearestAsteroid.position.x - station.current.position.x;
            const dy = nearestAsteroid.position.y - station.current.position.y;
            const angle = Math.atan2(dy, dx);
            
            bullets.current.push({
                id: Math.random().toString(),
                position: { ...station.current.position },
                velocity: {
                    x: Math.cos(angle) * BULLET_SPEED,
                    y: Math.sin(angle) * BULLET_SPEED
                },
                life: BULLET_LIFE,
                radius: 2,
                angle: 0,
                dead: false,
                source: 'STATION',
                color: 'cyan'
            });
            station.current.cooldown = STATION_COOLDOWN;
            playSound('SHOOT');
        }
        if (station.current.cooldown > 0) station.current.cooldown--;
    }

    // --- Power Up Logic ---
    // Spawn Check
    if (powerup.current.dead && !isAttractMode) {
        // Only spawn if no shield currently active
        if (ship.current.shieldTimer <= 0 && Math.random() * POWERUP_SPAWN_RATE < 1) {
             powerup.current = {
                 ...powerup.current,
                 dead: false,
                 position: { 
                     x: Math.random() > 0.5 ? 0 : canvas.width, 
                     y: Math.random() * canvas.height 
                 },
                 velocity: { 
                     x: (Math.random() - 0.5) * 1, 
                     y: (Math.random() - 0.5) * 1 
                 },
                 life: POWERUP_LIFE
             };
        }
    }
    if (!powerup.current.dead) {
        powerup.current.position.x += powerup.current.velocity.x;
        powerup.current.position.y += powerup.current.velocity.y;
        powerup.current.angle += 0.05;
        powerup.current.hue = (powerup.current.hue + 5) % 360;
        powerup.current.life--;
        if (powerup.current.life <= 0) powerup.current.dead = true;
        
        // Wrap
        if (powerup.current.position.x < 0) powerup.current.position.x += canvas.width;
        else if (powerup.current.position.x > canvas.width) powerup.current.position.x -= canvas.width;
        if (powerup.current.position.y < 0) powerup.current.position.y += canvas.height;
        else if (powerup.current.position.y > canvas.height) powerup.current.position.y -= canvas.height;
    }


    // --- Saucer Logic ---
    const spawnSaucer = () => {
        // Spawn more aggressively in Attract Mode
        const shouldSpawn = saucer.current.dead && (stats.current.level >= 2 || isAttractMode) && !stats.current.gameOver;
        const rate = isAttractMode ? 200 : SAUCER_SPAWN_RATE; // Frequent in attract

        if (shouldSpawn) {
             if (Math.random() * rate < 1) {
                 const startLeft = Math.random() > 0.5;
                 saucer.current = {
                     id: Math.random().toString(),
                     position: { 
                         x: startLeft ? 0 : canvas.width, 
                         y: Math.random() * (canvas.height * 0.8) + (canvas.height * 0.1) 
                     },
                     velocity: { 
                         x: (startLeft ? 1 : -1) * SAUCER_SPEED, 
                         y: (Math.random() - 0.5) // Slight drift
                     },
                     radius: SAUCER_SIZE,
                     angle: 0,
                     dead: false,
                     direction: startLeft ? 1 : -1,
                     nextShot: SAUCER_SHOT_COOLDOWN,
                     accuracyError: 0
                 };
                 if (!isAttractMode) startSiren();
             }
        }
    };
    spawnSaucer();

    if (!saucer.current.dead) {
        saucer.current.position.x += saucer.current.velocity.x;
        saucer.current.position.y += saucer.current.velocity.y;
        
        // Despawn if leaves screen
        if (saucer.current.position.x < -50 || saucer.current.position.x > canvas.width + 50) {
            saucer.current.dead = true;
            stopSiren();
        }

        // Shooting
        saucer.current.nextShot--;
        if (saucer.current.nextShot <= 0 && !ship.current.dead) {
            // Aim at ship
            const dx = ship.current.position.x - saucer.current.position.x;
            const dy = ship.current.position.y - saucer.current.position.y;
            let angle = Math.atan2(dy, dx);
            
            // Add error based on difficulty (Attract mode = inaccurate to look cool but not instant kill)
            const error = (Math.random() - 0.5) * (isAttractMode ? 1.0 : 0.5); 
            angle += error;

            bullets.current.push({
                id: Math.random().toString(),
                position: { ...saucer.current.position },
                velocity: {
                    x: Math.cos(angle) * BULLET_SPEED * 0.8, // Slightly slower enemy bullets
                    y: Math.sin(angle) * BULLET_SPEED * 0.8
                },
                life: BULLET_LIFE,
                radius: 3, // Larger bullets
                angle: 0,
                dead: false,
                source: 'SAUCER',
                color: 'fuchsia'
            });
            playSound('SAUCER_SHOT');
            saucer.current.nextShot = SAUCER_SHOT_COOLDOWN;
        }
    } else {
        stopSiren();
    }


    // --- Ship Logic ---
    if (ship.current.dead) {
      if (ship.current.invulnerable > 0) {
        ship.current.invulnerable--;
      } else {
        // Time to respawn?
        if (stats.current.lives > 0) {
           respawnShip();
        } else if (isAttractMode) {
           respawnShip(); // Infinite loop
        } else {
            // Actually Game Over
           stats.current.gameOver = true;
           onGameOver(stats.current.score, stats.current.level, stats.current.shotsFired, stats.current.shotsHit);
           // Stop loop
           return; 
        }
      }
    } else {
      // Input Handling or AI
      if (isAttractMode) {
          // --- AI PILOT ---
          // Target priority: Saucer -> Nearest Large Asteroid
          let target: Point | null = null;
          
          if (!saucer.current.dead) {
              target = saucer.current.position;
          } else {
              // Find nearest asteroid
              let minD = 10000;
              asteroids.current.forEach(a => {
                  const d = dist(ship.current.position, a.position);
                  if (d < minD) {
                      minD = d;
                      target = a.position;
                  }
              });
          }

          if (target) {
              const dx = target.x - ship.current.position.x;
              const dy = target.y - ship.current.position.y;
              const targetAngle = Math.atan2(dy, dx);
              
              // Normalize angles
              let diff = targetAngle - ship.current.rotation;
              while (diff < -Math.PI) diff += Math.PI * 2;
              while (diff > Math.PI) diff -= Math.PI * 2;

              // Turn
              if (diff > 0.1) ship.current.rotation += SHIP_TURN_SPEED;
              else if (diff < -0.1) ship.current.rotation -= SHIP_TURN_SPEED;

              // Thrust if far and looking roughly at it
              const d = Math.sqrt(dx*dx + dy*dy);
              if (d > 200 && Math.abs(diff) < 1) {
                  ship.current.thrusting = true;
              } else {
                  ship.current.thrusting = false;
              }

              // Fire if aimed
              if (Math.abs(diff) < 0.2 && ship.current.cooldown <= 0) {
                   fireBullet();
              }
          } else {
              // No targets? Just drift
              ship.current.thrusting = false;
              ship.current.rotation += 0.01;
          }

      } else {
          // --- HUMAN INPUT ---
          if (keys.current['ArrowUp']) {
            ship.current.thrusting = true;
          } else {
            ship.current.thrusting = false;
          }

          if (keys.current['ArrowLeft']) {
            ship.current.rotation -= SHIP_TURN_SPEED;
          }
          if (keys.current['ArrowRight']) {
            ship.current.rotation += SHIP_TURN_SPEED;
          }

          if (keys.current[' '] && ship.current.cooldown <= 0) {
            fireBullet();
          }
      }

      // Physics
      if (ship.current.thrusting) {
        ship.current.velocity.x += Math.cos(ship.current.rotation) * SHIP_THRUST;
        ship.current.velocity.y += Math.sin(ship.current.rotation) * SHIP_THRUST;
        // Playing thrust sound in loop is tricky, usually done on keydown/up event for loop start/stop
        // For simplicity, we just play short thrust blips or rely on visual
      }

      ship.current.position.x += ship.current.velocity.x;
      ship.current.position.y += ship.current.velocity.y;

      // Friction
      ship.current.velocity.x *= SHIP_FRICTION;
      ship.current.velocity.y *= SHIP_FRICTION;

      // Screen Wrap
      if (ship.current.position.x < 0) ship.current.position.x += canvas.width;
      else if (ship.current.position.x > canvas.width) ship.current.position.x -= canvas.width;
      
      if (ship.current.position.y < 0) ship.current.position.y += canvas.height;
      else if (ship.current.position.y > canvas.height) ship.current.position.y -= canvas.height;

      // Cooldowns
      if (ship.current.cooldown > 0) ship.current.cooldown--;
      if (ship.current.invulnerable > 0) ship.current.invulnerable--;
      if (ship.current.shieldTimer > 0) ship.current.shieldTimer--;

    }

    // --- Bullets Update ---
    bullets.current.forEach(b => {
      b.position.x += b.velocity.x;
      b.position.y += b.velocity.y;
      b.life--;
      if (b.life <= 0) b.dead = true;

      // Wrap bullets
      if (b.position.x < 0) b.position.x += canvas.width;
      else if (b.position.x > canvas.width) b.position.x -= canvas.width;
      if (b.position.y < 0) b.position.y += canvas.height;
      else if (b.position.y > canvas.height) b.position.y -= canvas.height;
    });
    bullets.current = bullets.current.filter(b => !b.dead);

    // --- Asteroids Update ---
    if (asteroids.current.length === 0) {
      // Next Level
      stats.current.level++;
      asteroids.current = createAsteroids(ASTEROID_NUM + stats.current.level - 1, stats.current.level);
      // In attract mode, just respawn
    }

    asteroids.current.forEach(a => {
      a.position.x += a.velocity.x;
      a.position.y += a.velocity.y;
      a.angle += a.rotationSpeed;

      // Wrap
      if (a.position.x < 0) a.position.x += canvas.width;
      else if (a.position.x > canvas.width) a.position.x -= canvas.width;
      if (a.position.y < 0) a.position.y += canvas.height;
      else if (a.position.y > canvas.height) a.position.y -= canvas.height;
    });


    // --- Collision Detection ---
    checkCollisions();

    // --- Particles Update ---
    particles.current.forEach(p => {
      p.position.x += p.velocity.x;
      p.position.y += p.velocity.y;
      p.life--;
      if (p.life <= 0) p.dead = true;
    });
    particles.current = particles.current.filter(p => !p.dead);


    // --- Draw ---
    draw();

    requestRef.current = requestAnimationFrame(update);
  };

  const fireBullet = () => {
    stats.current.shotsFired++;
    
    // Front Shot
    bullets.current.push({
      id: Math.random().toString(),
      position: { ...ship.current.position },
      velocity: {
        x: Math.cos(ship.current.rotation) * BULLET_SPEED,
        y: Math.sin(ship.current.rotation) * BULLET_SPEED
      },
      life: BULLET_LIFE,
      radius: 2,
      angle: 0,
      dead: false,
      source: 'SHIP'
    });

    // Rear Shot (if upgrade active)
    if (ship.current.hasRearCannon) {
        bullets.current.push({
            id: Math.random().toString(),
            position: { ...ship.current.position },
            velocity: {
              x: Math.cos(ship.current.rotation + Math.PI) * BULLET_SPEED,
              y: Math.sin(ship.current.rotation + Math.PI) * BULLET_SPEED
            },
            life: BULLET_LIFE,
            radius: 2,
            angle: 0,
            dead: false,
            source: 'SHIP',
            color: 'fuchsia'
          });
    }

    ship.current.cooldown = BULLET_COOLDOWN;
    playSound('SHOOT');
  };

  const checkCollisions = () => {
    const isShielded = ship.current.shieldTimer > 0;

    // 1. Bullets hit Asteroids / Saucer / Powerup
    bullets.current.forEach(b => {
      // Hit Asteroid
      asteroids.current.forEach(a => {
        if (dist(b.position, a.position) < a.radius + b.radius) {
           // Boom
           b.dead = true;
           destroyAsteroid(a);
           stats.current.shotsHit++;
        }
      });

      // Hit Saucer (only Player or Station bullets)
      if (!saucer.current.dead && b.source !== 'SAUCER') {
          if (dist(b.position, saucer.current.position) < saucer.current.radius + b.radius) {
              b.dead = true;
              saucer.current.dead = true;
              stopSiren();
              stats.current.score += SAUCER_SCORE;
              createExplosion(saucer.current.position.x, saucer.current.position.y, 'fuchsia', 20);
              playSound('EXPLODE');
              stats.current.shotsHit++;

              // Unlock Rear Cannon!
              if (!ship.current.hasRearCannon && !isAttractMode) {
                  ship.current.hasRearCannon = true;
                  showMessage("REAR CANNON ACQUIRED");
              }
          }
      }

      // Hit Powerup
      if (!powerup.current.dead && b.source === 'SHIP') {
          if (dist(b.position, powerup.current.position) < powerup.current.radius + b.radius) {
              b.dead = true;
              powerup.current.dead = true;
              ship.current.shieldTimer = SHIELD_DURATION;
              createExplosion(powerup.current.position.x, powerup.current.position.y, 'cyan', 20);
              playSound('POWERUP');
              showMessage("SHIELDS ACTIVE (60S)");
          }
      }

      // Hit Player (Enemy bullets)
      if (!ship.current.dead && ship.current.invulnerable <= 0 && !isShielded && b.source === 'SAUCER') {
           if (dist(b.position, ship.current.position) < ship.current.radius + b.radius) {
               b.dead = true;
               killShip();
           }
      }
    });

    // 2. Ship hits Asteroid or Saucer
    if (!ship.current.dead && ship.current.invulnerable <= 0 && !isShielded) {
        // Asteroids
        asteroids.current.forEach(a => {
            if (dist(ship.current.position, a.position) < ship.current.radius + a.radius) {
                killShip();
                // Asteroid survives? Or breaks? Classic asteroids: asteroid breaks too.
                destroyAsteroid(a); 
            }
        });
        
        // Saucer
        if (!saucer.current.dead && dist(ship.current.position, saucer.current.position) < ship.current.radius + saucer.current.radius) {
            killShip();
            saucer.current.dead = true;
            stopSiren();
            createExplosion(saucer.current.position.x, saucer.current.position.y, 'fuchsia');
        }
    }
  };

  const killShip = () => {
      ship.current.dead = true;
      // In attract mode, short timer. In game, longer.
      ship.current.invulnerable = isAttractMode ? 60 : 180; 
      createExplosion(ship.current.position.x, ship.current.position.y, 'green', 20);
      playSound('EXPLODE');
      stats.current.lives--;
  };

  const destroyAsteroid = (a: Asteroid) => {
    a.dead = true;
    createExplosion(a.position.x, a.position.y);
    playSound('EXPLODE');

    let points = 0;
    if (a.size === 'LARGE') {
        points = SCORE_LARGE;
        // Split
        asteroids.current.push(createAsteroid(a.position.x, a.position.y, ASTEROID_SIZE_MEDIUM, 'MEDIUM', 1));
        asteroids.current.push(createAsteroid(a.position.x, a.position.y, ASTEROID_SIZE_MEDIUM, 'MEDIUM', 1));
    } else if (a.size === 'MEDIUM') {
        points = SCORE_MEDIUM;
        asteroids.current.push(createAsteroid(a.position.x, a.position.y, ASTEROID_SIZE_SMALL, 'SMALL', 1));
        asteroids.current.push(createAsteroid(a.position.x, a.position.y, ASTEROID_SIZE_SMALL, 'SMALL', 1));
    } else {
        points = SCORE_SMALL;
    }

    stats.current.score += points;
    asteroids.current = asteroids.current.filter(ast => !ast.dead);
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // --- Message ---
    if (messageRef.current.opacity > 0) {
        ctx.save();
        ctx.globalAlpha = messageRef.current.opacity;
        ctx.fillStyle = COLOR_ACCENT;
        ctx.font = '20px "Press Start 2P"';
        ctx.textAlign = 'center';
        ctx.fillText(messageRef.current.text, canvas.width / 2, canvas.height / 3);
        ctx.restore();
    }

    // --- Ship ---
    if (!ship.current.dead) {
      // In Attract Mode, don't blink/fade for invulnerability, so it's always visible
      const isVisible = isAttractMode || ship.current.invulnerable % 10 < 5;
      
      if (isVisible) {
          ctx.save();
          ctx.translate(ship.current.position.x, ship.current.position.y);
          ctx.rotate(ship.current.rotation);
          
          // Shield
          if (ship.current.shieldTimer > 0) {
              ctx.strokeStyle = `rgba(0, 255, 255, ${0.5 + Math.random() * 0.5})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(0, 0, SHIP_SIZE + 5, 0, Math.PI * 2);
              ctx.stroke();
          }

          ctx.strokeStyle = 'white';
          ctx.lineWidth = 2;
          ctx.beginPath();
          // Nose
          ctx.moveTo(SHIP_SIZE, 0);
          // Left Rear
          ctx.lineTo(-SHIP_SIZE, SHIP_SIZE * 0.7);
          // Notch
          ctx.lineTo(-SHIP_SIZE * 0.5, 0);
          // Right Rear
          ctx.lineTo(-SHIP_SIZE, -SHIP_SIZE * 0.7);
          ctx.closePath();
          ctx.stroke();

          // Rear Cannon Visual
          if (ship.current.hasRearCannon) {
              ctx.strokeStyle = 'fuchsia';
              ctx.beginPath();
              ctx.moveTo(-SHIP_SIZE * 0.5, 0);
              ctx.lineTo(-SHIP_SIZE - 5, 0);
              ctx.stroke();
          }

          // Thrust flame
          if (ship.current.thrusting) {
            ctx.strokeStyle = 'orange';
            ctx.beginPath();
            ctx.moveTo(-SHIP_SIZE * 0.5, 0);
            ctx.lineTo(-SHIP_SIZE * 1.5, 0);
            ctx.stroke();
          }

          ctx.restore();
      }
    }

    // --- Space Station ---
    if (!station.current.dead) {
        ctx.save();
        ctx.translate(station.current.position.x, station.current.position.y);
        ctx.strokeStyle = 'cyan';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, STATION_SIZE, 0, Math.PI * 2);
        ctx.moveTo(-STATION_SIZE, 0);
        ctx.lineTo(STATION_SIZE, 0);
        ctx.moveTo(0, -STATION_SIZE);
        ctx.lineTo(0, STATION_SIZE);
        ctx.stroke();
        ctx.restore();
    }

    // --- Saucer ---
    if (!saucer.current.dead) {
        ctx.save();
        ctx.translate(saucer.current.position.x, saucer.current.position.y);
        ctx.strokeStyle = 'fuchsia';
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Top hat
        ctx.moveTo(-SAUCER_SIZE * 0.5, -SAUCER_SIZE * 0.5);
        ctx.lineTo(SAUCER_SIZE * 0.5, -SAUCER_SIZE * 0.5);
        ctx.lineTo(SAUCER_SIZE * 0.2, -SAUCER_SIZE);
        ctx.lineTo(-SAUCER_SIZE * 0.2, -SAUCER_SIZE);
        ctx.closePath();
        // Body
        ctx.moveTo(-SAUCER_SIZE, 0);
        ctx.lineTo(SAUCER_SIZE, 0);
        ctx.lineTo(SAUCER_SIZE * 0.5, SAUCER_SIZE * 0.5);
        ctx.lineTo(-SAUCER_SIZE * 0.5, SAUCER_SIZE * 0.5);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
    }

    // --- PowerUp ---
    if (!powerup.current.dead) {
        ctx.save();
        ctx.translate(powerup.current.position.x, powerup.current.position.y);
        ctx.rotate(powerup.current.angle);
        ctx.strokeStyle = `hsl(${powerup.current.hue}, 100%, 50%)`;
        ctx.lineWidth = 2;
        ctx.strokeRect(-POWERUP_SIZE/2, -POWERUP_SIZE/2, POWERUP_SIZE, POWERUP_SIZE);
        ctx.restore();
    }

    // --- Asteroids ---
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    asteroids.current.forEach(a => {
      ctx.save();
      ctx.translate(a.position.x, a.position.y);
      ctx.rotate(a.angle);
      ctx.beginPath();
      a.points.forEach((p, i) => {
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    });

    // --- Bullets ---
    bullets.current.forEach(b => {
      ctx.fillStyle = b.color || 'white';
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    // --- Particles ---
    particles.current.forEach(p => {
      ctx.fillStyle = p.color || 'white';
      ctx.globalAlpha = p.life / 50;
      ctx.beginPath();
      ctx.arc(p.position.x, p.position.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // --- HUD (Hide in Attract Mode) ---
    if (!isAttractMode) {
        ctx.font = '20px "Press Start 2P"';
        ctx.fillStyle = COLOR_ACCENT;
        
        // Score
        ctx.textAlign = 'left';
        ctx.fillText(`${stats.current.score}`, 20, 40);
        
        // Lives
        ctx.textAlign = 'left';
        for (let i = 0; i < stats.current.lives; i++) {
            // Draw mini ships
            const x = 20 + i * 25;
            const y = 70;
            ctx.strokeStyle = COLOR_ACCENT;
            ctx.beginPath();
            ctx.moveTo(x, y - 10);
            ctx.lineTo(x - 8, y + 10);
            ctx.lineTo(x + 8, y + 10);
            ctx.closePath();
            ctx.stroke();
        }

        // Level
        ctx.textAlign = 'right';
        ctx.fillText(`WAVE ${stats.current.level}`, canvas.width - 20, 40);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initGame();
      requestRef.current = requestAnimationFrame(update);
    }

    const handleResize = () => {
      if (canvas) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      keys.current[e.key] = true;
      if (e.key === 'Escape' && !isAttractMode) {
           // could add pause here
           onGameOver(stats.current.score, stats.current.level, stats.current.shotsFired, stats.current.shotsHit);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys.current[e.key] = false;
    };

    if (!isAttractMode) {
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      cancelAnimationFrame(requestRef.current);
      stopSiren();
    };
  }, []);

  return <canvas ref={canvasRef} className="block" />;
};