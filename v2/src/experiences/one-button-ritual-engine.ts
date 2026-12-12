const FULL_TURN = Math.PI * 2;

export interface RitualRoundDynamics {
  readonly progress: number;
  readonly windowWidth: number;
  readonly tolerance: number;
  readonly pointerSpeed: number;
  readonly targetSpeed: number;
  readonly dualLock: boolean;
}

export interface RitualHitResult {
  readonly distance: number;
  readonly accuracy: number;
  readonly success: boolean;
}

export function normalizeRitualAngle(angle: number): number {
  if (!Number.isFinite(angle)) throw new TypeError('Ritual angles must be finite.');
  return ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

export function ritualAngularDistance(left: number, right: number): number {
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    throw new TypeError('Ritual angles must be finite.');
  }
  return Math.atan2(Math.sin(left - right), Math.cos(left - right));
}

export function ritualRoundDynamics(round: number, totalRounds = 50): RitualRoundDynamics {
  if (!Number.isSafeInteger(totalRounds) || totalRounds < 2 || totalRounds > 200) {
    throw new RangeError('A ritual must contain between 2 and 200 rounds.');
  }
  if (!Number.isSafeInteger(round) || round < 1 || round > totalRounds) {
    throw new RangeError('The requested ritual round is outside the run.');
  }
  // Match the legacy curve: 50 rounds form the initial ritual. Later victories
  // add ten rounds, while the machine keeps accelerating beyond the first 50.
  const progress = (round - 1) / 49;
  const windowWidth = 0.82 - Math.pow(progress, 1.12) * 0.61;
  const pace = 1 + Math.pow(progress, 1.55) * 4.2;
  return Object.freeze({
    progress,
    windowWidth,
    tolerance: Math.max(0.07, windowWidth * (0.5 - (round / 50) * 0.035)),
    pointerSpeed: 1.12 + pace * 0.74,
    targetSpeed: (0.24 + pace * 0.18) * (round < 25 ? 1 : 1.18),
    dualLock: round >= Math.ceil(totalRounds / 2),
  });
}

export function evaluateRitualHit(pointerAngle: number, targetAngle: number, tolerance: number): RitualHitResult {
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance > Math.PI) {
    throw new RangeError('Ritual timing tolerance must be greater than zero and at most pi.');
  }
  const distance = Math.abs(ritualAngularDistance(pointerAngle, targetAngle));
  const accuracy = Math.max(0, Math.min(1, 1 - distance / tolerance));
  return Object.freeze({ distance, accuracy, success: accuracy > 0 });
}
