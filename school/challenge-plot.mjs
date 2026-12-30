const ink = '#e5e9f3',
  muted = '#a4afbf',
  teal = '#79e3d3',
  gold = '#f7bf85',
  bg = '#101319';
export function createPlot(plot, data, cut, select) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = [],
    locked = false,
    overhead = false,
    geom = '',
    phase = 0,
    frame = 0;
  const targets = data.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'target';
    b.innerHTML = '<span></span>';
    b.setAttribute('aria-label', `${p.id}，${p.ball ? '公开' : '受限'}，距离 ${p.d.toFixed(2)}`);
    b.onclick = () => select(p.id);
    return b;
  });
  for (const button of [...targets].sort((a, b) =>
    a.getAttribute('aria-label').localeCompare(b.getAttribute('aria-label')),
  ))
    plot.parentElement.append(button);
  function line(x, y, X, Y, color, w = 1, opacity = 1, dash = '') {
    return `<path d="M${x} ${y}L${X} ${Y}" stroke="${color}" stroke-width="${w}" opacity="${opacity}" stroke-dasharray="${dash || 'none'}"/>`;
  }
  function dot(x, y, r, fill, stroke = 'none', width = 1) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  }
  function text(x, y, v, color, size, anchor = 'middle') {
    return `<text class="label" x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" font-size="${size}">${v}</text>`;
  }
  function smooth(v) {
    let p = Math.min(1, Math.max(0, v));
    return p * p * (3 - 2 * p);
  }
  function draw() {
    const W = plot.clientWidth,
      H = plot.clientHeight,
      m = W < 650,
      cx = W * 0.497,
      cy = H * 0.502,
      k = overhead ? 1 : Math.min(m ? 0.96 : 0.59, (H / W) * 1.35),
      unit = Math.min((W - (m ? 18 : 72)) / 9.6, (H - 22) / (9.5 * k)),
      F = m ? 13 : W < 850 ? 15 : 17,
      R = m ? 6 : 8;
    const xx = (r, a) => cx + r * unit * Math.cos((a * Math.PI) / 180),
      yy = (r, a) => cy + r * k * unit * Math.sin((a * Math.PI) / 180);
    const ring = (r, c, sw, op, fill = 'none', dash = 'none') =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${r * unit}" ry="${r * unit * k}" stroke="${c}" stroke-width="${sw}" fill="${fill}" opacity="${op}" stroke-dasharray="${dash}"/>`;

    const signature = [W, H, k].join('-');
    if (geom !== signature) {
      geom = signature;
      let grid = '';
      for (let j = -20; j <= 20; j++) {
        let d = unit * j * 0.5;
        for (let a of [27, 117]) {
          const ca = Math.cos((a * Math.PI) / 180),
            sa = Math.sin((a * Math.PI) / 180),
            x = cx - d * sa,
            y = cy + d * ca * k;
          grid += line(
            x - 1600 * ca,
            y - 1600 * sa * k,
            x + 1600 * ca,
            y + 1600 * sa * k,
            '#93a7c9',
            j === 0 ? 1 : 0.8,
            j === 0 ? 0.34 : 0.17,
          );
        }
      }
      let markings = '';
      for (let r = 1; r <= 4; r++) {
        markings += ring(r, '#71839e', 0.9, 0.42, 'none', r % 2 ? '2 5' : 'none');
      }
      for (let i = 0; i < 144; i++) {
        let a = i * 2.5;
        markings += line(
          xx(4.57, a),
          yy(4.57, a),
          xx(i % 6 ? 4.62 : 4.7, a),
          yy(i % 6 ? 4.62 : 4.7, a),
          '#8c9cb3',
          1,
          i % 6 ? 0.29 : 0.6,
        );
      }
      plot.innerHTML = `<defs><radialGradient id="fade"><stop offset="0" stop-color="white"/><stop offset=".58" stop-color="white" stop-opacity=".82"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient><mask id="mask"><ellipse cx="${cx}" cy="${cy}" rx="${Math.max(W * 0.51, unit * 5.5)}" ry="${H * 0.56}" fill="url(#fade)"/></mask><radialGradient id="fill"><stop stop-color="#7ddacb" stop-opacity=".01"/><stop offset="1" stop-color="#7ddacb" stop-opacity=".115"/></radialGradient><pattern id="hatch" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(36)"><path d="M0 0V7" stroke="${teal}" stroke-opacity=".15"/></pattern></defs><g mask="url(#mask)">${grid}</g>${markings}<g id="scene"></g>`;
    }

    const radius = data[cut - 1].d * smooth(phase),
      visible = radius > 0;
    let scene = visible
      ? ring(radius, teal, 1.3, 0.89, 'url(#fill)') + ring(radius, 'none', 0, 0.9, 'url(#hatch)')
      : '';
    const offsets = [
      [16, -10, 'start'],
      [0, 29, 'middle'],
      [12, 25, 'start'],
      [0, -20, 'middle'],
      [0, 31, 'middle'],
      [0, 30, 'middle'],
      [0, 28, 'middle'],
      [4, -19, 'middle'],
      [-5, -20, 'start'],
    ];
    for (const v of data) {
      const { id, d, angle, i, ball } = v,
        x = xx(d, angle),
        y = yy(d, angle),
        c = ball ? teal : ink,
        ix = selected.indexOf(id),
        isOn = ix >= 0;
      const el = targets[i];
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.disabled = locked;
      el.setAttribute('aria-pressed', String(isOn));
      scene += line(cx, cy, x, y, c, isOn ? 1.5 : 1, isOn ? 0.86 : 0.28, isOn ? '' : '4 6');
      if (isOn) {
        scene +=
          dot(x, y, 13, teal) +
          `<text x="${x}" y="${y + 4.5}" fill="${bg}" text-anchor="middle" font-size="13" font-weight="600">${ix + 1}</text>`;
      } else
        scene += ball
          ? dot(x, y, R + 1, c, bg, 1)
          : `<path d="M${x} ${y - R - 1}l${R + 1} ${R + 1} -${R + 1} ${R + 1} -${R + 1} -${R + 1}Z" stroke="${ink}" stroke-width="1.5" fill="${bg}"/>`;
      if (visible && radius >= d && !ball) scene += line(x - 10, y + 10, x + 10, y - 10, gold, 2);
      let [dx, dy, anchor] = offsets[i];
      if (m) {
        if (i === 0) {
          dx = 6;
          dy = -23;
          anchor = 'middle';
        }
        if (i === 2) {
          dx = 0;
          dy = 29;
          anchor = 'middle';
        }
        if (i === 5) {
          dx = 13;
          dy = 29;
          anchor = 'end';
        }
        if (i === 6) {
          dx = 10;
          dy = 28;
        }
        if (i === 1) {
          dx = -9;
          dy = 29;
        }
        if (i === 8) {
          dx = -12;
          dy = -20;
        }
        if (i === 4) {
          dx = -9;
          dy = 29;
        }
      }
      let width = F * 3.66,
        tx = x + dx,
        ty = y + dy;
      tx = Math.min(
        W - width - 3,
        Math.max(3, tx - (anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0)),
      );
      ty = Math.min(H - 2, Math.max(F + 1, ty));
      scene += text(
        tx,
        ty,
        `<tspan font-weight="600">${id}</tspan><tspan fill="${ball ? teal : muted}" font-size="${F - 1}"> ${d.toFixed(2)}</tspan>`,
        c,
        F,
        'start',
      );
      el.firstElementChild.style.cssText = `left:calc(50% + ${tx - x - 1}px);top:calc(50% + ${ty - y - F - 3}px);width:${width + 1}px;height:${F + 8}px`;
    }
    plot.querySelector('#scene').innerHTML =
      scene +
      dot(cx, cy, R + 1, bg, ink) +
      line(cx - 11, cy, cx + 11, cy, ink, 1.4) +
      line(cx, cy - 11, cx, cy + 11, ink, 1.4) +
      text(cx - 12, cy - 12, 'Q', ink, F, 'end');
  }
  function animate() {
    const now = performance.now();
    function step(ts) {
      phase = reduced.matches ? 1 : Math.min(1, (ts - now) / 760);
      draw();
      if (phase < 1) frame = requestAnimationFrame(step);
    }
    step(now);
  }

  new ResizeObserver(() => {
    if (plot.clientWidth) draw();
  }).observe(plot);
  return {
    update(order) {
      selected = order;
      draw();
    },
    reveal() {
      locked = true;
      animate();
    },
    stop() {
      cancelAnimationFrame(frame);
    },
    toggle() {
      overhead = !overhead;
      draw();
      return overhead;
    },
  };
}
