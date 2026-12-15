export const OPENING_FLIGHT_MS = 650;
export const OPENING_SPIN_MS = 700;
export const MASCOT_TRAVEL_MS = 420;
export const REPLY_RISE_MS = 280;
export const TOUR_JUMP_MS = OPENING_FLIGHT_MS;
export const CONTROL_IMPACT_MS = 280;
export const CONTROL_CONTACT_OFFSET = .64;
export const CONTROL_DROP_PX = 14;

export function controlPerch(target: { left: number; top: number; width: number }, viewport: { width: number; height: number }) {
  const width = viewport.width <= 600 ? 56 : 72;
  const height = width * 85 / 72;
  return { x: Math.max(8, Math.min(target.left + target.width / 2 - width / 2, viewport.width - width - 8)),
    y: Math.max(8, Math.min(target.top - height - CONTROL_DROP_PX, viewport.height - height - CONTROL_DROP_PX - 8)), width, height };
}

export function controlImpactFrames(scale: number): Keyframe[] {
  const drop = CONTROL_DROP_PX / Math.max(.25, scale);
  return [
    { transform: "translateY(0) scale(1)", offset: 0 },
    { transform: `translateY(-${drop / 2}px) scale(.96,1.05)`, offset: .25 },
    { transform: `translateY(${drop}px) scale(1.14,.84)`, offset: CONTROL_CONTACT_OFFSET },
    { transform: `translateY(${drop * .6}px) scale(.98,1.03)`, offset: .82 },
    { transform: `translateY(${drop}px) scale(1)`, offset: 1 },
  ];
}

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
