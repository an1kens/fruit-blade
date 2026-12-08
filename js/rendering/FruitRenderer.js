/** Cut-face colours per fruit (rim = skin edge, band = pale layer under skin). */
const FLESH = {
  apple: { rim: '#c81f36', flesh: '#fff3d4', center: '#fff8e6', detail: 'core', core: '#f1dca4', seed: '#4e342e' },
  orange: { rim: '#f57c00', band: '#fff3e0', flesh: '#ffa726', center: '#fff3e0', detail: 'segments', line: 'rgba(255, 243, 224, 0.85)' },
  banana: { size: 0.4, rim: '#e9c22b', flesh: '#fff5cf', center: '#f4e6b0', detail: 'seedRing', ring: 0.18, seeds: 3, seed: '#b8a26a' },
  watermelon: { rim: '#2e7d32', band: '#eaf7d8', flesh: '#ff4d5e', center: '#ff6b78', detail: 'seedRing', ring: 0.55, seeds: 9, seed: '#1b1b1b' },
  pineapple: { rim: '#d99a1e', flesh: '#ffe36b', center: '#fff4b8', detail: 'none' },
  strawberry: { rim: '#d81b3c', flesh: '#ff7f96', center: '#fff0f3', detail: 'none' },
  mango: { rim: '#f57c00', flesh: '#ffbf2e', center: '#ffd36b', detail: 'pit', pit: '#f3e2b0' },
  kiwi: { rim: '#6d4c2a', flesh: '#7cc242', center: '#f4f1d6', detail: 'seedRing', ring: 0.32, seeds: 14, seed: '#1b1b1b' },
  coconut: { rim: '#4e342e', band: '#fffdf5', flesh: '#fffdf5', center: '#eef3f8', detail: 'none' },
  peach: { rim: '#e8705a', flesh: '#ffc27a', center: '#ffd9a0', detail: 'pit', pit: '#8d4a2b' },
};

/**
 * Fruit/bomb rendering — illustrated sprites when loaded, procedural fallback otherwise.
 */
export class FruitRenderer {
  constructor(assetLoader = null) {
    this.assetLoader = assetLoader;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    this._motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this._motionMq?.addEventListener?.('change', (e) => {
      this.reducedMotion = e.matches;
    });
  }

  setAssetLoader(assetLoader) {
    this.assetLoader = assetLoader;
  }

  drawSprite(ctx, type, entity, scale = 2.38, category = 'fruits') {
    const img = category === 'fruits'
      ? this.assetLoader?.get(type)
      : this.assetLoader?.get(category, type);
    if (!img) return false;

    const { x, y, radius, rotation } = entity;
    const size = radius * scale;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.shadowColor = 'rgba(55, 40, 65, 0.32)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
    return true;
  }

