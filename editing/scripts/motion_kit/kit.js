/* Ship Sh*t Show reusable SVG kinetic motion kit (zero external framework).
 *
 * Brand tokens (vault brand/tokens.json & brand/editing.md):
 *   charcoal #0D0D0D / #1B1B1B, white #FFFFFF, brand red #E83B3B.
 *   Hard cuts on beat boundaries (no alpha fades on entry/exit); crisp <0.5 s kinetic reveal inside each beat.
 *   Supports:
 *     - native 16:9 (1920x1080, behind-matted-host or full-size charcoal cutaway)
 *     - native 9:16 (1080x1920, full-size charcoal grid cutaway or overlay)
 *     - card (on-screen compact card below captions on sharp unblurred speaker)
 *
 * Driven deterministically frame-by-frame via window.initKit(spec) + window.renderAt(t).
 */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const C = {
    card: '#1B1B1B',
    green: '#4ADE80',
    grid: 'rgba(255,255,255,0.048)',
    ink: '#0D0D0D',
    line: 'rgba(255,255,255,0.22)',
    red: '#E83B3B',
    soft: 'rgba(255,255,255,0.78)',
    white: '#FFFFFF',
  };

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
  const easeOutBack = (x) => {
    const t = clamp(x);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  };
  const easeInOutCubic = (x) => {
    const t = clamp(x);
    return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  };

  function el(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function txt(parent, content, attrs) {
    const node = el(
      'text',
      {
        fill: C.white,
        'font-family': "'Space Grotesk', 'Arial Bold', Arial, sans-serif",
        'font-weight': '700',
        ...attrs,
      },
      parent,
    );
    node.textContent = String(content);
    return node;
  }

  // Minimum readable font size per format (9:16 mobile floor >= 28 px; 16:9 >= 22 px)
  function minFont(fmt) {
    if (fmt === '9x16') return 28;
    if (fmt === 'card') return 24;
    return 22;
  }

  // Safe boxes per format (design px)
  function defaultBox(fmt, spec) {
    if (fmt === '9x16') {
      // Clear of red asterisk (y400-520) & karaoke captions (y1120-1240), inside x48..888
      return { h: 550, w: 840, x: 48, y: 530 };
    }
    if (fmt === 'card') {
      const w = (spec && spec.width) || 460;
      const h = (spec && spec.height) || 280;
      return { h: h - 24, w: w - 24, x: 12, y: 12 };
    }
    // 16:9 behind-host safe band, clear of AST_16x9 & lower third
    return { h: 720, w: 1480, x: 140, y: 120 };
  }

  // Full-size brand-charcoal (#0D0D0D) architectural grid for snappy cutaways (9 Dec 2026 rule)
  function drawCharcoalGrid(g, W, H) {
    el('rect', { fill: C.ink, height: H, width: W, x: 0, y: 0 }, g);
    const step = 64;
    for (let x = 0; x <= W; x += step) {
      el(
        'line',
        { stroke: C.grid, 'stroke-width': 1, x1: x, x2: x, y1: 0, y2: H },
        g,
      );
    }
    for (let y = 0; y <= H; y += step) {
      el(
        'line',
        { stroke: C.grid, 'stroke-width': 1, x1: 0, x2: W, y1: y, y2: y },
        g,
      );
    }
  }

  function drawPanel(g, b, accentRed = false) {
    el(
      'rect',
      {
        fill: 'rgba(13,13,13,0.90)',
        height: b.h,
        rx: 22,
        stroke: accentRed ? C.red : C.line,
        'stroke-width': accentRed ? 3 : 2,
        width: b.w,
        x: b.x,
        y: b.y,
      },
      g,
    );
    // subtle corner registration crosshairs
    const m = 18;
    for (const [cx, cy] of [
      [b.x + m, b.y + m],
      [b.x + b.w - m, b.y + m],
      [b.x + m, b.y + b.h - m],
      [b.x + b.w - m, b.y + b.h - m],
    ]) {
      el(
        'line',
        {
          stroke: C.line,
          'stroke-width': 1.5,
          x1: cx - 6,
          x2: cx + 6,
          y1: cy,
          y2: cy,
        },
        g,
      );
      el(
        'line',
        {
          stroke: C.line,
          'stroke-width': 1.5,
          x1: cx,
          x2: cx,
          y1: cy - 6,
          y2: cy + 6,
        },
        g,
      );
    }
  }

  function formatNumber(val, decimals, comma) {
    if (comma) {
      return val.toLocaleString('en-US', {
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals,
      });
    }
    return val.toFixed(decimals);
  }

  // --- Reusable kinetic motifs (pure function of local beat time lt >= 0) ---

  function drawStatCounter(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    const ramp = Number(beat.ramp || 0.75);
    const p = easeOutCubic(lt / ramp);
    const pop = easeOutBack(lt / 0.28);
    if (beat.panel !== false) drawPanel(g, b, beat.accent === 'red');
    const cx = b.x + b.w / 2;
    const hasSub = Boolean(beat.sub_metric);
    const cy = b.y + b.h * (hasSub ? 0.44 : 0.5);
    const from = Number(beat.from ?? 0);
    const to = Number(beat.to ?? 0);
    const step = Number(beat.step || 0);
    let val = from + (to - from) * p;
    if (step > 0 && p < 0.999) val = Math.round(val / step) * step;
    const decimals = Number(beat.decimals ?? (Number.isInteger(to) ? 0 : 1));
    const numStr = `${beat.prefix || ''}${formatNumber(val, decimals, beat.comma !== false)}${beat.suffix || ''}`;
    const bigSize = Math.max(
      mf + 14,
      Math.round(Math.min(b.w * 0.14, b.h * (hasSub ? 0.28 : 0.4))),
    );

    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, Math.round(bigSize * 0.32)),
        'letter-spacing': '0.12em',
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.19,
      });
    }

    const numGroup = el(
      'g',
      { transform: `translate(${cx} ${cy}) scale(${pop})` },
      g,
    );
    txt(numGroup, numStr, {
      fill: beat.accent === 'red' ? C.red : C.white,
      'font-size': bigSize,
      'text-anchor': 'middle',
      x: 0,
      y: bigSize * 0.32,
    });

    // animated red progress bar / accent underline
    const barW = b.w * 0.8;
    const barY = cy + bigSize * 0.48;
    el(
      'rect',
      {
        fill: 'rgba(255,255,255,0.12)',
        height: 10,
        rx: 5,
        width: barW,
        x: cx - barW / 2,
        y: barY,
      },
      g,
    );
    const fillW = Math.max(0, barW * easeOutCubic(lt / ramp));
    if (fillW > 1) {
      el(
        'rect',
        {
          fill: C.red,
          height: 10,
          rx: 5,
          width: fillW,
          x: cx - barW / 2,
          y: barY,
        },
        g,
      );
    }

    if (hasSub) {
      const subAt = Number(beat.sub_at ?? 0.55);
      const sk = easeOutCubic((lt - subAt) / 0.28);
      if (sk > 0) {
        const sy = b.y + b.h * 0.84;
        txt(g, String(beat.sub_metric), {
          fill: C.white,
          'font-size': Math.max(mf, Math.round(bigSize * 0.48)),
          opacity: sk,
          'text-anchor': beat.pill ? 'start' : 'middle',
          x: beat.pill ? b.x + b.w * 0.1 : cx,
          y: sy,
        });
        if (beat.pill) {
          const pillW = Math.min(b.w * 0.42, 310);
          const pillH = Math.max(40, mf + 16);
          const px = b.x + b.w * 0.9 - pillW;
          const py = sy - pillH * 0.72;
          const pk = easeOutBack((lt - subAt - 0.15) / 0.25);
          if (pk > 0) {
            const pg = el(
              'g',
              {
                transform: `translate(${px + pillW / 2} ${py + pillH / 2}) scale(${pk})`,
              },
              g,
            );
            el(
              'rect',
              {
                fill: C.red,
                height: pillH,
                rx: 10,
                width: pillW,
                x: -pillW / 2,
                y: -pillH / 2,
              },
              pg,
            );
            txt(pg, String(beat.pill).toUpperCase(), {
              fill: C.white,
              'font-size': Math.max(mf, 28),
              'text-anchor': 'middle',
              x: 0,
              y: Math.round(mf * 0.34),
            });
          }
        }
      }
    } else if (beat.label) {
      txt(g, beat.label, {
        fill: C.soft,
        'font-size': Math.max(mf, Math.round(bigSize * 0.3)),
        'font-weight': '500',
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.84,
      });
    }
  }

  function drawBarCompare(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, false);
    const items = beat.items || [];
    const padX = b.w * 0.06;
    const padY = b.h * (beat.title ? 0.2 : 0.12);
    if (beat.title) {
      txt(g, String(beat.title).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, Math.round(b.h * 0.075)),
        'letter-spacing': '0.08em',
        x: b.x + padX,
        y: b.y + padY * 0.65,
      });
    }
    const maxAbs = Math.max(
      1,
      ...items.map((it) => Math.abs(Number(it.value || 0))),
    );
    const usableH = b.h - padY - b.h * 0.08;
    const rowH = usableH / Math.max(1, items.length);
    const labelW = b.w * 0.28;
    const valW = b.w * 0.18;
    const barMaxW = b.w - padX * 2 - labelW - valW - 20;

    items.forEach((it, idx) => {
      const start = idx * 0.1;
      const k = easeOutCubic((lt - start) / 0.45);
      const y = b.y + padY + idx * rowH;
      const barH = Math.min(44, rowH * 0.58);
      const cy = y + rowH * 0.5;
      const v = Number(it.value || 0);
      const w = Math.max(4, (Math.abs(v) / maxAbs) * barMaxW * k);
      const color =
        it.color === 'red' || v < 0
          ? C.red
          : it.color === 'green'
            ? C.green
            : C.white;
      const fz = Math.max(mf, Math.round(barH * 0.62));

      txt(g, it.label || '', {
        fill: C.white,
        'font-size': fz,
        x: b.x + padX,
        y: cy + fz * 0.32,
      });
      el(
        'rect',
        {
          fill: 'rgba(255,255,255,0.08)',
          height: barH,
          rx: 6,
          width: barMaxW,
          x: b.x + padX + labelW,
          y: cy - barH / 2,
        },
        g,
      );
      if (k > 0) {
        el(
          'rect',
          {
            fill: color,
            height: barH,
            rx: 6,
            width: w,
            x: b.x + padX + labelW,
            y: cy - barH / 2,
          },
          g,
        );
      }
      txt(g, it.display || `${v > 0 ? '+' : ''}${v}%`, {
        fill: color,
        'font-size': fz,
        x: b.x + padX + labelW + w + 14,
        y: cy + fz * 0.32,
      });
    });
  }

  function drawTimeline(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, false);
    const nodes = beat.nodes || [];
    const n = Math.max(1, nodes.length);
    const padX = b.w * 0.12;
    const y = b.y + b.h * 0.52;
    const span = b.w - padX * 2;
    const progress = easeOutCubic(lt / (beat.ramp || Math.max(0.6, n * 0.25)));

    el(
      'line',
      {
        stroke: C.line,
        'stroke-linecap': 'round',
        'stroke-width': 6,
        x1: b.x + padX,
        x2: b.x + padX + span,
        y1: y,
        y2: y,
      },
      g,
    );
    el(
      'line',
      {
        stroke: C.red,
        'stroke-linecap': 'round',
        'stroke-width': 6,
        x1: b.x + padX,
        x2: b.x + padX + span * progress,
        y1: y,
        y2: y,
      },
      g,
    );

    nodes.forEach((nd, i) => {
      const frac = n === 1 ? 0.5 : i / (n - 1);
      const nx = b.x + padX + span * frac;
      const t0 = frac * (beat.ramp || 0.8) * 0.7;
      const k = easeOutBack((lt - t0) / 0.26);
      if (k <= 0) return;
      const r = (nd.highlight ? 18 : 13) * k;
      el(
        'circle',
        {
          cx: nx,
          cy: y,
          fill: nd.highlight
            ? 'rgba(232,59,59,0.28)'
            : 'rgba(255,255,255,0.12)',
          r: r + 6,
        },
        g,
      );
      el(
        'circle',
        { cx: nx, cy: y, fill: nd.highlight ? C.red : C.white, r },
        g,
      );
      txt(g, nd.date || '', {
        fill: nd.highlight ? C.red : C.soft,
        'font-size': Math.max(mf, Math.round(b.h * 0.068)),
        'text-anchor': 'middle',
        x: nx,
        y: y - 34,
      });
      txt(g, nd.label || '', {
        fill: C.white,
        'font-size': Math.max(mf, Math.round(b.h * 0.072)),
        'text-anchor': 'middle',
        x: nx,
        y: y + 48,
      });
    });
  }

  function drawPulseNodes(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, beat.accent === 'red');
    const count = Math.max(4, Number(beat.nodes || 9));
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const rx = b.w * 0.34;
    const ry = b.h * 0.3;
    const pts = [[cx, cy]];
    for (let i = 0; i < count - 1; i++) {
      const a = (i / (count - 1)) * Math.PI * 2 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    const triggerAt = Number(beat.trigger_at ?? 0.9);
    const alert = lt >= triggerAt;

    for (let i = 1; i < pts.length; i++) {
      const k = easeOutCubic((lt - i * 0.05) / 0.28);
      if (k <= 0) continue;
      const [x1, y1] = pts[0];
      const [x2, y2] = pts[i];
      el(
        'line',
        {
          stroke: alert ? 'rgba(232,59,59,0.55)' : C.line,
          'stroke-width': 3,
          x1,
          x2: x1 + (x2 - x1) * k,
          y1,
          y2: y1 + (y2 - y1) * k,
        },
        g,
      );
    }
    pts.forEach(([x, y], i) => {
      const k = easeOutBack((lt - i * 0.05) / 0.24);
      if (k <= 0) return;
      const isCenter = i === 0;
      const r = (isCenter ? 26 : 14) * k;
      if (alert) {
        const ring = ((lt - triggerAt) * 1.4 + i * 0.15) % 1;
        el(
          'circle',
          {
            cx: x,
            cy: y,
            fill: 'none',
            opacity: (1 - ring) * 0.7,
            r: r + ring * 26,
            stroke: C.red,
            'stroke-width': 3,
          },
          g,
        );
      }
      el(
        'circle',
        { cx: x, cy: y, fill: isCenter || alert ? C.red : C.white, r },
        g,
      );
    });
    if (beat.label) {
      txt(g, beat.label, {
        fill: alert ? C.red : C.soft,
        'font-size': Math.max(mf, Math.round(b.h * 0.075)),
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h - 28,
      });
    }
  }

  function drawChecklist(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, false);
    const items = beat.items || [];
    const padX = b.w * 0.07;
    const topY = b.y + b.h * (beat.title ? 0.22 : 0.14);
    if (beat.title) {
      txt(g, String(beat.title).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, Math.round(b.h * 0.075)),
        'letter-spacing': '0.08em',
        x: b.x + padX,
        y: b.y + b.h * 0.13,
      });
    }
    const stepH = (b.h - (topY - b.y) - b.h * 0.08) / Math.max(1, items.length);
    items.forEach((label, i) => {
      const t0 = i * 0.22;
      const k = easeOutBack((lt - t0) / 0.26);
      if (k <= 0) return;
      const y = topY + i * stepH + stepH * 0.45;
      const r = Math.min(22, stepH * 0.3);
      el('circle', { cx: b.x + padX + r, cy: y, fill: C.red, r: r * k }, g);
      txt(g, String(i + 1), {
        fill: C.white,
        'font-size': Math.max(mf, Math.round(r * 1.15)),
        'text-anchor': 'middle',
        x: b.x + padX + r,
        y: y + r * 0.4,
      });
      txt(g, label, {
        fill: C.white,
        'font-size': Math.max(
          mf,
          Math.round(Math.min(stepH * 0.45, b.w * 0.044)),
        ),
        x: b.x + padX + r * 2 + 22,
        y: y + r * 0.36,
      });
    });
  }

  function drawSplitVs(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, false);
    const midX = b.x + b.w / 2;
    const divK = easeInOutCubic(lt / 0.32);
    el(
      'line',
      {
        stroke: C.red,
        'stroke-linecap': 'round',
        'stroke-width': 4,
        x1: midX,
        x2: midX,
        y1: b.y + 28,
        y2: b.y + 28 + (b.h - 56) * divK,
      },
      g,
    );
    const sides = [
      { cx: b.x + b.w * 0.25, data: beat.left || {}, t0: 0.04 },
      { cx: b.x + b.w * 0.75, data: beat.right || {}, t0: 0.2 },
    ];
    sides.forEach(({ data, cx, t0 }) => {
      const k = easeOutBack((lt - t0) / 0.28);
      if (k <= 0) return;
      const grp = el(
        'g',
        { transform: `translate(${cx} ${b.y + b.h * 0.52}) scale(${k})` },
        g,
      );
      txt(grp, String(data.eyebrow || '').toUpperCase(), {
        fill: data.accent === 'red' ? C.red : C.soft,
        'font-size': Math.max(mf, Math.round(b.h * 0.075)),
        'letter-spacing': '0.1em',
        'text-anchor': 'middle',
        x: 0,
        y: -b.h * 0.24,
      });
      txt(grp, data.big || '', {
        fill: data.accent === 'red' ? C.red : C.white,
        'font-size': Math.max(
          mf + 6,
          Math.round(Math.min(b.w * 0.072, b.h * 0.22)),
        ),
        'text-anchor': 'middle',
        x: 0,
        y: b.h * 0.06,
      });
      if (data.sub) {
        txt(grp, data.sub, {
          fill: C.soft,
          'font-size': Math.max(mf, Math.round(b.h * 0.07)),
          'font-weight': '500',
          'text-anchor': 'middle',
          x: 0,
          y: b.h * 0.28,
        });
      }
    });
  }

  // --- New Dec-9 snappy cutaway / kinetic motifs ---

  function drawHelix(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel === true) drawPanel(g, b, beat.accent === 'red');
    const cx = b.x + b.w / 2;
    const rev = easeOutCubic(lt / 0.32);

    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, 28),
        'letter-spacing': '0.16em',
        opacity: rev,
        'text-anchor': 'middle',
        x: cx,
        y: b.y + 42,
      });
    }

    // Animated double-helix SVG strands centered in upper half of box
    const hw = Math.min(b.w * 0.84, 680);
    const hx0 = cx - hw / 2;
    const hy = b.y + b.h * 0.33;
    const amp = Math.min(58, b.h * 0.12);
    const drawP = easeOutCubic((lt - 0.05) / 0.65);
    const segs = 48;
    const nDraw = Math.max(2, Math.round(segs * drawP));
    const ptsA = [];
    const ptsB = [];
    for (let i = 0; i <= nDraw; i++) {
      const f = i / segs;
      const x = hx0 + hw * f;
      const s = Math.sin(f * Math.PI * 3);
      ptsA.push(`${x.toFixed(1)},${(hy - s * amp).toFixed(1)}`);
      ptsB.push(`${x.toFixed(1)},${(hy + s * amp).toFixed(1)}`);
    }
    el(
      'polyline',
      {
        fill: 'none',
        points: ptsA.join(' '),
        stroke: C.white,
        'stroke-linecap': 'round',
        'stroke-width': 6,
      },
      g,
    );
    el(
      'polyline',
      {
        fill: 'none',
        points: ptsB.join(' '),
        stroke: C.red,
        'stroke-linecap': 'round',
        'stroke-width': 6,
      },
      g,
    );

    // Target lock reticle on center node
    const lockK = easeOutBack((lt - 0.42) / 0.35);
    if (lockK > 0) {
      const rot = (lt - 0.42) * 55;
      const rg = el(
        'g',
        {
          transform: `translate(${cx} ${hy}) rotate(${rot.toFixed(1)}) scale(${lockK})`,
        },
        g,
      );
      el(
        'circle',
        {
          cx: 0,
          cy: 0,
          fill: 'none',
          r: 44,
          stroke: C.red,
          'stroke-dasharray': '10 8',
          'stroke-width': 4,
        },
        rg,
      );
      const shrink = 1 - 0.65 * easeInOutCubic((lt - 1.6) / 0.6);
      el(
        'circle',
        {
          cx: 0,
          cy: 0,
          fill: C.red,
          opacity: shrink,
          r: Math.max(4, 14 * shrink),
        },
        rg,
      );
    }

    if (beat.headline) {
      const hk = easeOutBack((lt - 0.08) / 0.28);
      const hg = el(
        'g',
        { transform: `translate(${cx} ${b.y + b.h * 0.65}) scale(${hk})` },
        g,
      );
      txt(hg, String(beat.headline).toUpperCase(), {
        fill: beat.accent === 'red' ? C.red : C.white,
        'font-size': Math.max(mf + 28, Math.round(Math.min(b.w * 0.095, 74))),
        'text-anchor': 'middle',
        x: 0,
        y: 0,
      });
    }

    // Progress timeline bar at bottom
    const barW = Math.min(b.w * 0.88, 740);
    const bx = cx - barW / 2;
    const by = b.y + b.h * 0.77;
    el(
      'rect',
      {
        fill: 'rgba(255,255,255,0.14)',
        height: 14,
        rx: 7,
        width: barW,
        x: bx,
        y: by,
      },
      g,
    );
    const fillW = barW * easeInOutCubic((lt - 0.3) / 1.3);
    if (fillW > 1) {
      el(
        'rect',
        { fill: C.red, height: 14, rx: 7, width: fillW, x: bx, y: by },
        g,
      );
    }
    if (beat.start_label || beat.end_label) {
      txt(g, String(beat.start_label || ''), {
        fill: C.soft,
        'font-size': Math.max(mf, 28),
        x: bx,
        y: by + 48,
      });
      txt(g, String(beat.end_label || ''), {
        fill: C.red,
        'font-size': Math.max(mf, 28),
        'text-anchor': 'end',
        x: bx + barW,
        y: by + 48,
      });
    }
  }

  function drawShield(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel === true) drawPanel(g, b, beat.accent === 'red');
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h * 0.42;
    const rev = easeOutCubic(lt / 0.28);

    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, 28),
        'letter-spacing': '0.16em',
        opacity: rev,
        'text-anchor': 'middle',
        x: cx,
        y: b.y + 42,
      });
    }

    // Incoming red attack rays on left & right
    const rays = [
      [cx - 220, cy - 64, cx - 92, cy - 18],
      [cx - 220, cy, cx - 98, cy],
      [cx - 220, cy + 64, cx - 92, cy + 18],
      [cx + 220, cy - 64, cx + 92, cy - 18],
      [cx + 220, cy, cx + 98, cy],
      [cx + 220, cy + 64, cx + 92, cy + 18],
    ];
    rays.forEach(([x1, y1, x2, y2], idx) => {
      const k = easeOutCubic((lt - (0.35 + idx * 0.06)) / 0.28);
      if (k <= 0) return;
      el(
        'line',
        {
          stroke: C.red,
          'stroke-linecap': 'round',
          'stroke-width': 5,
          x1,
          x2: x1 + (x2 - x1) * k,
          y1,
          y2: y1 + (y2 - y1) * k,
        },
        g,
      );
    });

    // Hexagonal shield
    const sk = easeOutBack(lt / 0.34);
    const R = Math.min(96, b.h * 0.2);
    const hexPts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      hexPts.push(
        `${(Math.cos(a) * R).toFixed(1)},${(Math.sin(a) * R).toFixed(1)}`,
      );
    }
    const sg = el('g', { transform: `translate(${cx} ${cy}) scale(${sk})` }, g);
    el(
      'polygon',
      {
        fill: 'rgba(232,59,59,0.14)',
        points: hexPts.join(' '),
        stroke: C.white,
        'stroke-width': 6,
      },
      sg,
    );
    if (beat.glyph) {
      txt(sg, String(beat.glyph).toUpperCase(), {
        fill: C.white,
        'font-size': Math.max(mf + 16, 46),
        'text-anchor': 'middle',
        x: 0,
        y: 16,
      });
    }

    if (beat.headline) {
      txt(g, String(beat.headline).toUpperCase(), {
        fill: C.white,
        'font-size': Math.max(mf + 28, Math.round(Math.min(b.w * 0.09, 72))),
        opacity: rev,
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.78,
      });
    }
    if (beat.sub) {
      txt(g, String(beat.sub).toUpperCase(), {
        fill: C.soft,
        'font-size': Math.max(mf, 28),
        'font-weight': '500',
        opacity: easeOutCubic((lt - 0.16) / 0.28),
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.91,
      });
    }
  }

  function drawCurve(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel === true) drawPanel(g, b, beat.accent === 'red');
    const cx = b.x + b.w / 2;
    const rev = easeOutCubic(lt / 0.28);

    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, 28),
        'letter-spacing': '0.16em',
        opacity: rev,
        'text-anchor': 'middle',
        x: cx,
        y: b.y + 42,
      });
    }

    const cw = Math.min(b.w * 0.86, 720);
    const ch = Math.min(b.h * 0.38, 210);
    const x0 = cx - cw / 2;
    const y0 = b.y + b.h * 0.18;
    const yBase = y0 + ch;

    // Axes
    el(
      'line',
      {
        stroke: C.line,
        'stroke-width': 3,
        x1: x0,
        x2: x0 + cw,
        y1: yBase,
        y2: yBase,
      },
      g,
    );
    el(
      'line',
      { stroke: C.line, 'stroke-width': 3, x1: x0, x2: x0, y1: y0, y2: yBase },
      g,
    );

    // Exponential curve sampled cleanly (x^4)
    const drawP = easeInOutCubic((lt - 0.1) / 0.95);
    const steps = 40;
    const nDraw = Math.max(2, Math.round(steps * drawP));
    const pts = [];
    let lastX = x0;
    let lastY = yBase;
    for (let i = 0; i <= nDraw; i++) {
      const f = i / steps;
      const px = x0 + cw * f;
      const py = yBase - ch * (0.04 + 0.94 * f ** 4);
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
      lastX = px;
      lastY = py;
    }
    el(
      'polyline',
      {
        fill: 'none',
        points: pts.join(' '),
        stroke: C.red,
        'stroke-linecap': 'round',
        'stroke-width': 8,
      },
      g,
    );

    if (drawP > 0.92) {
      const dk = easeOutBack((lt - 1.0) / 0.26);
      el(
        'circle',
        {
          cx: lastX,
          cy: lastY,
          fill: C.white,
          r: Math.max(4, 14 * dk),
          stroke: C.red,
          'stroke-width': 6,
        },
        g,
      );
    }

    const xLabels = beat.x_labels || ['1900', '2000', 'NOW'];
    xLabels.forEach((lbl, idx) => {
      const frac = xLabels.length === 1 ? 0.5 : idx / (xLabels.length - 1);
      const isLast = idx === xLabels.length - 1;
      txt(g, String(lbl), {
        fill: isLast ? C.red : C.soft,
        'font-size': Math.max(mf, 28),
        'text-anchor': idx === 0 ? 'start' : isLast ? 'end' : 'middle',
        x: x0 + cw * frac,
        y: yBase + 38,
      });
    });

    if (beat.headline) {
      txt(g, String(beat.headline).toUpperCase(), {
        fill: C.white,
        'font-size': Math.max(mf + 28, Math.round(Math.min(b.w * 0.09, 72))),
        opacity: rev,
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.81,
      });
    }
    if (beat.sub) {
      txt(g, String(beat.sub).toUpperCase(), {
        fill: C.soft,
        'font-size': Math.max(mf, 28),
        'font-weight': '500',
        opacity: easeOutCubic((lt - 0.16) / 0.28),
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.93,
      });
    }
  }

  function drawCalendarStamp(g, b, beat, lt, fmt) {
    const mf = minFont(fmt);
    if (beat.panel !== false) drawPanel(g, b, true);
    const tileS = Math.min(144, b.h * 0.72);
    const tx = b.x + 28;
    const ty = b.y + (b.h - tileS) / 2;
    const sk = easeOutBack(lt / 0.28);
    const rot = -12 * (1 - easeOutCubic(lt / 0.28));

    const tg = el(
      'g',
      {
        transform: `translate(${tx + tileS / 2} ${ty + tileS / 2}) rotate(${rot.toFixed(1)}) scale(${sk})`,
      },
      g,
    );
    el(
      'rect',
      {
        fill: '#141414',
        height: tileS,
        rx: 16,
        stroke: C.red,
        'stroke-width': 3,
        width: tileS,
        x: -tileS / 2,
        y: -tileS / 2,
      },
      tg,
    );
    el(
      'rect',
      {
        fill: C.red,
        height: tileS * 0.34,
        rx: 12,
        width: tileS,
        x: -tileS / 2,
        y: -tileS / 2,
      },
      tg,
    );
    txt(tg, String(beat.day || 'MON').toUpperCase(), {
      fill: C.white,
      'font-size': Math.max(mf, 28),
      'letter-spacing': '0.1em',
      'text-anchor': 'middle',
      x: 0,
      y: -tileS * 0.24,
    });
    txt(tg, String(beat.date || '09'), {
      fill: C.white,
      'font-size': Math.max(mf + 18, Math.round(tileS * 0.38)),
      'text-anchor': 'middle',
      x: 0,
      y: tileS * 0.32,
    });

    const textX = tx + tileS + 28;
    const rev = easeOutCubic(lt / 0.25);
    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.max(mf, 28),
        'letter-spacing': '0.12em',
        opacity: rev,
        x: textX,
        y: b.y + b.h * 0.28,
      });
    }
    if (beat.headline) {
      txt(g, String(beat.headline).toUpperCase(), {
        fill: C.white,
        'font-size': Math.max(
          mf + 14,
          Math.round(Math.min((b.w - tileS - 80) * 0.11, 48)),
        ),
        opacity: rev,
        x: textX,
        y: b.y + b.h * 0.58,
      });
    }
    if (beat.sub) {
      txt(g, String(beat.sub), {
        fill: C.soft,
        'font-size': Math.max(mf, 28),
        'font-weight': '500',
        opacity: easeOutCubic((lt - 0.1) / 0.25),
        x: textX,
        y: b.y + b.h * 0.82,
      });
    }
  }

  const MOTIFS = {
    bar_compare: drawBarCompare,
    calendar_stamp: drawCalendarStamp,
    checklist: drawChecklist,
    curve: drawCurve,
    helix: drawHelix,
    pulse_nodes: drawPulseNodes,
    shield: drawShield,
    split_vs: drawSplitVs,
    stat_counter: drawStatCounter,
    timeline: drawTimeline,
  };

  let SPEC = { beats: [], format: '16x9', height: 1080, width: 1920 };

  function injectFonts(fontsDir) {
    if (!fontsDir) return;
    const existing = document.getElementById('kit-fonts');
    if (existing) existing.remove();
    const style = document.createElement('style');
    style.id = 'kit-fonts';
    const base = fontsDir.startsWith('file://')
      ? fontsDir
      : `file://${fontsDir}`;
    style.textContent = `
      @font-face {
        font-family: 'Space Grotesk';
        src: url('${base}/SpaceGrotesk-Bold.ttf') format('truetype');
        font-weight: 700;
        font-style: normal;
      }
      @font-face {
        font-family: 'Space Grotesk';
        src: url('${base}/SpaceGrotesk-Medium.ttf') format('truetype');
        font-weight: 500;
        font-style: normal;
      }
    `;
    document.head.appendChild(style);
  }

  window.initKit = function initKit(spec) {
    SPEC = spec || SPEC;
    if (SPEC.fontsDir) injectFonts(SPEC.fontsDir);
    const svg = document.getElementById('canvas');
    svg.setAttribute('width', String(SPEC.width || 1920));
    svg.setAttribute('height', String(SPEC.height || 1080));
    svg.setAttribute(
      'viewBox',
      `0 0 ${SPEC.width || 1920} ${SPEC.height || 1080}`,
    );
  };

  window.renderAt = function renderAt(t) {
    const svg = document.getElementById('canvas');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const active = (SPEC.beats || []).filter((bt) => t >= bt.a && t < bt.b);
    if (!active.length) return false;
    const fmt = SPEC.format || '16x9';
    const W = SPEC.width || 1920;
    const H = SPEC.height || 1080;
    // If any active beat is a full-size cutaway, paint brand-charcoal grid ground once behind all beats
    if (active.some((bt) => bt.mode === 'cutaway')) {
      const bg = el('g', { 'data-layer': 'cutaway-bg' }, svg);
      drawCharcoalGrid(bg, W, H);
    }
    for (const beat of active) {
      const fn = MOTIFS[beat.kind];
      if (!fn) continue;
      const box = beat.box
        ? { h: beat.box[3], w: beat.box[2], x: beat.box[0], y: beat.box[1] }
        : defaultBox(fmt, SPEC);
      const g = el(
        'g',
        {
          'data-beat-kind': beat.kind,
          'data-beat-mode': beat.mode || 'overlay',
        },
        svg,
      );
      fn(g, box, beat, Math.max(0, t - beat.a), fmt);
    }
    return true;
  };

  window.KIT_MOTIFS = Object.keys(MOTIFS);
})();
