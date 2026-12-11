// Walking, jumping and climbing on things with Rapier (dimforge, Apache-2.0): a kinematic capsule plus Rapier's character controller.
import RAPIER from "@dimforge/rapier3d-compat";

await RAPIER.init();
export const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

// Static box collider: centre (x, y, z), full size (w, h, d), optional yaw.
export function solid(w, h, d, x, y, z, yaw = 0) {
  const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z);
  if (yaw) desc.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  world.createCollider(desc);
}

const R = 0.28, HALF = 0.5;              // capsule: 1.56 m tall in total
const FOOT = HALF + R;                   // centre to feet
export function makePlayer(x, z, eye) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, FOOT + 0.01, z));
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, R), body);
  const cc = world.createCharacterController(0.02);
  cc.enableAutostep(0.22, 0.2, false);   // small ledges (rims, steps) are walked up without jumping
  cc.enableSnapToGround(0.25);
  cc.setMaxSlopeClimbAngle(50 * Math.PI / 180);
  cc.setMinSlopeSlideAngle(35 * Math.PI / 180);
  cc.setApplyImpulsesToDynamicBodies(true);
  let vy = 0, grounded = true;

  return {
    get grounded() { return grounded; },
    get vy() { return vy; },
    // Returns the eye position after moving by horizontal velocity (vx, vz) for dt seconds.
    step(vx, vz, dt, wantJump) {
      if (grounded && wantJump) { vy = 4.7; grounded = false; }
      vy -= 9.81 * dt;
      if (grounded && vy < 0) vy = -0.5;
      cc.computeColliderMovement(collider, { x: vx * dt, y: vy * dt, z: vz * dt });
      const m = cc.computedMovement();
      const p = body.translation();
      const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
      body.setNextKinematicTranslation(next);
      grounded = cc.computedGrounded();
      if (!grounded && m.y > vy * dt * 0.5 && vy > 0 && m.y < vy * dt * 0.1) vy = 0;   // bonk head
      if (grounded && vy < 0) vy = 0;
      world.step();
      return { x: next.x, y: next.y - FOOT + eye, z: next.z, feet: next.y - FOOT };
    },
    teleport(x, z, feet = 0) { body.setTranslation({ x, y: feet + FOOT + 0.01, z }, true); body.setNextKinematicTranslation({ x, y: feet + FOOT + 0.01, z }); vy = 0; },
  };
}
