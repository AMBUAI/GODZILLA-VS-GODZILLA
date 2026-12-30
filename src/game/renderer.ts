import type { GodzillaGameEngine } from './engine';
import { WORLD_HEIGHT, WORLD_WIDTH } from './airport';
import {
  drawAircraftTopDown,
  drawBuildingTopDown,
  drawGodzillaSilhouette,
  drawGodzillaTopDown,
  drawR32RearChase,
  drawR32TopDown,
} from './sprites';

interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
  visible: boolean;
}

export class GameRenderer {
  private rainDrops: Array<{ x: number; y: number; len: number; speed: number }> = [];

  constructor() {
    for (let i = 0; i < 150; i++) {
      this.rainDrops.push({
        x: Math.random(),
        y: Math.random(),
        len: 12 + Math.random() * 20,
        speed: 1.15 + Math.random() * 0.9,
      });
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: GodzillaGameEngine,
    width: number,
    height: number,
    brakePressed: boolean
  ): void {
    ctx.save();
    // Apply camera shake
    if (engine.screenShake > 0.2) {
      const s = engine.screenShake;
      ctx.translate((Math.random() - 0.5) * s * 1.6, (Math.random() - 0.5) * s * 1.4);
    }

    if (engine.cameraMode === 'FIRST_PERSON') {
      this.renderPerspectiveWorld(ctx, engine, width, height, true, brakePressed);
      this.renderCockpitOverlay(ctx, engine, width, height);
    } else if (engine.cameraMode === 'FRONT_VIEW') {
      this.renderTopDown(ctx, engine, width, height, brakePressed);
    } else {
      this.renderPerspectiveWorld(ctx, engine, width, height, false, brakePressed);
    }

    // Shared storm rain streaks & lightning flash overlay
    this.renderStormOverlay(ctx, engine, width, height);
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // 1. TOP-DOWN OVERHEAD TACTICAL VIEW
  // ------------------------------------------------------------------
  private renderTopDown(
    ctx: CanvasRenderingContext2D,
    engine: GodzillaGameEngine,
    width: number,
    height: number,
    brakePressed: boolean
  ): void {
    const c = engine.car;
    const g = engine.godzilla;

    // Stormy dark wet asphalt base
    ctx.fillStyle = '#0a1019';
    ctx.fillRect(0, 0, width, height);

    const zoom = Math.min(width / 1280, height / 720) * 1.05;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-c.x - c.vx * 0.12, -c.y - c.vy * 0.12);

    // Airport grass/apron boundary
    ctx.fillStyle = '#0e1722';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Zones (runways, taxiways, drift pad, repair bay)
    for (const z of engine.world.zones) {
      if (z.kind === 'RUNWAY') {
        ctx.fillStyle = '#192231';
        ctx.fillRect(z.x, z.y, z.w, z.h);
        // Runway centerline dashes
        ctx.strokeStyle = 'rgba(226,232,240,0.45)';
        ctx.lineWidth = 4;
        ctx.setLineDash([42, 34]);
        ctx.beginPath();
        if (z.orientation === 'H') {
          ctx.moveTo(z.x + 60, z.y + z.h / 2);
          ctx.lineTo(z.x + z.w - 60, z.y + z.h / 2);
        } else {
          ctx.moveTo(z.x + z.w / 2, z.y + 60);
          ctx.lineTo(z.x + z.w / 2, z.y + z.h - 60);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (z.kind === 'DRIFT_PAD') {
        ctx.fillStyle = '#1a2538';
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(z.x + 12, z.y + 12, z.w - 24, z.h - 24);
        ctx.fillStyle = 'rgba(56,189,248,0.22)';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DRIFT ZONE', z.x + z.w / 2, z.y + z.h / 2);
      } else if (z.kind === 'REPAIR_BAY') {
        ctx.fillStyle = 'rgba(16,185,129,0.22)';
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 3;
        ctx.strokeRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('REPAIR BAY', z.x + z.w / 2, z.y + z.h / 2 + 6);
      } else {
        ctx.fillStyle = '#16202e';
        ctx.fillRect(z.x, z.y, z.w, z.h);
      }
    }

    // Stunt ramps
    for (const r of engine.world.ramps) {
      const grad = ctx.createLinearGradient(
        r.direction === 'E' ? r.x : r.direction === 'W' ? r.x + r.w : r.x,
        r.direction === 'S' ? r.y : r.direction === 'N' ? r.y + r.h : r.y,
        r.direction === 'E' ? r.x + r.w : r.direction === 'W' ? r.x : r.x,
        r.direction === 'S' ? r.y + r.h : r.direction === 'N' ? r.y : r.y
      );
      grad.addColorStop(0, '#334155');
      grad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = grad;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }

    // Runway lights & wet glow
    for (const l of engine.world.lights) {
      const col = l.color === 'BLUE' ? '#38bdf8' : l.color === 'AMBER' ? '#f59e0b' : l.color === 'RED' ? '#ef4444' : '#f8fafc';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillRect(l.x - 2, l.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Skid marks
    ctx.lineWidth = 3.5;
    for (const s of engine.skidMarks) {
      ctx.strokeStyle = `rgba(8,12,20,${s.alpha})`;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }

    // Reflective oil spill trail!
    for (const o of engine.oilTrail) {
      const alpha = (1 - o.life / o.maxLife) * 0.85;
      const grad = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, o.radius);
      grad.addColorStop(0, `rgba(15,10,30,${alpha})`);
      grad.addColorStop(0.55, `rgba(88,28,135,${alpha * 0.65})`);
      grad.addColorStop(0.85, `rgba(14,165,233,${alpha * 0.35})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmines
    for (const m of engine.mines) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 8, 0, Math.PI * 2);
      ctx.fill();
      const blink = m.armed && Math.sin(m.blinkPhase) > 0;
      ctx.fillStyle = blink ? '#ef4444' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground props
    for (const p of engine.world.props) {
      if (p.destroyed) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (p.kind === 'FUEL_TRUCK') {
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(-18, -10, 36, 20);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(8, -8, 10, 16);
      } else if (p.kind === 'CONE') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-12, -9, 24, 18);
      }
      ctx.restore();
    }

    // Aircraft
    for (const ac of engine.world.aircraft) {
      drawAircraftTopDown(ctx, ac);
    }

    // Buildings
    for (const b of engine.world.buildings) {
      drawBuildingTopDown(ctx, b);
    }

    // R32 Headlight beams cutting across wet tarmac
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    const beamGrad = ctx.createLinearGradient(26, 0, 290, 0);
    beamGrad.addColorStop(0, 'rgba(254,249,195,0.34)');
    beamGrad.addColorStop(1, 'rgba(254,249,195,0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(24, -10);
    ctx.lineTo(290, -82);
    ctx.lineTo(290, 82);
    ctx.lineTo(24, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Shockwaves
    for (const s of engine.shockwaves) {
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = s.alpha;
      ctx.lineWidth = s.lineWidth;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // R32 car sprite (scaled slightly when elevated on ramp/sky deck!)
    ctx.save();
    ctx.translate(c.x, c.y);
    const zScale = 1 + c.z * 0.0028;
    ctx.scale(zScale, zScale);
    const fakeCar = { ...c, x: 0, y: 0 };
    drawR32TopDown(ctx, fakeCar, engine.weapons, brakePressed);
    ctx.restore();

    // Godzilla top-down
    drawGodzillaTopDown(ctx, g);

    // Godzilla Atomic Breath telegraph lock line (Top-Down)
    if (g.action === 'LOCK_BREATH') {
      const bx = g.x + Math.cos(g.breathAngle) * 56;
      const by = g.y + Math.sin(g.breathAngle) * 56;
      const ex = g.x + Math.cos(g.breathAngle) * g.breathMaxLength;
      const ey = g.y + Math.sin(g.breathAngle) * g.breathMaxLength;
      ctx.save();
      ctx.strokeStyle = 'rgba(125,211,252,0.52)';
      ctx.lineWidth = g.breathHalfWidth * 2;
      ctx.globalAlpha = 0.22 + Math.sin(engine.weather.time * 28) * 0.08;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([22, 14]);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    // Godzilla Atomic Breath Beam (Top-Down — strictly fixed raycast impact!)
    if (g.breathActive) {
      const bx = g.x + Math.cos(g.breathAngle) * 56;
      const by = g.y + Math.sin(g.breathAngle) * 56;
      const ex = g.breathImpactX;
      const ey = g.breathImpactY;

      // Ground cyan illumination glow along beam corridor
      ctx.strokeStyle = 'rgba(14,165,233,0.34)';
      ctx.lineWidth = g.breathHalfWidth * 3.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Turbulent plasma sheath
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = g.breathHalfWidth * 1.55 + Math.sin(engine.weather.time * 48) * 4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Crisp inner beam
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = g.breathHalfWidth * 0.82;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // White-hot atomic core
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Crackling electric arc spirals wrapping beam
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const j = i === 0 || i === segs ? 0 : Math.sin(t * 28 + engine.weather.time * 55) * 18;
        const nx = -Math.sin(g.breathAngle);
        const ny = Math.cos(g.breathAngle);
        const px = bx + (ex - bx) * t + nx * j;
        const py = by + (ey - by) * t + ny * j;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Blue impact explosion burst at exact impact site
      const ig = ctx.createRadialGradient(ex, ey, 6, ex, ey, 95);
      ig.addColorStop(0, 'rgba(240,249,255,0.95)');
      ig.addColorStop(0.32, 'rgba(56,189,248,0.72)');
      ig.addColorStop(1, 'rgba(14,165,233,0)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(ex, ey, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    // Projectiles & missile trails
    for (const p of engine.projectiles) {
      if (p.trail.length > 1) {
        ctx.strokeStyle = p.type === 'MISSILE' ? 'rgba(226,232,240,0.65)' : 'rgba(251,146,60,0.55)';
        ctx.lineWidth = p.type === 'MISSILE' ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y - p.trail[0].z * 0.2);
        for (const tp of p.trail) ctx.lineTo(tp.x, tp.y - tp.z * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = p.type === 'BULLET' || p.type === 'MINIGUN' ? '#fef08a' : '#f97316';
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.z * 0.2, p.type === 'MISSILE' || p.type === 'ROCKET' ? 5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const pt of engine.particles) {
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - pt.z * 0.2, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // ------------------------------------------------------------------
  // 2. PSEUDO-3D CHASE & FIRST-PERSON PERSPECTIVE WORLD
  // ------------------------------------------------------------------
  private renderPerspectiveWorld(
    ctx: CanvasRenderingContext2D,
    engine: GodzillaGameEngine,
    width: number,
    height: number,
    firstPerson: boolean,
    brakePressed: boolean
  ): void {
    const c = engine.car;
    const g = engine.godzilla;

    const horizonY = height * (firstPerson ? 0.44 : 0.40);
    const fov = width * 0.68;

    // Camera pose behind R32 (or at driver eyes for first-person)
    const camBack = firstPerson ? -6 : 155;
    const camX = c.x - Math.cos(c.angle) * camBack;
    const camY = c.y - Math.sin(c.angle) * camBack;
    const camZ = c.z + (firstPerson ? 26 : 58);
    const camYaw = c.angle;
    const cosY = Math.cos(-camYaw);
    const sinY = Math.sin(-camYaw);

    const project = (wx: number, wy: number, wz: number): ProjectedPoint => {
      const dx = wx - camX;
      const dy = wy - camY;
      // Rotate into camera space (+depth is forward)
      const depth = dx * cosY - dy * sinY;
      const side = dx * sinY + dy * cosY;
      if (depth < 8) {
        return { sx: 0, sy: 0, scale: 0, depth, visible: false };
      }
      const scale = fov / depth;
      const sx = width / 2 + side * scale;
      const sy = horizonY + (camZ - wz) * scale;
      return { sx, sy, scale, depth, visible: depth > 8 && depth < 2600 };
    };

    // --- Stormy Midnight Sky ---
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 20);
    skyGrad.addColorStop(0, '#040812');
    skyGrad.addColorStop(0.55, '#0b1830');
    skyGrad.addColorStop(1, '#162c4a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 20);

    // Godzilla blue atomic illumination in the stormy sky!
    if (g.dorsalGlow > 0.25) {
      const gProj = project(g.x, g.y, 110);
      if (gProj.visible) {
        const sg = ctx.createRadialGradient(gProj.sx, Math.min(horizonY, gProj.sy), 20, gProj.sx, horizonY * 0.7, width * 0.45);
        sg.addColorStop(0, `rgba(56,189,248,${g.dorsalGlow * 0.42})`);
        sg.addColorStop(1, 'rgba(14,165,233,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, width, horizonY + 40);
      }
    }

    // Lightning bolt in stormy clouds
    if (engine.weather.lightningBolt) {
      const bolt = engine.weather.lightningBolt;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      bolt.segments.forEach((pt, idx) => {
        const bx = pt.x * width;
        const by = pt.y * height;
        if (idx === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      });
      ctx.stroke();
    }

    // Distant city/airport skyline ridge
    ctx.fillStyle = '#09111f';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 4);
    for (let x = 0; x <= width; x += 28) {
      const seed = Math.abs(Math.sin((x + camYaw * 380) * 0.015));
      const bh = 14 + seed * 36;
      ctx.lineTo(x, horizonY - bh);
      ctx.lineTo(x + 28, horizonY - bh);
    }
    ctx.lineTo(width, horizonY + 10);
    ctx.closePath();
    ctx.fill();

    // --- Wet Stormy Tarmac Ground Plane ---
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, '#0f1c2e');
    groundGrad.addColorStop(0.28, '#132033');
    groundGrad.addColorStop(1, '#09101a');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Horizon misty glow band
    const fogGrad = ctx.createLinearGradient(0, horizonY - 12, 0, horizonY + 55);
    fogGrad.addColorStop(0, 'rgba(30,58,95,0)');
    fogGrad.addColorStop(0.5, 'rgba(56,110,160,0.22)');
    fogGrad.addColorStop(1, 'rgba(15,28,46,0)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, horizonY - 12, width, 67);

    // Draw ground zones as projected polygons (runway surface & stripes)
    for (const z of engine.world.zones) {
      if (z.kind !== 'RUNWAY' && z.kind !== 'DRIFT_PAD' && z.kind !== 'REPAIR_BAY') continue;
      // Draw simple clipped grid lines / strips across zone
      const step = z.kind === 'RUNWAY' ? 160 : 120;
      if (z.kind === 'REPAIR_BAY') {
        const p1 = project(z.x, z.y, 0);
        const p2 = project(z.x + z.w, z.y, 0);
        const p3 = project(z.x + z.w, z.y + z.h, 0);
        const p4 = project(z.x, z.y + z.h, 0);
        if (p1.visible && p2.visible && p3.visible && p4.visible) {
          ctx.fillStyle = 'rgba(16,185,129,0.22)';
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.lineTo(p3.sx, p3.sy);
          ctx.lineTo(p4.sx, p4.sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (z.kind === 'RUNWAY' && z.orientation === 'H') {
        ctx.strokeStyle = 'rgba(226,232,240,0.38)';
        ctx.lineWidth = 3;
        for (let x = z.x + 60; x < z.x + z.w - 60; x += step) {
          const a = project(x, z.y + z.h / 2, 0);
          const b = project(x + 70, z.y + z.h / 2, 0);
          if (a.visible && b.visible) {
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }
    }

    // Wet runway light dots + vertical reflections!
    for (const l of engine.world.lights) {
      const p = project(l.x, l.y, 4);
      if (!p.visible || p.sx < -40 || p.sx > width + 40) continue;
      const rad = Math.max(1.5, Math.min(10, p.scale * 4));
      const col = l.color === 'BLUE' ? '#38bdf8' : l.color === 'AMBER' ? '#f59e0b' : l.color === 'RED' ? '#ef4444' : '#e2e8f0';
      // Reflection streak on wet asphalt
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.24;
      ctx.fillRect(p.sx - rad * 0.65, p.sy, rad * 1.3, rad * 5.5);
      // Light bulb
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Reflective oil spill trail on wet tarmac
    for (const o of engine.oilTrail) {
      const p = project(o.x, o.y, 1);
      if (!p.visible || p.sx < -80 || p.sx > width + 80) continue;
      const r = Math.max(4, o.radius * p.scale);
      const alpha = (1 - o.life / o.maxLife) * 0.85;
      ctx.fillStyle = `rgba(18,12,35,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, r, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(56,189,248,${alpha * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Headlight illumination pool on wet tarmac ahead of the R32
    const hl1 = project(c.x + Math.cos(c.angle) * 45, c.y + Math.sin(c.angle) * 45, 0);
    const hl2 = project(c.x + Math.cos(c.angle) * 320, c.y + Math.sin(c.angle) * 320, 0);
    if (hl1.visible && hl2.visible) {
      const grad = ctx.createLinearGradient(hl1.sx, hl1.sy, hl2.sx, hl2.sy);
      grad.addColorStop(0, 'rgba(254,249,195,0.22)');
      grad.addColorStop(1, 'rgba(254,249,195,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hl1.sx - 60, hl1.sy);
      ctx.lineTo(hl2.sx - 180, hl2.sy);
      ctx.lineTo(hl2.sx + 180, hl2.sy);
      ctx.lineTo(hl1.sx + 60, hl1.sy);
      ctx.closePath();
      ctx.fill();
    }

    // Collect depth-sorted drawables (buildings, aircraft, props, ramps, mines, Godzilla)
    const drawList: Array<{ depth: number; fn: () => void }> = [];

    // Buildings
    for (const b of engine.world.buildings) {
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      const p = project(bx, by, 0);
      if (!p.visible || p.sx < -width * 0.6 || p.sx > width * 1.6) continue;
      drawList.push({
        depth: p.depth,
        fn: () => {
          const pw = Math.max(12, Math.max(b.w, b.h) * 0.72 * p.scale);
          const ph = Math.max(12, (b.destroyed ? b.height * 0.22 : b.height) * p.scale);
          ctx.fillStyle = b.destroyed ? '#1e293b' : b.kind === 'TOWER' ? '#2c3d54' : b.kind === 'HIGH_ROOF' ? '#253549' : '#182436';
          ctx.fillRect(p.sx - pw / 2, p.sy - ph, pw, ph);
          ctx.strokeStyle = b.drivableTop ? '#38bdf8' : '#334155';
          ctx.lineWidth = Math.max(1, p.scale * 2);
          ctx.strokeRect(p.sx - pw / 2, p.sy - ph, pw, ph);
          if (!b.destroyed && b.kind === 'TOWER') {
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(p.sx - pw * 0.48, p.sy - ph + 4, pw * 0.96, Math.max(4, ph * 0.14));
          } else if (!b.destroyed && b.kind === 'TERMINAL') {
            ctx.fillStyle = 'rgba(251,191,36,0.45)';
            for (let wx = p.sx - pw * 0.42; wx < p.sx + pw * 0.4; wx += Math.max(6, pw * 0.12)) {
              ctx.fillRect(wx, p.sy - ph * 0.65, Math.max(3, pw * 0.06), Math.max(4, ph * 0.22));
            }
          }
        },
      });
    }

    // Aircraft (passenger jet + private jets)
    for (const ac of engine.world.aircraft) {
      const p = project(ac.x, ac.y, 0);
      if (!p.visible || p.sx < -260 || p.sx > width + 260) continue;
      drawList.push({
        depth: p.depth,
        fn: () => {
          const sz = ac.kind === 'PASSENGER_JET' ? p.scale * 1.1 : p.scale * 0.72;
          ctx.save();
          ctx.translate(p.sx, p.sy);
          ctx.scale(sz, sz);
          ctx.fillStyle = ac.destroyed ? '#334155' : '#e2e8f0';
          ctx.fillRect(-55, -24, 110, 20);
          ctx.fillRect(-16, -42, 32, 18); // tail
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(30, -20, 18, 7); // cockpit windows
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(-78, -14, 156, 7); // wings
          ctx.restore();
        },
      });
    }

    // Props
    for (const pr of engine.world.props) {
      if (pr.destroyed) continue;
      const p = project(pr.x, pr.y, 0);
      if (!p.visible || p.sx < -80 || p.sx > width + 80) continue;
      drawList.push({
        depth: p.depth,
        fn: () => {
          const sz = Math.max(3, p.scale * pr.radius * 0.9);
          ctx.fillStyle = pr.kind === 'FUEL_TRUCK' ? '#b91c1c' : pr.kind === 'CONE' ? '#f97316' : '#64748b';
          ctx.fillRect(p.sx - sz, p.sy - sz * 0.9, sz * 2, sz * 0.9);
        },
      });
    }

    // Mines
    for (const m of engine.mines) {
      const p = project(m.x, m.y, m.z);
      if (!p.visible) continue;
      drawList.push({
        depth: p.depth,
        fn: () => {
          const r = Math.max(3, Math.min(14, p.scale * 9));
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.ellipse(p.sx, p.sy, r, r * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = m.armed && Math.sin(m.blinkPhase) > 0 ? '#ef4444' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - r * 0.25, r * 0.32, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }

    // Godzilla!
    const gProj = project(g.x, g.y, 0);
    if (gProj.visible) {
      drawList.push({
        depth: gProj.depth,
        fn: () => {
          const gzScale = Math.max(0.28, Math.min(2.6, gProj.scale * 2.15));
          // Show Godzilla facing direction relative to camera & capture exact jaw coordinates!
          const cross = Math.cos(camYaw) * Math.sin(g.angle) - Math.sin(camYaw) * Math.cos(g.angle);
          const mouthScreen = drawGodzillaSilhouette(ctx, gProj.sx, gProj.sy, gzScale, g, cross >= 0);

          // Subtle diegetic aim-lock shimmer during LOCK_BREATH so player times the drift!
          if (g.action === 'LOCK_BREATH') {
            const eProj = project(g.breathImpactX, g.breathImpactY, 10);
            if (eProj.visible) {
              ctx.save();
              ctx.strokeStyle = '#7dd3fc';
              ctx.lineWidth = 2.5;
              ctx.setLineDash([12, 10]);
              ctx.globalAlpha = 0.65 + Math.sin(engine.weather.time * 30) * 0.25;
              ctx.beginPath();
              ctx.moveTo(mouthScreen.mx, mouthScreen.my);
              ctx.lineTo(eProj.sx, eProj.sy);
              ctx.stroke();
              ctx.setLineDash([]);
              // Ground lock glow ellipse
              ctx.strokeStyle = 'rgba(56,189,248,0.85)';
              ctx.beginPath();
              ctx.ellipse(eProj.sx, eProj.sy, Math.max(12, gzScale * 22), Math.max(5, gzScale * 8), 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Atomic Breath Beam in 3D perspective — anchored directly to Godzilla's actual jaws!
          if (g.breathActive) {
            const eProj = project(g.breathImpactX, g.breathImpactY, g.breathImpactZ);
            if (eProj.visible) {
              const mx = mouthScreen.mx;
              const my = mouthScreen.my;
              const ex = eProj.sx;
              const ey = eProj.sy;
              const pulse = Math.sin(engine.weather.time * 52) * 3;

              // Outer wet-rain atmospheric blue glow
              ctx.strokeStyle = 'rgba(14,165,233,0.42)';
              ctx.lineWidth = Math.max(18, gzScale * 44 + pulse * 2);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(mx, my);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              // Saturated cyan plasma body
              ctx.strokeStyle = '#0ea5e9';
              ctx.lineWidth = Math.max(10, gzScale * 22 + pulse);
              ctx.beginPath();
              ctx.moveTo(mx, my);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              // Bright electric blue sheath
              ctx.strokeStyle = '#7dd3fc';
              ctx.lineWidth = Math.max(6, gzScale * 12);
              ctx.beginPath();
              ctx.moveTo(mx, my);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              // Pure white-hot core
              ctx.strokeStyle = '#f0f9ff';
              ctx.lineWidth = Math.max(3, gzScale * 5.5);
              ctx.beginPath();
              ctx.moveTo(mx, my);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              // Crackling jagged energy tendrils wrapping beam
              const dx = ex - mx;
              const dy = ey - my;
              const len = Math.max(1, Math.hypot(dx, dy));
              const nx = -dy / len;
              const ny = dx / len;
              ctx.strokeStyle = 'rgba(224,242,254,0.88)';
              ctx.lineWidth = Math.max(1.5, gzScale * 2);
              ctx.beginPath();
              for (let i = 0; i <= 10; i++) {
                const t = i / 10;
                const amp = i === 0 || i === 10 ? 0 : gzScale * 14 * Math.sin(t * 24 + engine.weather.time * 48);
                const px = mx + dx * t + nx * amp;
                const py = my + dy * t + ny * amp;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.stroke();

              // Blue mouth muzzle blast flare
              const mg = ctx.createRadialGradient(mx, my, 4, mx, my, Math.max(24, gzScale * 42));
              mg.addColorStop(0, 'rgba(255,255,255,0.95)');
              mg.addColorStop(0.35, 'rgba(56,189,248,0.75)');
              mg.addColorStop(1, 'rgba(14,165,233,0)');
              ctx.fillStyle = mg;
              ctx.beginPath();
              ctx.arc(mx, my, Math.max(24, gzScale * 42), 0, Math.PI * 2);
              ctx.fill();

              // Dramatic blue Beam Impact Explosion & wet-road reflection!
              const impR = Math.max(38, gzScale * 76 + pulse * 2.5);
              const ig = ctx.createRadialGradient(ex, ey, 6, ex, ey, impR);
              ig.addColorStop(0, 'rgba(255,255,255,0.95)');
              ig.addColorStop(0.28, 'rgba(125,211,252,0.85)');
              ig.addColorStop(0.6, 'rgba(14,165,233,0.42)');
              ig.addColorStop(1, 'rgba(14,165,233,0)');
              ctx.fillStyle = ig;
              ctx.beginPath();
              ctx.arc(ex, ey, impR, 0, Math.PI * 2);
              ctx.fill();

              // Vertical energy reflection pool on wet tarmac
              const rg = ctx.createRadialGradient(ex, ey + impR * 0.25, 6, ex, ey + impR * 0.25, impR * 1.4);
              rg.addColorStop(0, 'rgba(56,189,248,0.42)');
              rg.addColorStop(1, 'rgba(14,165,233,0)');
              ctx.fillStyle = rg;
              ctx.beginPath();
              ctx.ellipse(ex, ey + impR * 0.25, impR * 1.4, impR * 0.35, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        },
      });
    }

    // Sort far-to-near
    drawList.sort((a, b) => b.depth - a.depth);
    for (const item of drawList) item.fn();

    // Shockwaves (stomp, explosions)
    for (const s of engine.shockwaves) {
      const p = project(s.x, s.y, 2);
      if (!p.visible) continue;
      const r = s.radius * p.scale;
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = s.alpha;
      ctx.lineWidth = Math.max(2, s.lineWidth * p.scale * 0.6);
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, r, r * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Projectiles & missile exhaust trails
    for (const pr of engine.projectiles) {
      const p = project(pr.x, pr.y, pr.z);
      if (!p.visible) continue;
      if (pr.trail.length > 1) {
        ctx.strokeStyle = pr.type === 'MISSILE' ? 'rgba(226,232,240,0.62)' : 'rgba(251,146,60,0.55)';
        ctx.lineWidth = Math.max(1.5, p.scale * 3.5);
        ctx.beginPath();
        let started = false;
        for (const tp of pr.trail) {
          const tpp = project(tp.x, tp.y, tp.z);
          if (!tpp.visible) continue;
          if (!started) {
            ctx.moveTo(tpp.sx, tpp.sy);
            started = true;
          } else {
            ctx.lineTo(tpp.sx, tpp.sy);
          }
        }
        ctx.stroke();
      }
      ctx.fillStyle = pr.type === 'BULLET' || pr.type === 'MINIGUN' ? '#fef08a' : '#f97316';
      const prRad = Math.max(2, Math.min(10, p.scale * (pr.type === 'MISSILE' || pr.type === 'ROCKET' ? 6 : 3)));
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, prRad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const pt of engine.particles) {
      const p = project(pt.x, pt.y, pt.z);
      if (!p.visible) continue;
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(1.5, Math.min(28, pt.size * p.scale)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw player's Nissan Skyline GT-R R32 in Third-Person Rear Chase!
    if (!firstPerson) {
      const carScale = Math.min(width / 760, height / 420) * 1.18;
      const carY = height * 0.77 - Math.min(35, (c.z > 5 ? 12 : 0));
      drawR32RearChase(ctx, width / 2, carY, carScale, c, engine.weapons, brakePressed);
    }
  }

  // ------------------------------------------------------------------
  // 3. FIRST-PERSON R32 COCKPIT INTERIOR (inspired by reference sheet)
  // ------------------------------------------------------------------
  private renderCockpitOverlay(
    ctx: CanvasRenderingContext2D,
    engine: GodzillaGameEngine,
    width: number,
    height: number
  ): void {
    const c = engine.car;
    const g = engine.godzilla;

    // Animated windshield wipers sweeping rain
    const wiperBaseY = height * 0.67;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4;
    for (const wx of [width * 0.34, width * 0.64]) {
      ctx.save();
      ctx.translate(wx, wiperBaseY);
      ctx.rotate(-0.8 + c.wiperAngle * 0.78);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -height * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle rain droplets clinging to glass
    ctx.fillStyle = 'rgba(186,230,253,0.32)';
    for (let i = 0; i < 24; i++) {
      const dx = ((i * 97 + engine.weather.time * 4) % width);
      const dy = ((i * 53 + engine.weather.time * 26) % (height * 0.64));
      ctx.beginPath();
      ctx.arc(dx, dy, 1.5 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Visible front weapon muzzle flashes over the hood!
    if (engine.weapons.HEAVY_GUN.recoil > 0.35) {
      ctx.fillStyle = 'rgba(254,240,138,0.85)';
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.56, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (engine.weapons.MINIGUN.recoil > 0.35) {
      ctx.fillStyle = 'rgba(253,224,71,0.75)';
      ctx.beginPath();
      ctx.arc(width * 0.24, height * 0.58, 18, 0, Math.PI * 2);
      ctx.arc(width * 0.76, height * 0.58, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // A-Pillars framing windshield
    ctx.fillStyle = '#070b12';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.14, 0);
    ctx.lineTo(width * 0.06, height * 0.7);
    ctx.lineTo(0, height * 0.7);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width, 0);
    ctx.lineTo(width * 0.86, 0);
    ctx.lineTo(width * 0.94, height * 0.7);
    ctx.lineTo(width, height * 0.7);
    ctx.closePath();
    ctx.fill();

    // Rearview mirror showing stormy behind / glowing blue if Godzilla is behind!
    const mw = width * 0.17;
    const mh = height * 0.09;
    const mx = width * 0.20;
    const my = height * 0.04;
    ctx.fillStyle = '#070b12';
    ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = '#112034';
    ctx.fillRect(mx, my, mw, mh);
    const angDiff = Math.abs(Math.atan2(g.y - c.y, g.x - c.x) - c.angle);
    if (angDiff > 1.8 && angDiff < 4.5 && g.dorsalGlow > 0.2) {
      ctx.fillStyle = `rgba(56,189,248,${g.dorsalGlow * 0.65})`;
      ctx.beginPath();
      ctx.arc(mx + mw / 2, my + mh * 0.6, mh * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(251,191,36,0.45)';
    ctx.fillRect(mx, my + mh * 0.58, mw, 2);

    // R32 Hood line
    ctx.fillStyle = '#182230';
    ctx.beginPath();
    ctx.moveTo(width * 0.14, height * 0.66);
    ctx.lineTo(width * 0.28, height * 0.56);
    ctx.lineTo(width * 0.72, height * 0.56);
    ctx.lineTo(width * 0.86, height * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Classic R32 Cockpit Dashboard & Binnacle
    ctx.fillStyle = '#0b1018';
    ctx.fillRect(0, height * 0.65, width, height * 0.35);
    ctx.fillStyle = '#161e2a';
    ctx.fillRect(0, height * 0.66, width, 6);

    // Binnacle arch framing the bottom-center circular gauges
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.90, Math.min(width * 0.18, height * 0.30), Math.PI, 0);
    ctx.fill();

    // Driver's gloved hands gripping cockpit steering wheel behind gauge arc
    ctx.save();
    ctx.translate(width / 2, height * 1.01);
    ctx.rotate(c.steerAngle * 0.85);
    const wheelR = Math.min(width * 0.16, height * 0.27);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    // Gloved hands
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(-wheelR * 0.82, -wheelR * 0.52, 18, 0, Math.PI * 2);
    ctx.arc(wheelR * 0.82, -wheelR * 0.52, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // 4. STORM RAIN & LIGHTNING FLASH OVERLAY
  // ------------------------------------------------------------------
  private renderStormOverlay(
    ctx: CanvasRenderingContext2D,
    engine: GodzillaGameEngine,
    width: number,
    height: number
  ): void {
    const w = engine.weather;
    const activeCount = Math.floor(this.rainDrops.length * w.rainIntensity);
    ctx.strokeStyle = engine.godzilla.breathActive ? 'rgba(186,230,253,0.42)' : 'rgba(186,230,253,0.26)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < activeCount; i++) {
      const d = this.rainDrops[i];
      const ry = ((d.y + w.time * d.speed) % 1) * height;
      const rx = ((d.x + w.time * d.speed * 0.18) % 1) * width;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + d.len);
    }
    ctx.stroke();

    // Lightning flash across full viewport
    if (w.lightningFlash > 0.04) {
      ctx.fillStyle = `rgba(219,234,254,${w.lightningFlash * 0.28})`;
      ctx.fillRect(0, 0, width, height);
    }
  }
}
