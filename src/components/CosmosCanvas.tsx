import React, { useRef, useEffect, useCallback } from 'react';
import { Spark, Idea, Wish, SparkType, VoidDebris } from '../types';
import { SPARK_COLORS } from '../data/elements';

// Helper to interpolate between colors for dynamic sentience color shifting
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16)
    ];
  }
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpRgb(rgb1: [number, number, number], rgb2: [number, number, number], t: number): [number, number, number] {
  const clampT = Math.max(0, Math.min(1, t));
  return [
    Math.round(rgb1[0] + (rgb2[0] - rgb1[0]) * clampT),
    Math.round(rgb1[1] + (rgb2[1] - rgb1[1]) * clampT),
    Math.round(rgb1[2] + (rgb2[2] - rgb1[2]) * clampT)
  ];
}

interface CosmosCanvasProps {
  sparks: Spark[];
  ideas: Idea[];
  wishes: Wish[];
  selectedIdeaId: string | null;
  activeTool: 'spark' | 'wish' | 'charge' | 'drain' | 'inspect';
  selectedSparkType: SparkType;
  millenniaSpeed: number; // 1, 10, 50, 0
  onSelectIdea: (id: string | null) => void;
  onSpawnSparks: (x: number, y: number, type: SparkType, count?: number) => void;
  onCastWish: (x: number, y: number) => void;
  onChargeIdea: (id: string) => void;
  onDrainIdea: (id: string) => void;
  onTickMillennia: (delta: number) => void;
}

