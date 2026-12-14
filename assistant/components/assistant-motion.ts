export const OPENING_FLIGHT_MS = 650;
export const OPENING_SPIN_MS = 700;
export const MASCOT_TRAVEL_MS = 420;
export const REPLY_RISE_MS = 280;
export const TOUR_JUMP_MS = OPENING_FLIGHT_MS;

export function tourJumpFrames(scale: number, screenLift = 96): Keyframe[] {
  const lift = screenLift / Math.max(.25, scale);
  return [
    { transform: "translateY(0) scale(1.06,.9)", offset: 0 },
    { transform: "translateY(0) scale(.95,1.06)", offset: .1 },
    { transform: `translateY(-${lift}px) scale(1) rotate(-5deg)`, offset: .5 },
    { transform: "translateY(0) scale(1.12,.86)", offset: .9 },
    { transform: "translateY(0) scale(1)", offset: 1 },
  ];
}
