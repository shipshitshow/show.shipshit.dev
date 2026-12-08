/* Ship Sh*t Show reusable GSAP + SVG motion kit.
 *
 * Brand tokens (vault brand/tokens.json & brand/editing.md):
 *   charcoal #0D0D0D / #1B1B1B, white #FFFFFF, brand red #E83B3B.
 *   Hard cuts on beat boundaries (no alpha fades on entry/exit); crisp kinetic motion inside each beat.
 *   Supports native 16:9 (1920x1080, behind-matted-host) and 9:16 (1080x1920, T1 blur cutaway or card).
 *
 * Driven deterministically frame-by-frame via window.initKit(spec) + window.renderAt(t).
 */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const C = {
    card: '#1B1B1B',
    green: '#4ADE80',
    ink: '#0D0D0D',
    line: 'rgba(255,255,255,0.22)',
    red: '#E83B3B',
    soft: 'rgba(255,255,255,0.72)',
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

  // Safe boxes per format (design px)
  function defaultBox(fmt) {
    if (fmt === '9x16') return { h: 560, w: 812, x: 76, y: 540 }; // clear of red asterisk (y400-520) & captions (y1180)
    if (fmt === 'card') return { h: 240, w: 420, x: 20, y: 20 }; // compact card below captions in full layout
    return { h: 720, w: 1480, x: 140, y: 120 }; // 16:9 behind-host safe band, clear of AST_16x9 & lower third
  }

  function drawPanel(g, b, accentRed = false) {
    el(
      'rect',
      {
        fill: 'rgba(13,13,13,0.82)',
        height: b.h,
        rx: 24,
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

  // --- Reusable kinetic motifs (pure function of local beat time lt >= 0) ---

  function drawStatCounter(g, b, beat, lt) {
    const p = easeOutCubic(lt / (beat.ramp || 0.75));
    const pop = easeOutBack(lt / 0.28);
    if (beat.panel !== false) drawPanel(g, b, beat.accent === 'red');
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h * 0.48;
    const from = Number(beat.from ?? 0);
    const to = Number(beat.to ?? 0);
    const val = from + (to - from) * p;
    const decimals = Number(beat.decimals ?? (Number.isInteger(to) ? 0 : 1));
    const numStr = `${beat.prefix || ''}${val.toFixed(decimals)}${beat.suffix || ''}`;
    const bigSize = Math.round(Math.min(b.w * 0.22, b.h * 0.42));

    if (beat.eyebrow) {
      txt(g, String(beat.eyebrow).toUpperCase(), {
        fill: C.red,
        'font-size': Math.round(bigSize * 0.2),
        'letter-spacing': '0.14em',
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.2,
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

    // animated red accent underline
    const lineW = b.w * 0.45 * easeOutCubic((lt - 0.12) / 0.45);
    if (lineW > 1) {
      el(
        'line',
        {
          stroke: C.red,
          'stroke-linecap': 'round',
          'stroke-width': 5,
          x1: cx - lineW / 2,
          x2: cx + lineW / 2,
          y1: cy + bigSize * 0.5,
          y2: cy + bigSize * 0.5,
        },
        g,
      );
    }

    if (beat.label) {
      txt(g, beat.label, {
        fill: C.soft,
        'font-size': Math.round(bigSize * 0.24),
        'font-weight': '500',
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h * 0.82,
      });
    }
  }

  function drawBarCompare(g, b, beat, lt) {
    if (beat.panel !== false) drawPanel(g, b, false);
    const items = beat.items || [];
    const padX = b.w * 0.06;
    const padY = b.h * (beat.title ? 0.2 : 0.12);
    if (beat.title) {
      txt(g, String(beat.title).toUpperCase(), {
        fill: C.red,
        'font-size': Math.round(b.h * 0.075),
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
    const valW = b.w * 0.15;
    const barMaxW = b.w - padX * 2 - labelW - valW - 20;

    items.forEach((it, idx) => {
      const start = idx * 0.1;
      const k = easeOutCubic((lt - start) / 0.55);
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

      txt(g, it.label || '', {
        fill: C.white,
        'font-size': Math.round(barH * 0.62),
        x: b.x + padX,
        y: cy + barH * 0.25,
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
        'font-size': Math.round(barH * 0.62),
        x: b.x + padX + labelW + w + 14,
        y: cy + barH * 0.25,
      });
    });
  }

  function drawTimeline(g, b, beat, lt) {
    if (beat.panel !== false) drawPanel(g, b, false);
    const nodes = beat.nodes || [];
    const n = Math.max(1, nodes.length);
    const padX = b.w * 0.1;
    const y = b.y + b.h * 0.52;
    const span = b.w - padX * 2;
    const progress = easeOutCubic(lt / (beat.ramp || Math.max(0.8, n * 0.35)));

    // baseline rail + red progress sweep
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
      const t0 = frac * (beat.ramp || 1.0) * 0.8;
      const k = easeOutBack((lt - t0) / 0.28);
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
        'font-size': Math.round(b.h * 0.068),
        'text-anchor': 'middle',
        x: nx,
        y: y - 34,
      });
      txt(g, nd.label || '', {
        fill: C.white,
        'font-size': Math.round(b.h * 0.072),
        'text-anchor': 'middle',
        x: nx,
        y: y + 48,
      });
    });
  }

  function drawPulseNodes(g, b, beat, lt) {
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
    const triggerAt = Number(beat.trigger_at ?? 1.2);
    const alert = lt >= triggerAt;

    for (let i = 1; i < pts.length; i++) {
      const k = easeOutCubic((lt - i * 0.08) / 0.3);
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
      const k = easeOutBack((lt - i * 0.07) / 0.25);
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
        'font-size': Math.round(b.h * 0.075),
        'text-anchor': 'middle',
        x: cx,
        y: b.y + b.h - 28,
      });
    }
  }

  function drawChecklist(g, b, beat, lt) {
    if (beat.panel !== false) drawPanel(g, b, false);
    const items = beat.items || [];
    const padX = b.w * 0.07;
    const topY = b.y + b.h * (beat.title ? 0.22 : 0.14);
    if (beat.title) {
      txt(g, String(beat.title).toUpperCase(), {
        fill: C.red,
        'font-size': Math.round(b.h * 0.075),
        'letter-spacing': '0.08em',
        x: b.x + padX,
        y: b.y + b.h * 0.13,
      });
    }
    const stepH = (b.h - (topY - b.y) - b.h * 0.08) / Math.max(1, items.length);
    items.forEach((label, i) => {
      const t0 = i * 0.35;
      const k = easeOutBack((lt - t0) / 0.26);
      if (k <= 0) return;
      const y = topY + i * stepH + stepH * 0.45;
      const r = Math.min(20, stepH * 0.3);
      el('circle', { cx: b.x + padX + r, cy: y, fill: C.red, r: r * k }, g);
      txt(g, String(i + 1), {
        fill: C.white,
        'font-size': Math.round(r * 1.15),
        'text-anchor': 'middle',
        x: b.x + padX + r,
        y: y + r * 0.36,
      });
      txt(g, label, {
        fill: C.white,
        'font-size': Math.round(Math.min(stepH * 0.45, b.w * 0.042)),
        x: b.x + padX + r * 2 + 22,
        y: y + r * 0.36,
      });
    });
  }

  function drawSplitVs(g, b, beat, lt) {
    if (beat.panel !== false) drawPanel(g, b, false);
    const midX = b.x + b.w / 2;
    const divK = easeInOutCubic(lt / 0.4);
    el(
      'line',
      {
        stroke: C.red,
        'stroke-linecap': 'round',
        'stroke-width': 4,
        x1: midX,
        x2: midX,
        y1: b.y + 36,
        y2: b.y + 36 + (b.h - 72) * divK,
      },
      g,
    );
    const sides = [
      { cx: b.x + b.w * 0.25, data: beat.left || {}, t0: 0.05 },
      { cx: b.x + b.w * 0.75, data: beat.right || {}, t0: 0.3 },
    ];
    sides.forEach(({ data, cx, t0 }) => {
      const k = easeOutBack((lt - t0) / 0.3);
      if (k <= 0) return;
      const grp = el(
        'g',
        { transform: `translate(${cx} ${b.y + b.h * 0.5}) scale(${k})` },
        g,
      );
      txt(grp, String(data.eyebrow || '').toUpperCase(), {
        fill: data.accent === 'red' ? C.red : C.soft,
        'font-size': Math.round(b.h * 0.065),
        'letter-spacing': '0.12em',
        'text-anchor': 'middle',
        x: 0,
        y: -b.h * 0.24,
      });
      txt(grp, data.big || '', {
        fill: data.accent === 'red' ? C.red : C.white,
        'font-size': Math.round(Math.min(b.w * 0.09, b.h * 0.22)),
        'text-anchor': 'middle',
        x: 0,
        y: b.h * 0.06,
      });
      txt(grp, data.sub || '', {
        fill: C.soft,
        'font-size': Math.round(b.h * 0.065),
        'font-weight': '500',
        'text-anchor': 'middle',
        x: 0,
        y: b.h * 0.26,
      });
    });
  }

  const MOTIFS = {
    bar_compare: drawBarCompare,
    checklist: drawChecklist,
    pulse_nodes: drawPulseNodes,
    split_vs: drawSplitVs,
    stat_counter: drawStatCounter,
    timeline: drawTimeline,
  };

  let SPEC = { beats: [], format: '16x9', height: 1080, width: 1920 };

  window.initKit = function initKit(spec) {
    SPEC = spec || SPEC;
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
    for (const beat of active) {
      const fn = MOTIFS[beat.kind];
      if (!fn) continue;
      const box = beat.box
        ? { h: beat.box[3], w: beat.box[2], x: beat.box[0], y: beat.box[1] }
        : defaultBox(SPEC.format || '16x9');
      const g = el('g', {}, svg);
      fn(g, box, beat, Math.max(0, t - beat.a));
    }
    return true;
  };

  window.KIT_MOTIFS = Object.keys(MOTIFS);
})();
