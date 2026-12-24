import type { AirportAircraft, AirportBuilding, GodzillaState, PlayerCar, WeaponId, WeaponState } from './types';

// Detailed procedural Pixel-Art sprites inspired by Pixel Car Racer & the concept sheet

/** Draw R32 from Top-Down view (centered at 0,0, facing +X) */
export function drawR32TopDown(
  ctx: CanvasRenderingContext2D,
  car: PlayerCar,
  weapons: Record<WeaponId, WeaponState>,
  brakePressed: boolean
): void {
  ctx.save();
  ctx.rotate(car.angle);

  const w = 58; // length along X
  const h = 28; // width along Y

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(-w / 2 - 4, -h / 2 + 4, w + 6, h + 2);

  // Wheels (front wheels steer!)
  const wheelW = 12;
  const wheelH = 5;
  ctx.fillStyle = '#0f172a';
  // Rear wheels
  ctx.fillRect(-20, -h / 2 - 2, wheelW, wheelH);
  ctx.fillRect(-20, h / 2 - 3, wheelW, wheelH);
  // Front wheels with steer angle
  const fSteer = car.steerAngle * 0.45;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(16, side * (h / 2 - 0.5));
    ctx.rotate(fSteer);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
    ctx.restore();
  }

  // Twin side 6-barrel rotary miniguns (deployed from concealed side compartments)
  const mg = weapons.MINIGUN;
  if (mg.deployAnim > 0.05) {
    const ext = mg.deployAnim * 7;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-6, side * (h / 2 + ext - 3), 24, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, side * (h / 2 + ext - 2), 14, 3);
      if (mg.recoil > 0.25) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(24, side * (h / 2 + ext - 4), 10 + Math.random() * 6, 7);
      }
    }
  }

  // Main R32 Body (Gunmetal silver with dark outline)
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);

  const bodyBase = car.damageStage >= 3 ? '#3f4754' : car.damageStage === 2 ? '#647082' : '#8b95a5';
  const bodyShade = car.damageStage >= 3 ? '#272e3a' : '#586272';
  ctx.fillStyle = bodyBase;
  ctx.fillRect(-w / 2, -h / 2, w, h);

  // Hood vents / metallic shading
  ctx.fillStyle = bodyShade;
  ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, 4);
  ctx.fillRect(-w / 2 + 2, h / 2 - 6, w - 4, 4);

  // Front fascia (intercooler & sharp R32 nose)
  ctx.fillStyle = '#111827';
  ctx.fillRect(w / 2 - 4, -h / 2 + 3, 4, h - 6);

  // Windshield & rear window
  ctx.fillStyle = '#172536';
  ctx.fillRect(2, -h / 2 + 4, 10, h - 8);
  ctx.fillStyle = '#1e334a';
  ctx.fillRect(-19, -h / 2 + 4, 8, h - 8);

  // Cabin roof
  ctx.fillStyle = '#a3adc0';
  ctx.fillRect(-11, -h / 2 + 4, 13, h - 8);

  // Damage scratches
  if (car.damageStage >= 1) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, -7);
    ctx.lineTo(24, -2);
    ctx.moveTo(12, 6);
    ctx.lineTo(21, 9);
    ctx.stroke();
  }
  if (car.damageStage >= 2) {
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(10, -8, 12, 8);
  }
  if (car.damageStage >= 3) {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(18, -3, 4, 4);
  }

  // Iconic R32 Rear Spoiler
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-w / 2 + 2, -h / 2 + 1, 5, h - 2);
  ctx.fillStyle = '#737f91';
  ctx.fillRect(-w / 2 + 3, -h / 2 + 2, 3, h - 4);

  // Central Heavy Gun (mounted center of roof between launcher pods)
  const hg = weapons.HEAVY_GUN;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-9, -3.5, 16, 7);
  ctx.fillStyle = '#475569';
  ctx.fillRect(4 - hg.recoil * 3, -2, 16, 4);
  if (hg.recoil > 0.35) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(20, -4, 12, 8);
  }

  // Dual Rocket / Grenade Launcher pods symmetrically flanking central gun
  const ln = weapons.LAUNCHER;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-9, side * 7.5 - 2.5, 12, 5);
    if (ln.deployAnim > 0.1) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(2, side * 7.5 - 1.5, 3, 3);
    }
  }

  // Missile salvo side hatch flash
  if (weapons.MISSILE_BARRAGE.deployAnim > 0.25) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-10, -h / 2 - 2, 14, 2);
    ctx.fillRect(-10, h / 2, 14, 2);
  }

  // Headlights (warm white glow; cracked one flickers on stage 2+)
  ctx.fillStyle = car.damageStage >= 2 && Math.random() < 0.25 ? '#475569' : '#fef9c3';
  ctx.fillRect(w / 2 - 2, -h / 2 + 2, 3, 6);
  ctx.fillRect(w / 2 - 2, h / 2 - 8, 3, 6);

  // Quad Round R32 Taillights
  ctx.fillStyle = brakePressed ? '#ff2a2a' : '#dc2626';
  ctx.fillRect(-w / 2 - 1, -h / 2 + 2, 2, 4);
  ctx.fillRect(-w / 2 - 1, -h / 2 + 7, 2, 3);
  ctx.fillRect(-w / 2 - 1, h / 2 - 10, 2, 3);
  ctx.fillRect(-w / 2 - 1, h / 2 - 6, 2, 4);

  // Exhaust backfire pop on upshift / high load
  if (car.backfireTimer > 0) {
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(-w / 2 - 12, h / 2 - 8, 10, 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-w / 2 - 7, h / 2 - 7, 5, 2);
  }

  // Hit flash overlay
  if (car.hitFlash > 0.15) {
    ctx.fillStyle = `rgba(255,80,60,${car.hitFlash * 0.4})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }

  ctx.restore();
}

/** Draw R32 from Rear 3/4 Chase Perspective (matching the iconic quad taillight R32 profile!) */
export function drawR32RearChase(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  car: PlayerCar,
  weapons: Record<WeaponId, WeaponState>,
  brakePressed: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Subtle suspension roll & pitch & steering yaw
  ctx.rotate(car.bodyRoll * 0.08 + car.steerAngle * 0.09);
  const pitchY = car.bodyPitch * 3.5;

  // Ground shadow + red taillight wet reflection!
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.beginPath();
  ctx.ellipse(0, 28, 66, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  const reflectGrad = ctx.createRadialGradient(0, 34, 6, 0, 44, 68);
  reflectGrad.addColorStop(0, brakePressed ? 'rgba(255,30,30,0.55)' : 'rgba(220,38,38,0.28)');
  reflectGrad.addColorStop(1, 'rgba(220,38,38,0)');
  ctx.fillStyle = reflectGrad;
  ctx.fillRect(-75, 20, 150, 42);

  // Twin Rear Tyres
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-56, 6, 18, 22);
  ctx.fillRect(38, 6, 18, 22);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-54, 10, 14, 14);
  ctx.fillRect(40, 10, 14, 14);

  // Twin concealed 6-barrel rotary miniguns extending from left/right sides!
  const mg = weapons.MINIGUN;
  if (mg.deployAnim > 0.05) {
    const ext = 10 + mg.deployAnim * 16;
    for (const side of [-1, 1]) {
      const gx = side * (50 + ext * 0.65);
      const gy = -2 + pitchY;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(gx - 9, gy - 8, 18, 16);
      // 6 spinning rotary barrels
      ctx.fillStyle = '#64748b';
      for (let b = 0; b < 6; b++) {
        const a = mg.barrelAngle + (b * Math.PI) / 3;
        const bx = gx + Math.cos(a) * 4.5;
        const by = gy + Math.sin(a) * 4.5;
        ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
      }
      if (mg.recoil > 0.25) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(gx, gy - 12, 6 + Math.random() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Lower body color by damage stage
  const bodyColor =
    car.damageStage === 4 ? '#1f242c'
    : car.damageStage === 3 ? '#3b424f'
    : car.damageStage === 2 ? '#606a7c'
    : '#8f99a8';
  const bodyDark = car.damageStage >= 3 ? '#1e2430' : '#4a5364';
  const bodyLight = car.damageStage >= 3 ? '#525b6a' : '#bcc6d6';

  // Rear Bumper
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-54, -2 + pitchY, 108, 26);
  ctx.fillStyle = bodyDark;
  ctx.fillRect(-52, 0 + pitchY, 104, 22);
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-50, 2 + pitchY, 100, 12);

  // Exhaust Pipe (large titanium cannon muffler on left)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-32, 18 + pitchY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(-32, 18 + pitchY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.arc(-32, 18 + pitchY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  if (car.backfireTimer > 0) {
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(-32, 18 + pitchY, 11 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-32, 18 + pitchY, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main Rear Quarter Panel / Trunk
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-51, -24 + pitchY, 102, 24);
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-49, -22 + pitchY, 98, 21);
  // Crisp highlight band
  ctx.fillStyle = bodyLight;
  ctx.fillRect(-47, -21 + pitchY, 94, 4);

  // Rear license plate (R32)
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-13, 3 + pitchY, 26, 11);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('R32', 0, 11 + pitchY);

  // GT-R Badge on right trunk
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(21, -10 + pitchY, 7, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(21, -13 + pitchY, 7, 3);

  // ICONIC QUAD ROUND R32 TAILLIGHTS!
  const tailGlow = brakePressed ? 1.0 : 0.72;
  const tailPositions = [-40, -24, 24, 40];
  for (let i = 0; i < tailPositions.length; i++) {
    const tx = tailPositions[i];
    const ty = -12 + pitchY;
    // Cracked inner light if heavily damaged
    const cracked = car.damageStage >= 2 && i === 1 && Math.random() < 0.3;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(tx, ty, 6.8, 0, Math.PI * 2);
    ctx.fill();
    if (!cracked) {
      ctx.fillStyle = `rgba(255,42,42,${tailGlow})`;
      ctx.beginPath();
      ctx.arc(tx, ty, 5.4, 0, Math.PI * 2);
      ctx.fill();
      // Signature hollow ring
      ctx.fillStyle = brakePressed ? '#fecaca' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (brakePressed) {
        const tg = ctx.createRadialGradient(tx, ty, 1, tx, ty, 16);
        tg.addColorStop(0, 'rgba(255,40,40,0.55)');
        tg.addColorStop(1, 'rgba(255,40,40,0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tx, ty, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Cabin Greenhouse & Rear Window
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(-44, -22 + pitchY);
  ctx.lineTo(-33, -46 + pitchY);
  ctx.lineTo(33, -46 + pitchY);
  ctx.lineTo(44, -22 + pitchY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#152336';
  ctx.beginPath();
  ctx.moveTo(-36, -24 + pitchY);
  ctx.lineTo(-27, -42 + pitchY);
  ctx.lineTo(27, -42 + pitchY);
  ctx.lineTo(36, -24 + pitchY);
  ctx.closePath();
  ctx.fill();

  // Window rain reflection sheen
  ctx.fillStyle = 'rgba(148,197,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(-24, -40 + pitchY);
  ctx.lineTo(-8, -40 + pitchY);
  ctx.lineTo(-20, -24 + pitchY);
  ctx.lineTo(-32, -24 + pitchY);
  ctx.closePath();
  ctx.fill();

  // Characteristic R32 GT-R Rear Wing Spoiler
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-46, -28 + pitchY, 7, 9);
  ctx.fillRect(39, -28 + pitchY, 7, 9);
  ctx.fillRect(-49, -32 + pitchY, 98, 7);
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-47, -30 + pitchY, 94, 4);

  // Damage cracks / bullet burns
  if (car.damageStage >= 1) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -20 + pitchY);
    ctx.lineTo(-4, -8 + pitchY);
    ctx.lineTo(8, -12 + pitchY);
    ctx.stroke();
  }
  if (car.damageStage >= 3) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(14, -18 + pitchY, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Roof-mounted Weapon Rig: Dual Rocket/Grenade Pods flanking Central Heavy Gun!
  const hg = weapons.HEAVY_GUN;
  const ln = weapons.LAUNCHER;
  const roofY = -48 + pitchY;

  // Dual Launcher Pods (left & right symmetrical)
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(side * 22 - 9, roofY - 12, 18, 12);
    ctx.fillStyle = '#334155';
    ctx.fillRect(side * 22 - 7, roofY - 10, 14, 8);
    if (ln.deployAnim > 0.1 || ln.status === 'READY') {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(side * 22 - 4, roofY - 7, 3, 3);
      ctx.fillRect(side * 22 + 1, roofY - 7, 3, 3);
    }
  }

  // Central Heavy Gun (exact center between launcher pods)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-8, roofY - 18 + hg.recoil * 4, 16, 18);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-4, roofY - 26 + hg.recoil * 5, 8, 12);
  if (hg.recoil > 0.3) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, roofY - 28, 9 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rear Landmine hatch & Oil sprayer indicators
  if (weapons.OIL.status === 'ACTIVE') {
    ctx.fillStyle = 'rgba(139,92,246,0.65)';
    ctx.fillRect(-18, 22 + pitchY, 36, 4);
  }
  if (weapons.MINE.deployAnim > 0.25) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-8, 17 + pitchY, 16, 4);
  }

  // Red hit flash
  if (car.hitFlash > 0.15) {
    ctx.fillStyle = `rgba(255,60,40,${car.hitFlash * 0.38})`;
    ctx.fillRect(-54, -50, 108, 76);
  }

  ctx.restore();
}

/** Draw massive 2019 Legendary Godzilla in pixel-art silhouette matching both animation reference sheets.
 *  Returns exact screen coordinates of Godzilla's open jaws so the atomic breath beam locks cleanly onto his mouth. */
export function drawGodzillaSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  g: GodzillaState,
  facingRight: boolean
): { mx: number; my: number } {
  ctx.save();
  ctx.translate(cx, cy);
  const dir = facingRight ? 1 : -1;
  ctx.scale(dir * scale, scale);

  // Defeated pose: flat collapsed silhouette on the tarmac matching reference sheet
  if (g.action === 'DEFEATED') {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 95, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#151e29';
    ctx.beginPath();
    ctx.ellipse(-10, -14, 72, 24, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f1721';
    ctx.beginPath();
    ctx.ellipse(56, -8, 28, 16, 0.14, 0, Math.PI * 2);
    ctx.fill();
    // Dim spent dorsal plates
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#1e2c3d';
      ctx.beginPath();
      ctx.moveTo(-64 + i * 20, -28);
      ctx.lineTo(-70 + i * 20, -44 + (i % 2) * 5);
      ctx.lineTo(-56 + i * 20, -34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return { mx: cx + dir * 56 * scale, my: cy - 10 * scale };
  }

  // Slipping/falling rotation when Godzilla steps on R32 oil trail
  if (g.action === 'SLIPPING') {
    const fall = Math.sin(g.slipProgress * Math.PI);
    ctx.rotate(-fall * 1.15);
    ctx.translate(0, fall * 38);
  }

  // Heavy forward-leaning crouch during Atomic Breath charge / lock / fire (matches reference sheet!)
  const lean = g.breathLeanForward || 0;
  const walk = Math.sin(g.walkCycle) * 10 * (1 - lean * 0.75);
  const phaseBonus = g.phase === 'RAMPAGE' ? 0.36 : g.phase === 'ANGRY' ? 0.14 : 0;
  const glow = Math.min(1, g.dorsalGlow + phaseBonus);
  const hitTint = g.hitFlash > 0.2;
  const skinDark = hitTint ? '#475569' : '#0b121b';
  const skinMid = hitTint ? '#64748b' : '#1a2635';
  const skinLight = hitTint ? '#94a3b8' : '#2d4056';
  const dorsalCharge =
    g.action === 'CHARGE_BREATH' ? g.breathChargeProgress
    : g.action === 'LOCK_BREATH' || g.action === 'FIRE_BREATH' ? 1.0
    : g.action === 'RECOVER_BREATH' ? Math.max(0.15, 1 - g.breathRecoverProgress)
    : glow;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.beginPath();
  ctx.ellipse(lean * 8, 6, 76 + lean * 14, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wide cyan atmospheric aura around dorsal spine during charge/fire/rampage
  if (dorsalCharge > 0.16) {
    const aura = ctx.createRadialGradient(-18 + lean * 12, -88 + lean * 18, 12, -18 + lean * 12, -88 + lean * 18, 118);
    aura.addColorStop(0, `rgba(56,189,248,${dorsalCharge * 0.62})`);
    aura.addColorStop(0.55, `rgba(14,165,233,${dorsalCharge * 0.25})`);
    aura.addColorStop(1, 'rgba(14,165,233,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-18 + lean * 12, -88 + lean * 18, 118, 0, Math.PI * 2);
    ctx.fill();
  }

  // Long muscular sweeping tail + glowing blue arc during TAIL_SWEEP
  const tailY = g.tailSwing * 26;
  ctx.fillStyle = skinDark;
  ctx.beginPath();
  ctx.moveTo(-18, -40 + lean * 8);
  ctx.quadraticCurveTo(-78, -22 + tailY * 0.5, -138, -8 + tailY);
  ctx.lineTo(-146, 4 + tailY);
  ctx.quadraticCurveTo(-76, 4 + tailY * 0.4, -10, -10 + lean * 4);
  ctx.closePath();
  ctx.fill();

  if (g.action === 'TAIL_SWEEP') {
    ctx.strokeStyle = 'rgba(56,189,248,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-74, -26, 72, Math.PI * 0.72, Math.PI * 1.48);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(224,242,254,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-74, -26, 72, Math.PI * 0.85, Math.PI * 1.38);
    ctx.stroke();
  }

  // Rear leg
  ctx.fillStyle = skinDark;
  ctx.beginPath();
  ctx.moveTo(-24, -56 + lean * 10);
  ctx.lineTo(-42 - walk * 0.5, 4);
  ctx.lineTo(-12 - walk * 0.5, 4);
  ctx.lineTo(-4, -44 + lean * 10);
  ctx.closePath();
  ctx.fill();

  // Body leans forward & down into heavy atomic breath crouch
  const txShift = lean * 14;
  const tyDrop = lean * 16;

  // Massive torso (2019 Legendary bulky broad-chested proportions)
  ctx.fillStyle = skinMid;
  ctx.beginPath();
  ctx.moveTo(-36 + txShift * 0.3, -34 + tyDrop * 0.3);
  ctx.lineTo(-44 + txShift * 0.6, -92 + tyDrop * 0.75);
  ctx.lineTo(-18 + txShift, -136 + tyDrop);
  ctx.lineTo(14 + txShift, -138 + tyDrop);
  ctx.lineTo(36 + txShift * 0.9, -98 + tyDrop * 0.75);
  ctx.lineTo(28 + txShift * 0.4, -42 + tyDrop * 0.3);
  ctx.closePath();
  ctx.fill();

  // Rugged layered chest scales
  ctx.fillStyle = skinLight;
  ctx.fillRect(4 + txShift * 0.85, -122 + tyDrop * 0.9, 20, 12);
  ctx.fillRect(8 + txShift * 0.8, -104 + tyDrop * 0.75, 22, 12);
  ctx.fillRect(4 + txShift * 0.65, -86 + tyDrop * 0.6, 20, 12);
  ctx.fillRect(2 + txShift * 0.5, -68 + tyDrop * 0.45, 18, 10);

  // Foreground massive thigh & stomping foot
  ctx.fillStyle = skinMid;
  ctx.beginPath();
  ctx.moveTo(-4, -58 + lean * 10);
  ctx.lineTo(4 + walk * 0.6, 5);
  ctx.lineTo(36 + walk * 0.6, 5);
  ctx.lineTo(24 + lean * 4, -52 + lean * 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = skinDark;
  ctx.fillRect(32 + walk * 0.6, -2, 9, 7);

  // Muscular clawed arm bracing forward
  ctx.fillStyle = skinMid;
  ctx.beginPath();
  ctx.moveTo(22 + txShift * 0.8, -110 + tyDrop * 0.8);
  ctx.lineTo(46 + txShift, -94 + tyDrop * 0.7);
  ctx.lineTo(54 + txShift, -72 + tyDrop * 0.55);
  ctx.lineTo(40 + txShift * 0.9, -70 + tyDrop * 0.55);
  ctx.lineTo(26 + txShift * 0.8, -92 + tyDrop * 0.75);
  ctx.closePath();
  ctx.fill();

  // 2019 Maple-Leaf Dorsal Plates along spine & tail (progressive tail-to-head ignition!)
  const plates: Array<{ x: number; y: number; s: number; idx: number }> = [
    { x: -116, y: -10 + tailY * 0.8, s: 0.36, idx: 0 },
    { x: -94, y: -18 + tailY * 0.6, s: 0.48, idx: 1 },
    { x: -74, y: -28 + tailY * 0.4, s: 0.62, idx: 2 },
    { x: -54, y: -42 + tyDrop * 0.3, s: 0.8, idx: 3 },
    { x: -48 + txShift * 0.35, y: -64 + tyDrop * 0.5, s: 1.06, idx: 4 },
    { x: -49 + txShift * 0.55, y: -90 + tyDrop * 0.72, s: 1.28, idx: 5 },
    { x: -41 + txShift * 0.75, y: -116 + tyDrop * 0.9, s: 1.14, idx: 6 },
    { x: -26 + txShift * 0.92, y: -136 + tyDrop, s: 0.88, idx: 7 },
    { x: -14 + txShift, y: -148 + tyDrop, s: 0.65, idx: 8 },
  ];
  for (const pl of plates) {
    // Progressive wave sweeps from tail tip (idx 0) to head (idx 8)
    const threshold = pl.idx / (plates.length - 1);
    const wave =
      g.action === 'CHARGE_BREATH'
        ? Math.max(0, Math.min(1, (dorsalCharge * 1.28 - threshold * 0.95) * 3.0))
        : dorsalCharge;
    const plateLit = Math.max(0, Math.min(1, wave));
    ctx.fillStyle =
      plateLit > 0.06
        ? `rgb(${Math.round(28 + plateLit * 105)}, ${Math.round(92 + plateLit * 160)}, 255)`
        : '#15202e';
    ctx.beginPath();
    ctx.moveTo(pl.x, pl.y);
    ctx.lineTo(pl.x - 16 * pl.s, pl.y - 6 * pl.s);
    ctx.lineTo(pl.x - 11 * pl.s, pl.y - 16 * pl.s);
    ctx.lineTo(pl.x - 21 * pl.s, pl.y - 23 * pl.s);
    ctx.lineTo(pl.x - 4 * pl.s, pl.y - 27 * pl.s);
    ctx.lineTo(pl.x + 7 * pl.s, pl.y - 10 * pl.s);
    ctx.closePath();
    ctx.fill();

    if (plateLit > 0.22) {
      ctx.fillStyle = `rgba(224,242,254,${plateLit * 0.9})`;
      ctx.fillRect(pl.x - 8 * pl.s, pl.y - 19 * pl.s, 5 * pl.s, 9 * pl.s);
    }
  }

  // Head & iconic Legendary snout/jaws (recoil upward slightly when firing beam!)
  const recoilTilt = g.action === 'FIRE_BREATH' ? -0.05 + Math.sin(performance.now() * 0.04) * 0.015 : 0;
  const jawOpen = g.mouthOpen * 17;
  const hx = txShift;
  const hy = tyDrop;

  ctx.save();
  ctx.translate(hx + 4, hy - 144);
  ctx.rotate(recoilTilt);

  // Upper skull & snout
  ctx.fillStyle = skinMid;
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(-8, -18);
  ctx.lineTo(26, -20);
  ctx.lineTo(39, -8);
  ctx.lineTo(12, -3);
  ctx.closePath();
  ctx.fill();

  // Lower jaw opening wide for roar / atomic breath
  ctx.fillStyle = skinDark;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(34, jawOpen);
  ctx.lineTo(29, 10 + jawOpen);
  ctx.lineTo(-4, 12);
  ctx.closePath();
  ctx.fill();

  // Concentrated blue mouth illumination / swirling energy orb!
  const mouthLocalX = 28;
  const mouthLocalY = -1 + jawOpen * 0.45;
  if (g.action === 'CHARGE_BREATH' || g.action === 'LOCK_BREATH' || g.breathActive) {
    const orbPower =
      g.breathActive ? 1.0
      : g.action === 'LOCK_BREATH' ? 1.0
      : Math.max(0, (g.breathChargeProgress - 0.15) * 1.18);
    if (orbPower > 0.04) {
      const orbR = 6 + orbPower * 16 + (g.action === 'LOCK_BREATH' ? Math.sin(performance.now() * 0.05) * 3 : 0);
      const mg = ctx.createRadialGradient(mouthLocalX, mouthLocalY, 2, mouthLocalX, mouthLocalY, orbR * 2.1);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.28, '#bae6fd');
      mg.addColorStop(0.58, `rgba(14,165,233,${orbPower * 0.85})`);
      mg.addColorStop(1, 'rgba(14,165,233,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mouthLocalX, mouthLocalY, orbR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright core inside jaws
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(mouthLocalX - 3, mouthLocalY, 5 + orbPower * 6, 4 + orbPower * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (g.action === 'RECOVER_BREATH') {
    const rem = 1 - g.breathRecoverProgress;
    ctx.fillStyle = `rgba(56,189,248,${rem * 0.65})`;
    ctx.beginPath();
    ctx.ellipse(mouthLocalX - 4, mouthLocalY, 7 * rem, 4 * rem, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing eye
  ctx.fillStyle = g.phase === 'RAMPAGE' ? '#ef4444' : dorsalCharge > 0.45 ? '#bae6fd' : '#f59e0b';
  ctx.fillRect(12, -14, 5, 3);

  ctx.restore();
  ctx.restore();

  return {
    mx: cx + dir * (hx + 34) * scale,
    my: cy + (hy - 144 + jawOpen * 0.45) * scale,
  };
}

/** Draw Top-Down Godzilla */
export function drawGodzillaTopDown(ctx: CanvasRenderingContext2D, g: GodzillaState): void {
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle);

  if (g.action === 'SLIPPING') {
    const f = Math.sin(g.slipProgress * Math.PI);
    ctx.scale(1 + f * 0.25, 1 - f * 0.2);
  }

  const glow = g.dorsalGlow;
  // Ground aura
  if (glow > 0.15) {
    const rg = ctx.createRadialGradient(-8, 0, 14, -8, 0, 118);
    rg.addColorStop(0, `rgba(56,189,248,${glow * 0.45})`);
    rg.addColorStop(1, 'rgba(14,165,233,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(-8, 0, 118, 0, Math.PI * 2);
    ctx.fill();
  }

  // Long swinging tail
  const tailOff = g.tailSwing * 52;
  ctx.strokeStyle = '#0f1721';
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-25, 0);
  ctx.quadraticCurveTo(-95, tailOff * 0.5, -175, tailOff);
  ctx.stroke();

  ctx.strokeStyle = '#1e2b3a';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(-25, 0);
  ctx.quadraticCurveTo(-95, tailOff * 0.5, -175, tailOff);
  ctx.stroke();

  // Huge shoulders/torso
  ctx.fillStyle = g.hitFlash > 0.2 ? '#64748b' : '#182433';
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dorsal spine plates glowing bright blue
  for (let i = 0; i < 7; i++) {
    const px = -140 + i * 24;
    const py = i < 4 ? tailOff * ((4 - i) / 5) : 0;
    const sz = i < 2 ? 6 : i < 4 ? 10 : 14;
    ctx.fillStyle = glow > 0.25 ? `rgba(56,189,248,${0.4 + glow * 0.6})` : '#334155';
    ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
  }

  // Head
  ctx.fillStyle = '#0f1721';
  ctx.beginPath();
  ctx.ellipse(54, 0, 26, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = g.phase === 'RAMPAGE' ? '#ef4444' : '#38bdf8';
  ctx.fillRect(62, -11, 5, 4);
  ctx.fillRect(62, 7, 5, 4);

  ctx.restore();
}

/** Draw Top-Down Aircraft (Commercial Jet & Private Jets) */
export function drawAircraftTopDown(ctx: CanvasRenderingContext2D, ac: AirportAircraft): void {
  ctx.save();
  ctx.translate(ac.x, ac.y);
  ctx.rotate(ac.angle);
  const isBig = ac.kind === 'PASSENGER_JET';
  const len = isBig ? 176 : 106;
  const span = isBig ? 156 : 92;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(-6, 12, len * 0.48, span * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wings
  ctx.fillStyle = ac.destroyed ? '#334155' : '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-24, -span / 2);
  ctx.lineTo(-38, -span / 2);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-38, span / 2);
  ctx.lineTo(-24, span / 2);
  ctx.closePath();
  ctx.fill();

  // Tail fins
  ctx.beginPath();
  ctx.moveTo(-len * 0.36, 0);
  ctx.lineTo(-len * 0.48, -span * 0.2);
  ctx.lineTo(-len * 0.52, -span * 0.16);
  ctx.lineTo(-len * 0.44, 0);
  ctx.lineTo(-len * 0.52, span * 0.16);
  ctx.lineTo(-len * 0.48, span * 0.2);
  ctx.closePath();
  ctx.fill();

  // Fuselage
  ctx.fillStyle = ac.destroyed ? '#1e293b' : isBig ? '#e2e8f0' : '#f1f5f9';
  ctx.beginPath();
  ctx.ellipse(0, 0, len / 2, isBig ? 16 : 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cockpit glass
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(len * 0.34, isBig ? -6 : -4, isBig ? 10 : 7, isBig ? 12 : 8);

  // Wingtip strobe lights
  if (!ac.destroyed) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-34, -span / 2 - 2, 4, 4);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-34, span / 2 - 2, 4, 4);
  }
  ctx.restore();
}

export function drawBuildingTopDown(ctx: CanvasRenderingContext2D, b: AirportBuilding): void {
  ctx.save();
  if (b.destroyed) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(b.x + (i * 47) % (b.w - 18), b.y + (i * 71) % (b.h - 18), 16, 12);
    }
    ctx.restore();
    return;
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(b.x + 16, b.y + 18, b.w, b.h);

  // Roof color by type
  const roof =
    b.kind === 'HIGH_ROOF' ? '#2c3e55'
    : b.kind === 'PARKING_DECK' ? '#334155'
    : b.kind === 'TOWER' ? '#475569'
    : b.kind === 'TERMINAL' ? '#1e3a5f'
    : '#293548';
  ctx.fillStyle = roof;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = b.drivableTop ? '#38bdf8' : '#64748b';
  ctx.lineWidth = b.drivableTop ? 3 : 2;
  ctx.strokeRect(b.x, b.y, b.w, b.h);

  // Skylights / windows / parking bay lines
  if (b.kind === 'TERMINAL') {
    ctx.fillStyle = 'rgba(251,191,36,0.35)';
    for (let x = b.x + 28; x < b.x + b.w - 30; x += 48) {
      ctx.fillRect(x, b.y + 30, 30, b.h - 60);
    }
  } else if (b.kind === 'HIGH_ROOF') {
    ctx.fillStyle = 'rgba(56,189,248,0.22)';
    ctx.fillRect(b.x + 20, b.y + 20, b.w - 40, b.h - 40);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SKY DECK', b.x + b.w / 2, b.y + b.h / 2);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('GODZILLA HEIGHT', b.x + b.w / 2, b.y + b.h / 2 + 18);
  } else if (b.kind === 'TOWER') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  if (b.label && b.kind !== 'HIGH_ROOF') {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
  }
  ctx.restore();
}
