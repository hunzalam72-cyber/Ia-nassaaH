export type AvatarMode = 'off' | 'stage' | 'corner';

export interface TalkingAvatarOptions {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  timeSec: number;
  speakAmp: number; // 0..1 real voiceover loudness envelope
  actorRole?: string;
  visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
  actionDescription?: string;
  mode: Exclude<AvatarMode, 'off'>;
  isUrduChar?: boolean;
  captionPos?: 'bottom' | 'center' | 'top';
}

type PoseAction = 'talking' | 'walking' | 'celebrating' | 'thinking' | 'pointing' | 'working';

function resolvePose(raw?: string, timeSec = 0): PoseAction {
  const s = (raw || '').toLowerCase();
  if (s.includes('walk') || s.includes('run') || s.includes('move') || s.includes('step') || s.includes('travel')) {
    return 'walking';
  }
  if (s.includes('celebrat') || s.includes('cheer') || s.includes('jump') || s.includes('win') || s.includes('happy')) {
    return 'celebrating';
  }
  if (s.includes('think') || s.includes('wonder') || s.includes('plan') || s.includes('listen')) {
    return 'thinking';
  }
  if (s.includes('point') || s.includes('show') || s.includes('explain') || s.includes('present')) {
    return 'pointing';
  }
  if (s.includes('work') || s.includes('build') || s.includes('type') || s.includes('fight') || s.includes('action')) {
    return 'working';
  }
  // Gently vary gesture pose over long scenes so the character feels alive
  const cycle = Math.floor(timeSec / 7) % 3;
  if (cycle === 1) return 'pointing';
  return 'talking';
}

function getPaletteForRole(role: string, style: 'human-realistic' | 'cartoon' | 'anime') {
  const r = role.toLowerCase();
  const isChild = r === 'boy' || r === 'girl';
  const isFemale = r === 'woman' || r === 'girl';
  const isElder = r === 'elder';

  if (style === 'anime') {
    return {
      skin: isElder ? '#F1D4BF' : '#FFE3CC',
      skinShadow: '#E3B496',
      hair: isElder ? '#D6DAE3' : isFemale ? '#241B46' : '#1E293B',
      shirt: isFemale ? '#7C3AED' : '#2563EB',
      shirtDark: isFemale ? '#5B21B6' : '#1D4ED8',
      accent: '#38BDF8',
      iris: isFemale ? '#6D28D9' : '#0284C7',
      isFemale,
      isElder,
      isChild,
      hasBeard: !isFemale && isElder,
      hasScarf: false,
    };
  }

  return {
    skin: isElder ? '#D9A986' : '#E8BA94',
    skinShadow: '#C7926D',
    hair: isElder ? '#E2E8F0' : isFemale ? '#231712' : '#1A1A22',
    shirt: isFemale ? '#0D9488' : isElder ? '#334155' : isChild ? '#F59E0B' : '#0F766E',
    shirtDark: isFemale ? '#0F766E' : isElder ? '#1E293B' : isChild ? '#D97706' : '#115E59',
    accent: isChild ? '#FDE68A' : '#34D399',
    iris: '#2B1B17',
    isFemale,
    isElder,
    isChild,
    hasBeard: !isFemale && (isElder || r === 'man'),
    hasScarf: isFemale && !isChild,
  };
}

function drawRoundedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function drawTalkingAvatar(opts: TalkingAvatarOptions) {
  const {
    ctx,
    canvasW,
    canvasH,
    timeSec,
    speakAmp,
    actorRole = 'man',
    visualStyle = 'cartoon',
    actionDescription,
    mode,
    isUrduChar = false,
    captionPos = 'bottom',
  } = opts;

  const amp = Math.min(1, Math.max(0, speakAmp));
  const pose = resolvePose(actionDescription, timeSec);
  const pal = getPaletteForRole(actorRole, visualStyle);

  // Determine avatar bounding region & scale
  let cx = canvasW * 0.5;
  let cy = canvasH * 0.56;
  let scale = Math.min(canvasW, canvasH) / 560;

  ctx.save();
  if (mode === 'corner') {
    const pipSize = Math.round(Math.min(canvasW, canvasH) * 0.3);
    const pad = Math.round(Math.min(canvasW, canvasH) * 0.038);
    const px = isUrduChar ? pad : canvasW - pipSize - pad;
    const py =
      captionPos === 'top'
        ? canvasH - pipSize - pad
        : Math.max(pad, canvasH - pipSize - Math.round(canvasH * 0.19));

    // Studio rounded PiP container
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(10, 15, 36, 0.88)';
    ctx.beginPath();
    ctx.roundRect(px, py, pipSize, pipSize, Math.round(pipSize * 0.14));
    ctx.fill();
    ctx.restore();

    // Clip character inside card
    ctx.beginPath();
    ctx.roundRect(px, py, pipSize, pipSize, Math.round(pipSize * 0.14));
    ctx.clip();

    // Soft glowing studio backdrop inside PiP reacting to voice
    const bg = ctx.createRadialGradient(
      px + pipSize * 0.5,
      py + pipSize * 0.42,
      pipSize * 0.08,
      px + pipSize * 0.5,
      py + pipSize * 0.5,
      pipSize * 0.7
    );
    bg.addColorStop(0, amp > 0.12 ? 'rgba(16, 185, 129, 0.38)' : 'rgba(99, 102, 241, 0.25)');
    bg.addColorStop(1, 'rgba(9, 14, 35, 0.96)');
    ctx.fillStyle = bg;
    ctx.fillRect(px, py, pipSize, pipSize);

    cx = px + pipSize * 0.5;
    cy = py + pipSize * 0.68;
    scale = (pipSize / 235) * 0.95;

    // Animated ring around active speaking presenter
    ctx.save();
    ctx.strokeStyle = amp > 0.12 ? '#34D399' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = Math.max(2, pipSize * 0.018);
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 2, pipSize - 4, pipSize - 4, Math.round(pipSize * 0.13));
    ctx.stroke();
    ctx.restore();
  } else {
    // Full-stage mode: soft cinematic vignette behind character so they stand out over background art
    const stageGlow = ctx.createRadialGradient(
      canvasW * 0.5,
      canvasH * 0.45,
      Math.min(canvasW, canvasH) * 0.08,
      canvasW * 0.5,
      canvasH * 0.5,
      Math.max(canvasW, canvasH) * 0.58
    );
    stageGlow.addColorStop(0, amp > 0.14 ? 'rgba(255, 244, 214, 0.16)' : 'rgba(16, 185, 129, 0.09)');
    stageGlow.addColorStop(1, 'rgba(6, 9, 24, 0.34)');
    ctx.fillStyle = stageGlow;
    ctx.fillRect(0, 0, canvasW, canvasH);

    cx = canvasW * 0.5 + (pose === 'walking' ? Math.sin(timeSec * 2.2) * canvasW * 0.025 : 0);
    cy = canvasH * (captionPos === 'bottom' ? 0.56 : 0.61);
    scale = (Math.min(canvasW, canvasH) / 480) * (pal.isChild ? 0.88 : 1.0);
  }

  // Living breathing, talking nod & pose bobbing
  const walkBounce = pose === 'walking' ? Math.abs(Math.sin(timeSec * 7.5)) * 12 : 0;
  const celebBounce = pose === 'celebrating' ? Math.abs(Math.sin(timeSec * 6.5)) * 16 : 0;
  const idleBreath = Math.sin(timeSec * 2.8) * 3.5;
  const speakBounce = amp * 5.5;
  const headTilt =
    Math.sin(timeSec * 2.1) * 0.03 +
    (amp > 0.1 ? Math.sin(timeSec * 5.3) * 0.045 * amp : 0) +
    (pose === 'thinking' ? 0.09 : 0);

  ctx.translate(cx, cy - walkBounce - celebBounce - idleBreath - speakBounce);
  ctx.scale(scale, scale);

  // Subtle ambient shadow under character in stage mode
  if (mode === 'stage') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 148, 86, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Torso & Arms ----
  const shoulderY = 18;
  const hipY = 135;

  // Arms behind/beside body driven by active pose + speech loudness
  const gWave = Math.sin(timeSec * 6.0) * (10 + amp * 26);
  const gWaveAlt = Math.cos(timeSec * 5.1) * (10 + amp * 22);

  let lElbow = { x: -82, y: 74 };
  let lHand = { x: -92, y: 112 - amp * 28 + gWave * 0.45 };
  let rElbow = { x: 82, y: 74 };
  let rHand = { x: 92, y: 112 - amp * 30 - gWaveAlt * 0.45 };

  if (pose === 'celebrating') {
    lElbow = { x: -96, y: -10 };
    lHand = { x: -116 + Math.sin(timeSec * 9) * 14, y: -88 + Math.cos(timeSec * 9) * 10 };
    rElbow = { x: 96, y: -10 };
    rHand = { x: 116 + Math.cos(timeSec * 9) * 14, y: -88 + Math.sin(timeSec * 9) * 10 };
  } else if (pose === 'pointing') {
    lElbow = { x: -84, y: 68 };
    lHand = { x: -90, y: 108 + Math.sin(timeSec * 3.5) * 6 };
    rElbow = { x: 102, y: 32 };
    rHand = { x: 148 + Math.sin(timeSec * 6) * 8, y: -6 - amp * 16 };
  } else if (pose === 'thinking') {
    lElbow = { x: -72, y: 80 };
    lHand = { x: -24, y: 80 };
    rElbow = { x: 76, y: 50 };
    rHand = { x: 26, y: -4 };
  } else if (pose === 'walking') {
    const swing = Math.sin(timeSec * 7.5) * 34;
    lElbow = { x: -76, y: 68 + swing * 0.35 };
    lHand = { x: -84, y: 110 + swing };
    rElbow = { x: 76, y: 68 - swing * 0.35 };
    rHand = { x: 84, y: 110 - swing };
  } else if (pose === 'working') {
    lElbow = { x: -86, y: 58 };
    lHand = { x: -46 + Math.sin(timeSec * 12) * 8, y: 82 + Math.cos(timeSec * 12) * 6 };
    rElbow = { x: 86, y: 58 };
    rHand = { x: 46 + Math.cos(timeSec * 12) * 8, y: 82 + Math.sin(timeSec * 12) * 6 };
  } else if (amp > 0.14) {
    // Expressive talking hand gestures
    lElbow = { x: -92, y: 58 - amp * 12 };
    lHand = { x: -110 + gWave * 0.35, y: 38 - amp * 26 };
    rElbow = { x: 92, y: 58 - amp * 12 };
    rHand = { x: 110 + gWaveAlt * 0.35, y: 38 - amp * 26 };
  }

  // Draw shoulders & jacket torso
  ctx.fillStyle = pal.shirtDark;
  ctx.beginPath();
  ctx.moveTo(-66, shoulderY + 4);
  ctx.quadraticCurveTo(0, shoulderY - 14, 66, shoulderY + 4);
  ctx.lineTo(54, hipY);
  ctx.lineTo(-54, hipY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.shirt;
  ctx.beginPath();
  ctx.moveTo(-54, shoulderY + 8);
  ctx.quadraticCurveTo(0, shoulderY - 8, 54, shoulderY + 8);
  ctx.lineTo(44, hipY);
  ctx.lineTo(-44, hipY);
  ctx.closePath();
  ctx.fill();

  // Collar / V-neck detail
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(-20, shoulderY + 4);
  ctx.lineTo(0, shoulderY + 34);
  ctx.lineTo(20, shoulderY + 4);
  ctx.closePath();
  ctx.fill();

  // Left & Right articulated sleeves + hands
  drawRoundedLimb(ctx, -56, shoulderY + 14, lElbow.x, lElbow.y, 26, pal.shirt);
  drawRoundedLimb(ctx, lElbow.x, lElbow.y, lHand.x, lHand.y, 22, pal.shirt);
  drawRoundedLimb(ctx, 56, shoulderY + 14, rElbow.x, rElbow.y, 26, pal.shirt);
  drawRoundedLimb(ctx, rElbow.x, rElbow.y, rHand.x, rHand.y, 22, pal.shirt);

  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(lHand.x, lHand.y, 13, 0, Math.PI * 2);
  ctx.arc(rHand.x, rHand.y, 13, 0, Math.PI * 2);
  ctx.fill();

  // Celebration sparkles!
  if (pose === 'celebrating') {
    ctx.save();
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2 + timeSec * 1.4;
      const rad = 115 + Math.sin(timeSec * 5 + s) * 20;
      const sx = Math.cos(ang) * rad;
      const sy = -45 + Math.sin(ang) * (rad * 0.65);
      ctx.fillStyle = s % 2 === 0 ? '#FDE047' : '#34D399';
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + (s % 2) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- Neck & Head ----
  ctx.save();
  ctx.translate(0, 6);
  ctx.rotate(headTilt);

  // Neck
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.roundRect(-16, -24, 32, 34, 12);
  ctx.fill();

  // Female scarf / back hair
  if (pal.hasScarf) {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(0, -68, 66, 76, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.isFemale) {
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.ellipse(0, -62, 65, 76, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ears
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.ellipse(-54, -68, 11, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(54, -68, 11, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face oval with soft gradient
  const faceGrad = ctx.createRadialGradient(-14, -84, 8, 0, -68, 66);
  faceGrad.addColorStop(0, '#FFE4CB');
  faceGrad.addColorStop(0.55, pal.skin);
  faceGrad.addColorStop(1, pal.skinShadow);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(0, -70, 54, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
  ctx.beginPath();
  ctx.ellipse(-30, -56, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(30, -56, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  if (!pal.hasScarf) {
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.arc(0, -84, 54, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(36, -108, 0, -102);
    ctx.quadraticCurveTo(-36, -108, -54, -80);
    ctx.closePath();
    ctx.fill();
  } else {
    // Neat hijab frame edge
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -68, 56, 65, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }

  // Beard / mustache for man & elder
  if (pal.hasBeard) {
    ctx.fillStyle = pal.hair;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.ellipse(0, -26, 36, 20, 0, 0, Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---- Eyes (Natural periodic blink + subtle look shift) ----
  const blinkCycle = timeSec % 3.4;
  const isBlinking = blinkCycle > 3.22;
  const lookX = Math.sin(timeSec * 0.9) * 2.5;
  const eyeY = -74;

  [-21, 21].forEach((ex) => {
    if (isBlinking) {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 10, eyeY);
      ctx.quadraticCurveTo(ex, eyeY + 4, ex + 10, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 11, visualStyle === 'anime' ? 12 : 9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.iris;
      ctx.beginPath();
      ctx.arc(ex + lookX, eyeY, visualStyle === 'anime' ? 6.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0B0F1A';
      ctx.beginPath();
      ctx.arc(ex + lookX, eyeY, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Catchlight sparkle
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + lookX - 2, eyeY - 2.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Expressive eyebrows reacting to voice energy & pose
  const browLift = amp * 5 + (pose === 'celebrating' ? 5 : 0);
  ctx.strokeStyle = pal.hair === '#E2E8F0' ? '#94A3B8' : pal.hair;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-32, eyeY - 15 - browLift);
  ctx.quadraticCurveTo(-21, eyeY - 20 - browLift, -10, eyeY - 15 - browLift);
  ctx.moveTo(10, eyeY - 15 - browLift - (pose === 'thinking' ? 5 : 0));
  ctx.quadraticCurveTo(21, eyeY - 20 - browLift - (pose === 'thinking' ? 5 : 0), 32, eyeY - 15 - browLift);
  ctx.stroke();

  // Nose
  ctx.strokeStyle = 'rgba(130, 75, 45, 0.45)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.quadraticCurveTo(4, -56, -2, -52);
  ctx.stroke();

  // ---- Real-Time Voice Lip-Sync Mouth ----
  const mouthY = -36;
  const syllableOsc = 0.65 + 0.35 * Math.sin(timeSec * 19.0);
  const mouthOpen = amp > 0.06 ? Math.min(1, amp * 1.45 * syllableOsc) : 0;

  if (mouthOpen < 0.08) {
    // Calm friendly smile
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, mouthY);
    ctx.quadraticCurveTo(0, mouthY + 8, 14, mouthY);
    ctx.stroke();
  } else {
    const mw = 13 + (1 - mouthOpen) * 5;
    const mh = 5 + mouthOpen * 15;
    ctx.fillStyle = '#4C0519';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + mh * 0.25, mw, mh, 0, 0, Math.PI * 2);
    ctx.fill();

    // Top teeth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-mw * 0.68, mouthY - mh * 0.52, mw * 1.36, Math.min(5, mh * 0.45), 2);
    ctx.fill();

    // Tongue
    if (mouthOpen > 0.32) {
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(0, mouthY + mh * 0.72, mw * 0.55, mh * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + mh * 0.25, mw, mh, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore(); // head
  ctx.restore(); // outer
}