  drawBombFuse(ctx, bomb) {
    const { x, y, radius, fusePhase, rotation = 0 } = bomb;
    const spark = 0.5 + 0.5 * Math.sin(fusePhase || 0);
    const r = 4 + spark * 3;
    // Fuse tip in the sprite is at (74, 14) of 128; follow the bomb's spin
    const s = (radius * 2.38) / 128;
    const fx = (74 - 64) * s;
    const fy = (14 - 64) * s;
    const tx = x + fx * Math.cos(rotation) - fy * Math.sin(rotation);
    const ty = y + fx * Math.sin(rotation) + fy * Math.cos(rotation);
    ctx.save();
    const glow = ctx.createRadialGradient(tx, ty, 0, tx, ty, r * 3);
    glow.addColorStop(0, 'rgba(255, 200, 80, 0.9)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d0';
    ctx.beginPath();
    ctx.arc(tx, ty, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  /**
   * Menu fruit with label and selection glow.
   */
  drawMenuFruit(ctx, menuFruit) {
    const { x, y, radius, rotation, selected, label, sublabel, compact, labelSide, hero } = menuFruit;
    const isChoice = menuFruit.group === 'mode' || menuFruit.group === 'difficulty';
    const focus = menuFruit.keyboardFocus;
    const locked = menuFruit.locked === true;
    const ringPad = compact ? 6 : 8;
    const pulseT = menuFruit.selectionPulse
      ? Math.max(0, (menuFruit.selectionPulse - performance.now()) / 450)
      : 0;
    const body = '"Nunito Sans", "Segoe UI", sans-serif';
    const display = '"Fredoka", "Segoe UI", sans-serif';

    ctx.save();

    // Soft glow disc behind the hero (PLAY) fruit so it reads as the main action
    if (hero && !locked) {
      const glow = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 1.9);
      glow.addColorStop(0, 'rgba(255, 213, 79, 0.32)');
      glow.addColorStop(1, 'rgba(255, 213, 79, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    if (selected || focus) {
      ctx.save();
      const ringColor = focus ? '#69f0ae' : '#ffd54f';
      ctx.fillStyle = focus ? 'rgba(105, 240, 174, 0.14)' : 'rgba(255, 213, 79, 0.16)';
      ctx.beginPath();
      ctx.arc(x, y, radius + ringPad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = compact ? 3 : 4;
      ctx.shadowColor = ringColor;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, radius + ringPad + pulseT * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isChoice) {
      // Unselected options get a faint outline so they still read as buttons
      ctx.strokeStyle = 'rgba(255, 250, 245, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius + ringPad, 0, Math.PI * 2);
      ctx.stroke();
      if (pulseT > 0) {
        ctx.strokeStyle = `rgba(255, 213, 79, ${pulseT})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, radius + ringPad + pulseT * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.save();
    if ((isChoice && !selected && !focus) || locked) ctx.globalAlpha = locked ? 0.45 : 0.7;
    this.drawFruit(ctx, { ...menuFruit, x, y, rotation });
    ctx.restore();

    if (locked) {
      ctx.restore();
      return; // the calibration ring + status replace PLAY's label
    }

    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 6;
    const labelColor = selected ? '#ffd54f' : '#fffaf5';
    const subColor = selected ? 'rgba(255, 213, 79, 0.9)' : 'rgba(255, 250, 245, 0.72)';

    if (labelSide === 'left' || labelSide === 'right') {
      const dir = labelSide === 'left' ? -1 : 1;
      const tx = x + dir * (radius + ringPad + 16);
      ctx.textAlign = labelSide === 'left' ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = labelColor;
      ctx.font = `600 ${compact ? 18 : 22}px ${display}`;
      ctx.fillText(label, tx, sublabel ? y - 10 : y);
      if (sublabel) {
        ctx.font = `600 14px ${body}`;
        ctx.fillStyle = subColor;
        ctx.fillText(sublabel, tx, y + 13);
      }
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const labelY = y + radius + ringPad + (hero ? 30 : 20);
      ctx.fillStyle = hero ? '#fff' : labelColor;
      ctx.font = hero
        ? `700 ${Math.round(Math.max(24, radius * 0.38))}px ${display}`
        : `600 ${compact ? 15 : 17}px ${display}`;
      ctx.fillText(label, x, labelY);
      if (sublabel) {
        ctx.font = `600 ${hero ? 14 : 13}px ${body}`;
        ctx.fillStyle = hero ? 'rgba(255, 250, 245, 0.8)' : subColor;
        ctx.fillText(sublabel, x, labelY + (hero ? 20 : 17));
      }
    }

    ctx.restore();
  }

  drawFruit(ctx, fruit) {
    if (fruit.isBomb) {
      if (this.drawSprite(ctx, 'bomb', fruit)) {
        this.drawBombFuse(ctx, fruit);
        return;
      }
      this.drawBomb(ctx, fruit);
      return;
    }

    if (fruit.isPowerUp) {
      this.drawPowerUpBanana(ctx, fruit);
      return;
    }

    if (this.drawSprite(ctx, fruit.type, fruit)) return;

    const fn = {
      apple: this.drawApple,
      banana: this.drawBanana,
      orange: this.drawOrange,
      watermelon: this.drawWatermelon,
      pineapple: this.drawPineapple,
      strawberry: this.drawStrawberry,
      mango: this.drawMango,
      kiwi: this.drawKiwi,
      coconut: this.drawCoconut,
      peach: this.drawPeach,
    }[fruit.type];

    if (fn) fn.call(this, ctx, fruit);
    else this.drawApple(ctx, fruit);
  }

  /**
   * One half of a sliced fruit. The cut runs along the swipe, and the cut
   * side shows the fruit's flesh (seeds, segments, pit...) seen at an angle.
   */
  drawSlicedPiece(ctx, piece) {
    const r = piece.radius;
    // Visible body radius of the sprite (body is ~42/128 of the sprite box)
    const vr = r * 0.78;
    const spin = piece.rotation - (piece.initialRotation ?? piece.rotation);
    const cutAngle = (piece.sliceAngle ?? 0) + Math.PI / 2 + spin;

    ctx.save();
    ctx.globalAlpha = piece.alpha;
    ctx.translate(piece.x, piece.y);
    ctx.rotate(cutAngle);

    // Keep one half: the 'left' piece flies toward -x in this frame
    ctx.beginPath();
    if (piece.side === 'left') ctx.rect(-r * 1.4, -r * 1.4, r * 1.4, r * 2.8);
    else ctx.rect(0, -r * 1.4, r * 1.4, r * 2.8);
    ctx.clip();

    this.drawFruit(ctx, {
      type: piece.fruitType,
      def: piece.def,
      radius: r,
      rotation: (piece.initialRotation ?? 0) - ((piece.sliceAngle ?? 0) + Math.PI / 2),
      x: 0,
      y: 0,
    });

    this.drawCutFace(ctx, piece.fruitType, vr);
    ctx.restore();
  }

  /** Flesh of each fruit, drawn as a squashed disc along the cut line. */
  drawCutFace(ctx, type, vr) {
    const F = FLESH[type] || FLESH.apple;
    vr *= F.size || 1; // thin fruit (banana) get a smaller cut face
    ctx.save();
    ctx.scale(0.42, 1);

    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, vr);
    g.addColorStop(0, F.center || F.flesh);
    g.addColorStop(0.7, F.flesh);
    g.addColorStop(F.band ? 0.86 : 0.93, F.flesh);
    if (F.band) g.addColorStop(0.9, F.band);
    g.addColorStop(1, F.rim);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, vr, 0, Math.PI * 2);
    ctx.fill();

    const dot = (x, y, rx, ry, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    switch (F.detail) {
      case 'segments': {
        ctx.strokeStyle = F.line;
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * vr * 0.85, Math.sin(a) * vr * 0.85);
          ctx.stroke();
        }
        break;
      }
      case 'seedRing': {
        const n = F.seeds || 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          dot(Math.cos(a) * vr * F.ring, Math.sin(a) * vr * F.ring, vr * 0.05, vr * 0.09, F.seed);
        }
        break;
      }
      case 'core':
        dot(0, 0, vr * 0.22, vr * 0.34, F.core);
        dot(-vr * 0.06, -vr * 0.08, vr * 0.05, vr * 0.09, F.seed);
        dot(vr * 0.06, vr * 0.06, vr * 0.05, vr * 0.09, F.seed);
        break;
      case 'pit':
        dot(0, 0, vr * 0.3, vr * 0.42, F.pit);
        break;
      default:
        break;
    }

    // Wet shine along the cut
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(-vr * 0.25, -vr * 0.35, vr * 0.18, vr * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawBomb(ctx, bomb) {
    const { x, y, radius, fusePhase } = bomb;
    ctx.save();
    ctx.translate(x, y);

    // Body
    const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius);
    grad.addColorStop(0, '#424242');
    grad.addColorStop(1, '#212121');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Skull icon
    ctx.fillStyle = '#bdbdbd';
    ctx.font = `bold ${radius}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('☠', 0, 2);

    // Fuse spark
    const spark = 0.5 + 0.5 * Math.sin(fusePhase);
    ctx.fillStyle = `rgba(255, ${Math.floor(100 + spark * 155)}, 0, ${0.6 + spark * 0.4})`;
    ctx.beginPath();
    ctx.arc(0, -radius - 6, 4 + spark * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawApple(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius);
    grad.addColorStop(0, c.highlight);
    grad.addColorStop(1, c.main);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Stem & leaf
    ctx.strokeStyle = c.stem;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, -radius - 10);
    ctx.stroke();
    ctx.fillStyle = c.leaf;
    ctx.beginPath();
    ctx.ellipse(6, -radius - 8, 8, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawBanana(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.strokeStyle = c.main;
    ctx.lineWidth = radius * 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.6, 0.3, Math.PI - 0.3);
    ctx.stroke();

    ctx.fillStyle = c.tip;
    ctx.beginPath();
    ctx.arc(radius * 0.55, -radius * 0.35, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawPowerUpBanana(ctx, fruit) {
    const { x, y, radius, rotation } = fruit;
    const powerType = fruit.powerType || 'freeze';

    if (this.drawSprite(ctx, powerType, { x, y, radius, rotation }, 2.5, 'powerups')) {
      return;
    }

    const palette = {
      freeze: { fill: '#4FC3F7', icon: '❄' },
      frenzy: { fill: '#FF5252', icon: '!' },
      double: { fill: '#69F0AE', icon: '×2' },
    };
    const c = palette[powerType] || palette.freeze;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.lineCap = 'round';
    ctx.lineWidth = radius * 0.54;
    ctx.strokeStyle = '#FFEB3B';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.58, 0.35, Math.PI - 0.35);
    ctx.stroke();

    ctx.fillStyle = c.fill;
    ctx.strokeStyle = '#6B5344';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFAF5';
    ctx.font = `bold ${Math.round(radius * 0.3)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.icon, 0, 1);

    ctx.restore();
  }

  drawOrange(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const grad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, 0, 0, 0, radius);
    grad.addColorStop(0, c.highlight);
    grad.addColorStop(1, c.main);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Segments
    ctx.strokeStyle = c.segment;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawWatermelon(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Stripes
    ctx.strokeStyle = c.highlight;
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 12, -radius);
      ctx.lineTo(i * 8, radius);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawPineapple(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.85, radius, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crosshatch
    ctx.strokeStyle = c.cross;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.3;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 8, -radius);
      ctx.lineTo(i * 8 + 10, radius);
      ctx.stroke();
    }

    // Leaves
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.leaf;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 10, -radius - 8, 6, 14, i * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawStrawberry(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.85 + radius * 0.1);
    }
    ctx.closePath();
    ctx.fill();

    // Seeds (deterministic positions — avoid flicker across frames)
    ctx.fillStyle = c.seed;
    const seed = fruit.id || 1;
    for (let i = 0; i < 12; i++) {
      const a = ((seed * 7 + i * 53) % 360) * (Math.PI / 180);
      const r = ((seed * 3 + i * 17) % 100) / 100 * radius * 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r + 5, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Leaves
    ctx.fillStyle = c.leaf;
    ctx.beginPath();
    ctx.ellipse(0, -radius + 2, radius * 0.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawMango(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const grad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, 0, 0, 0, radius);
    grad.addColorStop(0, c.highlight);
    grad.addColorStop(0.6, c.main);
    grad.addColorStop(1, c.blush);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.85, radius, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawKiwi(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.flesh;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.75, 0, Math.PI * 2);
    ctx.fill();

    // Seeds ring
    ctx.fillStyle = c.seed;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * 0.45, Math.sin(a) * radius * 0.45, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawCoconut(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius);
    grad.addColorStop(0, c.highlight);
    grad.addColorStop(1, c.main);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Fibers
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.stroke();
    }

    // Eyes
    ctx.fillStyle = '#3e2723';
    for (const [ex, ey] of [[-8, -6], [8, -6], [0, 8]]) {
      ctx.beginPath();
      ctx.ellipse(ex, ey, 4, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawPeach(ctx, fruit) {
    const { x, y, radius, rotation, def } = fruit;
    const c = def.colors;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.2, 0, 0, 0, radius);
    grad.addColorStop(0, c.highlight);
    grad.addColorStop(0.7, c.main);
    grad.addColorStop(1, c.blush);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crease
    ctx.strokeStyle = c.blush;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(6, 0, 0, radius);
    ctx.stroke();

    ctx.restore();
  }
}