export const CosmosCanvas: React.FC<CosmosCanvasProps> = ({
  sparks,
  ideas,
  wishes,
  selectedIdeaId,
  activeTool,
  selectedSparkType,
  millenniaSpeed,
  onSelectIdea,
  onSpawnSparks,
  onCastWish,
  onChargeIdea,
  onDrainIdea,
  onTickMillennia,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mousePosRef = useRef<{ x: number; y: number } | null>(null);
  const isMouseDownRef = useRef<boolean>(false);
  const hoveredIdeaRef = useRef<Idea | null>(null);

  // Maintain local mutable state for ultra-smooth 60fps canvas simulation
  const stateRef = useRef({
    sparks,
    ideas,
    wishes,
    selectedIdeaId,
    activeTool,
    selectedSparkType,
    millenniaSpeed,
  });

  useEffect(() => {
    stateRef.current = {
      sparks,
      ideas,
      wishes,
      selectedIdeaId,
      activeTool,
      selectedSparkType,
      millenniaSpeed,
    };
  }, [sparks, ideas, wishes, selectedIdeaId, activeTool, selectedSparkType, millenniaSpeed]);

  // Handle Resize
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    handleResize();

    return () => resizeObserver.disconnect();
  }, []);

  // Generate static distant cosmic background stars for eternal depth
  const distantStarsRef = useRef<Array<{ rx: number; ry: number; size: number; phase: number; speed: number }>>([]);
  if (distantStarsRef.current.length === 0) {
    const stars = [];
    for (let i = 0; i < 75; i++) {
      stars.push({
        rx: Math.random(),
        ry: Math.random(),
        size: 0.6 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 1.5,
      });
    }
    distantStarsRef.current = stars;
  }

  // Generate random small void debris particles that drift across the cosmic background
  const voidDebrisRef = useRef<VoidDebris[]>([]);
  if (voidDebrisRef.current.length === 0) {
    const debrisList: VoidDebris[] = [];
    const baseColors = ['#475569', '#64748b', '#334155', '#94a3b8', '#1e293b', '#52525b'];
    for (let i = 0; i < 48; i++) {
      const size = 1.2 + Math.random() * 2.3;
      const vertexCount = 4 + Math.floor(Math.random() * 3);
      const vertices: Array<{ x: number; y: number }> = [];
      for (let v = 0; v < vertexCount; v++) {
        const angle = (v / vertexCount) * Math.PI * 2;
        const radius = size * (0.65 + Math.random() * 0.7);
        vertices.push({
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
        });
      }

      debrisList.push({
        id: `debris-${i}`,
        x: Math.random() * 1600,
        y: Math.random() * 1000,
        vx: (Math.random() - 0.5) * 0.08,
        vy: (Math.random() - 0.5) * 0.08,
        size,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.012,
        vertices,
        baseAlpha: 0.18 + Math.random() * 0.28,
        baseColor: baseColors[Math.floor(Math.random() * baseColors.length)],
        glowColor: null,
        glowIntensity: 0,
        deflectionFlash: 0,
      });
    }
    voidDebrisRef.current = debrisList;
  }

  // Main Rendering Loop
  useEffect(() => {
    let animFrame: number;
    let lastTime = performance.now();
    let nebulaTime = 0;

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      nebulaTime += dt * 0.08;

      const canvas = canvasRef.current;
      if (!canvas) {
        animFrame = requestAnimationFrame(render);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animFrame = requestAnimationFrame(render);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Draw Primordial Void Background
      ctx.fillStyle = '#04060e';
      ctx.fillRect(0, 0, width, height);

      // Very slow, serene celestial nebula drifts
      const grad = ctx.createRadialGradient(
        width * 0.5 + Math.sin(nebulaTime * 0.3) * 70,
        height * 0.5 + Math.cos(nebulaTime * 0.2) * 50,
        40,
        width * 0.5,
        height * 0.5,
        width * 0.8
      );
      grad.addColorStop(0, 'rgba(26, 21, 65, 0.24)');
      grad.addColorStop(0.5, 'rgba(12, 19, 36, 0.15)');
      grad.addColorStop(1, 'rgba(4, 6, 14, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Distant micro-stars suspended in deep time
      distantStarsRef.current.forEach((star) => {
        const starAlpha = 0.15 + Math.sin(now * 0.0004 * star.speed + star.phase) * 0.12;
        ctx.fillStyle = `rgba(226, 232, 240, ${Math.max(0.04, starAlpha)})`;
        ctx.beginPath();
        ctx.arc(star.rx * width, star.ry * height, star.size, 0, Math.PI * 2);
        ctx.fill();
      });

      // Subtle cosmic coordinates grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.018)';
      ctx.lineWidth = 1;
      const gridSize = 90;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const { sparks: currentSparks, ideas: currentIdeas, wishes: currentWishes, selectedIdeaId: activeSelId } = stateRef.current;

      // 1.5 Update and Render Void Debris Particles (Atmospheric cosmic texture & interactions)
      const debrisSpeedFactor = Math.max(0.12, stateRef.current.millenniaSpeed);
      voidDebrisRef.current.forEach((d) => {
        // Natural slow drift
        d.x += d.vx * (debrisSpeedFactor * 2.6);
        d.y += d.vy * (debrisSpeedFactor * 2.6);
        d.rotation += d.vRot * (debrisSpeedFactor * 1.6);

        // Boundless toroidal screen wrap
        const dPad = 35;
        if (d.x < -dPad) d.x = width + dPad;
        else if (d.x > width + dPad) d.x = -dPad;
        if (d.y < -dPad) d.y = height + dPad;
        else if (d.y > height + dPad) d.y = -dPad;

        // Interaction with Sparks:
        // Proximity induces magnetic deflection and phosphorescent coloration from the spark
        for (let sIdx = 0; sIdx < currentSparks.length; sIdx++) {
          const s = currentSparks[sIdx];
          const dx = s.x - d.x;
          const dy = s.y - d.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 2304) { // within 48px
            const dist = Math.sqrt(distSq) || 1;
            const push = (1 - dist / 48) * 0.025 * debrisSpeedFactor;
            d.vx -= (dx / dist) * push * 0.45;
            d.vy -= (dy / dist) * push * 0.45;

            // Catch spark archetype glow
            const sparkCol = SPARK_COLORS[s.type] || SPARK_COLORS.desire;
            d.glowColor = sparkCol.primary;
            d.glowIntensity = Math.min(1, d.glowIntensity + (1 - dist / 48) * 0.35);

            // Micro-glint sparkle if very close
            if (dist < 15 && Math.random() < 0.1) {
              d.deflectionFlash = Math.min(1, d.deflectionFlash + 0.5);
            }
          }
        }

        // Interaction with Ideas:
        // Ideas exert gravitational pull proportional to mass, causing orbital deflection and halo excitation
        for (let iIdx = 0; iIdx < currentIdeas.length; iIdx++) {
          const idea = currentIdeas[iIdx];
          const dx = idea.x - d.x;
          const dy = idea.y - d.y;
          const distSq = dx * dx + dy * dy;
          const gravRadius = idea.radius + 105;
          if (distSq < gravRadius * gravRadius) {
            const dist = Math.sqrt(distSq) || 1;
            if (dist > idea.radius + 5) {
              // Gravitational pull toward massive idea
              const pullForce = (Math.min(idea.mass, 120) / (dist * dist + 120)) * 0.32 * debrisSpeedFactor;
              d.vx += (dx / dist) * pullForce;
              d.vy += (dy / dist) * pullForce;
            } else {
              // Core ricochet: microscopic deflection burst
              d.vx = -d.vx * 0.65 + (Math.random() - 0.5) * 0.1;
              d.vy = -d.vy * 0.65 + (Math.random() - 0.5) * 0.1;
              d.deflectionFlash = 1.0;
            }

            // Excite with the idea's spark type color
            const ideaCol = SPARK_COLORS[idea.sparkType] || SPARK_COLORS.desire;
            d.glowColor = ideaCol.primary;
            d.glowIntensity = Math.min(1, d.glowIntensity + 0.18);
          }
        }

        // Decay glow intensity and deflection flash
        d.glowIntensity = Math.max(0, d.glowIntensity - 0.007);
        d.deflectionFlash = Math.max(0, d.deflectionFlash - 0.028);

        // Clamp maximum drift speed
        const curSpd = Math.sqrt(d.vx * d.vx + d.vy * d.vy);
        const maxSpd = 0.65;
        if (curSpd > maxSpd) {
          d.vx = (d.vx / curSpd) * maxSpd;
          d.vy = (d.vy / curSpd) * maxSpd;
        }

        // Render Debris
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rotation);

        // Phosphorescent excitation halo when interacting
        if (d.glowIntensity > 0.05 && d.glowColor) {
          const glowR = d.size * (2.2 + d.glowIntensity * 2.8);
          const gGrad = ctx.createRadialGradient(0, 0, d.size * 0.2, 0, 0, glowR);
          gGrad.addColorStop(0, d.glowColor);
          gGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = gGrad;
          ctx.globalAlpha = d.glowIntensity * 0.55;
          ctx.beginPath();
          ctx.arc(0, 0, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Draw irregular polygonal micro-meteorite silhouette
        ctx.beginPath();
        d.vertices.forEach((v, idx) => {
          if (idx === 0) ctx.moveTo(v.x, v.y);
          else ctx.lineTo(v.x, v.y);
        });
        ctx.closePath();

        const baseAlpha = d.baseAlpha + d.glowIntensity * 0.45;
        ctx.globalAlpha = Math.min(1, baseAlpha);
        ctx.fillStyle = d.glowIntensity > 0.25 && d.glowColor ? d.glowColor : d.baseColor;
        ctx.fill();

        ctx.strokeStyle = d.glowIntensity > 0.35 && d.glowColor ? d.glowColor : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 0.5;
        ctx.stroke();

        // Micro-impact / deflection sparkle flash
        if (d.deflectionFlash > 0.1) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = d.deflectionFlash;
          ctx.beginPath();
          ctx.arc(0, 0, d.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      });

      // 2. Render Filament Attractions between close sparks with slow breathing
      ctx.lineWidth = 0.7;
      for (let i = 0; i < currentSparks.length; i++) {
        const s1 = currentSparks[i];
        for (let j = i + 1; j < currentSparks.length && j < i + 12; j++) {
          const s2 = currentSparks[j];
          const dx = s2.x - s1.x;
          const dy = s2.y - s1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 80) {
            const alpha = (1 - dist / 80) * 0.25 * (s1.energy + s2.energy) * 0.5;
            ctx.strokeStyle = s1.type === s2.type ? SPARK_COLORS[s1.type].glow : `rgba(226, 232, 240, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(s1.x, s1.y);
            ctx.lineTo(s2.x, s2.y);
            ctx.stroke();
          }
        }
      }

      // 3. Render Sparks with Entropy Visuals, Gentle Phosphorescent Trails, and Breathing Halos
      currentSparks.forEach((s) => {
        const col = SPARK_COLORS[s.type] || SPARK_COLORS.desire;
        const sparkBreathe = 1 + Math.sin(now * 0.0008 + (s.driftAngle || 0)) * 0.22;
        const energyRatio = Math.max(0.05, Math.min(1, s.energy));
        const radius = Math.max(0.6, s.size * (0.65 + energyRatio * 0.35));
        const haloRadius = radius * (2.2 + 2.0 * energyRatio) * sparkBreathe;

        // Faint lingering phosphorescent trail (scales with entropy energy)
        const trailAlpha = 0.15 + 0.85 * energyRatio;
        ctx.strokeStyle = col.glow;
        ctx.lineWidth = Math.max(0.5, 1.2 * energyRatio);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        const trailLength = 20 + 45 * energyRatio;
        ctx.lineTo(s.x - s.vx * trailLength, s.y - s.vy * trailLength);
        ctx.stroke();

        // Soft Radial Glow Halo (dims and shrinks as entropy drains energy)
        const haloGrad = ctx.createRadialGradient(s.x, s.y, radius * 0.3, s.x, s.y, haloRadius);
        haloGrad.addColorStop(0, col.primary);
        haloGrad.addColorStop(0.35, col.glow);
        haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Spark Core
        ctx.fillStyle = col.primary;
        ctx.beginPath();
        ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Bright white center spark (ancient pinpoint light, softer when decaying)
        ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + 0.6 * energyRatio})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, radius * (0.3 + 0.2 * energyRatio), 0, Math.PI * 2);
        ctx.fill();

        // Entropy Effect: When spark energy drops below 0.35, faint dissolution ember particles appear
        if (energyRatio < 0.35) {
          const emberPhase = (now * 0.003 + Number(s.id.slice(-3)) || 0) % (Math.PI * 2);
          const emberY = s.y - (Math.sin(emberPhase) * 6 + 4);
          const emberX = s.x + Math.cos(emberPhase) * 4;
          ctx.fillStyle = `rgba(148, 163, 184, ${0.15 + (0.35 - energyRatio) * 0.5})`;
          ctx.beginPath();
          ctx.arc(emberX, emberY, 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        // Freshly Replenished Spark: subtle radiant newborn sparkle
        if (energyRatio > 0.88) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 0.5;
          const crossSize = radius + 2.5;
          ctx.beginPath();
          ctx.moveTo(s.x - crossSize, s.y);
          ctx.lineTo(s.x + crossSize, s.y);
          ctx.moveTo(s.x, s.y - crossSize);
          ctx.lineTo(s.x, s.y + crossSize);
          ctx.stroke();
        }
      });

      // 4. Render Wishes (Bamboo Ribbon Streamers 🎋🌬️)
      currentWishes.forEach((w) => {
        const lifeRatio = w.life / w.maxLife;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2.5 * lifeRatio;
        ctx.lineCap = 'round';
        ctx.beginPath();

        const steps = 6;
        for (let s = 0; s <= steps; s++) {
          const segRatio = s / steps;
          const wave = Math.sin(w.curvePhase + segRatio * Math.PI * 2) * 12;
          const px = w.x - w.vx * segRatio * 18 + Math.cos(w.curvePhase + segRatio) * wave;
          const py = w.y - w.vy * segRatio * 18 + Math.sin(w.curvePhase + segRatio) * wave;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Wish head luminescent spark
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w.x, w.y, 3 * lifeRatio, 0, Math.PI * 2);
        ctx.fill();
      });

      // 5. Render Ideas
      let currentHovered: Idea | null = null;
      const mPos = mousePosRef.current;

      currentIdeas.forEach((idea) => {
        const isSelected = idea.id === activeSelId;
        const col = SPARK_COLORS[idea.sparkType] || SPARK_COLORS.desire;
        const pulse = Math.sin(idea.pulsePhase) * 3;
        const r = idea.radius + pulse;

        // Check hover
        if (mPos) {
          const dx = mPos.x - idea.x;
          const dy = mPos.y - idea.y;
          if (Math.sqrt(dx * dx + dy * dy) < r + 15) {
            currentHovered = idea;
          }
        }

        // Recognition Beam / Crown if Recognized 🔭
        if (idea.isRecognized) {
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(idea.x, 0);
          ctx.lineTo(idea.x, height);
          ctx.stroke();
          ctx.setLineDash([]);

          // Golden Diamond Crown
          ctx.strokeStyle = '#fbbf24';
          ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const crownY = idea.y - r - 14;
          ctx.moveTo(idea.x, crownY - 8);
          ctx.lineTo(idea.x + 8, crownY);
          ctx.lineTo(idea.x, crownY + 8);
          ctx.lineTo(idea.x - 8, crownY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Outer Mass Ring (gained from charge ⚡️🔋)
        const massRounds = Math.min(idea.mass, 200) / 20;
        ctx.strokeStyle = isSelected ? '#38bdf8' : col.glow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(idea.x, idea.y, r + 8, 0, Math.PI * 2);
        ctx.stroke();

        // Mass Tick Notches
        const ticks = Math.min(Math.floor(idea.mass / 5) + 3, 24);
        for (let t = 0; t < ticks; t++) {
          const angle = (t / ticks) * Math.PI * 2 + (idea.pulsePhase * 0.2);
          const t1 = r + 7;
          const t2 = r + 12;
          ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(255, 255, 255, 0.4)';
          ctx.beginPath();
          ctx.moveTo(idea.x + Math.cos(angle) * t1, idea.y + Math.sin(angle) * t1);
          ctx.lineTo(idea.x + Math.cos(angle) * t2, idea.y + Math.sin(angle) * t2);
          ctx.stroke();
        }

        // Sentience Halo (🧬) - Pulsating halo effect as sentience approaches 100%, shifting color to match spark type
        const sentienceRatio = Math.max(0, Math.min(1, idea.sentience / 100));

        // Color shifting: from neutral proto-notion mist (slate/indigo) to the vivid spark type color
        const neutralRgb: [number, number, number] = [148, 163, 184];
        const sparkPrimaryRgb = hexToRgb(col.primary);
        const sparkSecondaryRgb = hexToRgb(col.secondary || col.primary);

        // Color shift transition ramps up as sentience climbs towards 100%
        const colorShiftProgress = Math.pow(sentienceRatio, 0.9);
        const shiftedPrimary = lerpRgb(neutralRgb, sparkPrimaryRgb, colorShiftProgress);
        const shiftedSecondary = lerpRgb([99, 102, 241], sparkSecondaryRgb, colorShiftProgress);

        // Dynamic pulsation: quickens and deepens as sentience approaches 100%
        const pulseSpeed = 0.0022 + sentienceRatio * 0.0045;
        const pulseAmp = 0.15 + 0.48 * Math.pow(sentienceRatio, 1.8);
        const pulseFactor = Math.sin(now * pulseSpeed + idea.pulsePhase) * pulseAmp;

        // Dynamic halo radius expanding with sentience and breathing pulsation
        const haloRadius = r * (1.6 + 1.9 * sentienceRatio + pulseFactor);

        // Multi-layered pulsating coronal gradient
        const haloGrad = ctx.createRadialGradient(idea.x, idea.y, r * 0.35, idea.x, idea.y, haloRadius);
        const coreAlpha = 0.25 + 0.65 * sentienceRatio;
        const midAlpha = 0.15 + 0.45 * sentienceRatio;
        haloGrad.addColorStop(0, `rgba(${shiftedPrimary[0]}, ${shiftedPrimary[1]}, ${shiftedPrimary[2]}, ${coreAlpha})`);
        haloGrad.addColorStop(0.4, `rgba(${shiftedSecondary[0]}, ${shiftedSecondary[1]}, ${shiftedSecondary[2]}, ${midAlpha})`);
        haloGrad.addColorStop(0.75, col.glow);
        haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(idea.x, idea.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Pulsating coronal wave rings expanding outward as sentience approaches 100%
        if (sentienceRatio > 0.45) {
          const waveCount = sentienceRatio > 0.85 ? 3 : 2;
          for (let w = 0; w < waveCount; w++) {
            const wavePhase = (now * 0.0009 * (1 + sentienceRatio * 0.6) + idea.pulsePhase + (w * 0.35)) % 1;
            const waveR = r + wavePhase * (r * (1.4 + 2.2 * sentienceRatio));
            const waveAlpha = (1 - wavePhase) * (0.15 + 0.65 * sentienceRatio);

            ctx.strokeStyle = `rgba(${shiftedPrimary[0]}, ${shiftedPrimary[1]}, ${shiftedPrimary[2]}, ${waveAlpha})`;
            ctx.lineWidth = 1.0 + (1 - wavePhase) * 1.6;
            ctx.beginPath();
            ctx.arc(idea.x, idea.y, waveR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Radiating Coronal Rays when sentience approaches 100% (>= 80%)
        if (sentienceRatio >= 0.8) {
          ctx.save();
          const rayCount = 12;
          const rayLength = r * (0.8 + 0.9 * sentienceRatio + Math.sin(now * 0.004) * 0.2);
          const rayRot = now * 0.0006;
          ctx.strokeStyle = `rgba(${shiftedPrimary[0]}, ${shiftedPrimary[1]}, ${shiftedPrimary[2]}, ${0.25 + 0.35 * sentienceRatio})`;
          ctx.lineWidth = 1.2;
          for (let ray = 0; ray < rayCount; ray++) {
            const rayAngle = (ray / rayCount) * Math.PI * 2 + rayRot;
            const rStart = r + 4;
            const rEnd = r + 4 + rayLength;
            ctx.beginPath();
            ctx.moveTo(idea.x + Math.cos(rayAngle) * rStart, idea.y + Math.sin(rayAngle) * rStart);
            ctx.lineTo(idea.x + Math.cos(rayAngle) * rEnd, idea.y + Math.sin(rayAngle) * rEnd);
            ctx.stroke();
          }
          ctx.restore();
        }

        // High-Frequency Harmonic Sentience Ring (Triggered when Sentience >= 90%)
        if (idea.sentience >= 90) {
          ctx.save();
          const harmonicPhase = (now * 0.002) % (Math.PI * 2);
          const hr1 = r * 2.3 + Math.sin(harmonicPhase * 3) * 3;
          const hr2 = r * 2.65 + Math.cos(harmonicPhase * 2) * 4;

          // Celestial high-frequency purple/gold overtone rings matching spark archetype brilliance
          ctx.strokeStyle = `rgba(${shiftedPrimary[0]}, ${shiftedPrimary[1]}, ${shiftedPrimary[2]}, 0.55)`;
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(idea.x, idea.y, hr1, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
          ctx.lineWidth = 0.9;
          ctx.setLineDash([2, 6]);
          ctx.beginPath();
          ctx.arc(idea.x, idea.y, hr2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Electric Charge Arcs (⚡️)
        if (idea.charge > 1) {
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 1.5;
          for (let c = 0; c < idea.charge; c++) {
            const arcAngle = (c / idea.charge) * Math.PI * 2 + idea.pulsePhase * 2;
            const ax1 = idea.x + Math.cos(arcAngle) * (r + 4);
            const ay1 = idea.y + Math.sin(arcAngle) * (r + 4);
            const midAngle = arcAngle + 0.3;
            const axMid = idea.x + Math.cos(midAngle) * (r + 14);
            const ayMid = idea.y + Math.sin(midAngle) * (r + 14);
            const ax2 = idea.x + Math.cos(arcAngle + 0.6) * (r + 4);
            const ay2 = idea.y + Math.sin(arcAngle + 0.6) * (r + 4);

            ctx.beginPath();
            ctx.moveTo(ax1, ay1);
            ctx.lineTo(axMid, ayMid);
            ctx.lineTo(ax2, ay2);
            ctx.stroke();
          }
        }

        // Inner Core of Idea
        ctx.fillStyle = idea.status === 'ash' ? '#475569' : '#0f172a';
        ctx.beginPath();
        ctx.arc(idea.x, idea.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isSelected ? '#38bdf8' : col.primary;
        ctx.lineWidth = isSelected ? 2.5 : 1.5;
        ctx.stroke();

        // Periodic Symbol & Atomic Mass Label inside the core
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px "Space Mono", monospace';
        ctx.fillText(idea.symbol, idea.x, idea.y - 4);

        ctx.font = '9px "Space Mono", monospace';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.fillText(`${Math.round(idea.mass)} amu`, idea.x, idea.y + 11);

        // Orbiting Satellite Sparks
        const satCount = Math.min(idea.sparksCount, 8);
        for (let s = 0; s < satCount; s++) {
          const satAngle = (s / satCount) * Math.PI * 2 + idea.pulsePhase * 0.8;
          const satDist = r + 18 + Math.sin(satAngle * 3) * 4;
          const sx = idea.x + Math.cos(satAngle) * satDist;
          const sy = idea.y + Math.sin(satAngle) * satDist;

          ctx.fillStyle = col.primary;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Selection boundary indicator
        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.arc(idea.x, idea.y, r + 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });

      hoveredIdeaRef.current = currentHovered;

      // 6. Draw Hover Tooltip if hovering over an idea
      if (currentHovered && mPos) {
        const h = currentHovered as Idea;
        const boxWidth = 220;
        const boxHeight = 84;
        let bx = h.x + 25;
        let by = h.y - 40;
        if (bx + boxWidth > width - 10) bx = h.x - boxWidth - 25;
        if (by < 10) by = 10;
        if (by + boxHeight > height - 10) by = height - boxHeight - 10;

        ctx.fillStyle = 'rgba(9, 14, 26, 0.94)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxWidth, boxHeight, 8);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = 'bold 13px "Cinzel", serif';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(`${h.name} [${h.symbol}]`, bx + 12, by + 10);

        ctx.font = '11px "Space Mono", monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Mass: ${Math.round(h.mass)} amu | Charge: ${h.charge}⚡️`, bx + 12, by + 30);
        ctx.fillText(`Sentience: ${Math.round(h.sentience)}% 🧬 | ${h.ageMillennia} Millennia`, bx + 12, by + 46);

        ctx.font = 'italic 10px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = h.isRecognized ? '#fcd34d' : '#cbd5e1';
        const quoteSnippet = h.isRecognized ? "★ Recognized in cosmic memory" : `"${h.observableBelief.slice(0, 32)}..."`;
        ctx.fillText(quoteSnippet, bx + 12, by + 64);
      }

      ctx.restore();

      // Continuous Millennia time progression - slow and patient eon drift
      if (stateRef.current.millenniaSpeed > 0) {
        onTickMillennia(dt * stateRef.current.millenniaSpeed * 0.2);
      }

      animFrame = requestAnimationFrame(render);
    };

    animFrame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrame);
  }, [onTickMillennia]);

  // Mouse / Pointer Event Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    isMouseDownRef.current = true;
    mousePosRef.current = { x, y };

    const { activeTool, selectedSparkType, ideas } = stateRef.current;

    // Check if clicked an existing idea
    const clickedIdea = ideas.find((idea) => {
      const dx = idea.x - x;
      const dy = idea.y - y;
      return Math.sqrt(dx * dx + dy * dy) <= idea.radius + 15;
    });

    if (clickedIdea) {
      if (activeTool === 'charge') {
        onChargeIdea(clickedIdea.id);
        return;
      }
      if (activeTool === 'drain') {
        onDrainIdea(clickedIdea.id);
        return;
      }
      onSelectIdea(clickedIdea.id);
      return;
    }

    // Clicked empty void
    if (activeTool === 'spark') {
      onSpawnSparks(x, y, selectedSparkType, 5);
    } else if (activeTool === 'wish') {
      onCastWish(x, y);
    } else {
      onSelectIdea(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mousePosRef.current = { x, y };

    if (isMouseDownRef.current && stateRef.current.activeTool === 'spark') {
      // Spawn subtle drag stream
      if (Math.random() < 0.4) {
        onSpawnSparks(x, y, stateRef.current.selectedSparkType, 1);
      }
    }
  };

  const handlePointerUp = () => {
    isMouseDownRef.current = false;
  };

  return (
    <div
      ref={containerRef}
      id="paramecia-canvas-container"
      className="relative w-full h-full select-none overflow-hidden cursor-crosshair bg-[#050711]"
    >
      <canvas
        ref={canvasRef}
        id="paramecia-universe-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          isMouseDownRef.current = false;
          mousePosRef.current = null;
          hoveredIdeaRef.current = null;
        }}
        className="w-full h-full block touch-none"
      />
    </div>
  );
};
