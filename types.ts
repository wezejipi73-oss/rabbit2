export interface Point {
  x: number;
  y: number;
}

export interface HandLandmarkerResult {
  landmarks: Point[][];
  worldLandmarks: Point[][];
}

export enum RabbitState {
  IDLE = 'IDLE',
  LIFTED = 'LIFTED',
  FALLING = 'FALLING',
  CHEWING = 'CHEWING',
  ON_HEAD = 'ON_HEAD',
}

export enum UserMood {
  NEUTRAL = 'NEUTRAL',
  HAPPY = 'HAPPY',
  SAD = 'SAD',
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // 0 to 1
  color: string;
}