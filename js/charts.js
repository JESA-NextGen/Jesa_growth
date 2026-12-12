/* ==========================================================
   Lightweight SVG charts (no external library, works offline)
   - bar   : vertical bars, 1–2 series (grouped), optional reference line
   - line  : lines with crosshair tooltip, optional dashed reference series
   - hbar  : horizontal ranked bars
   ========================================================== */
const Charts = (() => {
  let tip;
  function tooltip() {
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; document.body.appendChild(tip); }
    return tip;
  }
  function showTip(html, evt) {
    const t = tooltip();
    t.innerHTML = html; t.style.opacity = 1;
    const pad = 14, r = t.getBoundingClientRect();
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - pad;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.style.opacity = 0; }

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p;
  }
  const svgEl = (w, h) => `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" role="img">`;

  function legend(series) {
    if (series.length < 2) return '';
    return `<div class="legend">${series.map(s => `<span class="lg-item"><i style="background:${s.color}${s.dashed ? ';height:2px;border-radius:0' : ''}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }

  function grid(w, h, m, max, fmt) {
    let out = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i;
      const y = m.t + (h - m.t - m.b) * (1 - i / 4);
      out += `<line x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}" class="grid${i === 0 ? ' base' : ''}"/>`;
      out += `<text x="${m.l - 8}" y="${y + 4}" text-anchor="end" class="axis">${fmt(v)}</text>`;
    }
    return out;
  }

  function bar(el, cfg) {
    const { labels, series, ref, fmt = Money.axis, tipFmt = Money.fmt, height = 260, labelEvery } = cfg;
    const w = Math.max(el.clientWidth || 600, 280), h = height;
    const m = { t: 12, r: 12, b: 28, l: 56 };
    const maxV = niceMax(Math.max(1, ...series.flatMap(s => s.values), ref ? ref.value : 0) * 1.05);
    const plotW = w - m.l - m.r, plotH = h - m.t - m.b;
    const n = labels.length, band = plotW / n;
    const gap = 2, ns = series.length;
    const groupW = Math.max(2, band * (n > 20 ? 0.78 : 0.62));
    const bw = Math.max(1.5, (groupW - gap * (ns - 1)) / ns);
    const rad = Math.min(4, bw / 2);
    const every = labelEvery || Math.ceil(n / Math.max(1, Math.floor(plotW / 48)));
    let s = svgEl(w, h) + grid(w, h, m, maxV, fmt);
    labels.forEach((lab, i) => {
      const x0 = m.l + band * i + (band - groupW) / 2;
      series.forEach((se, k) => {
        const v = se.values[i] || 0;
        const bh = (v / maxV) * plotH;
        const x = x0 + k * (bw + gap), y = m.t + plotH - bh;
        if (bh > 0.5) {
          const r = Math.min(rad, bh);
          s += `<path d="M${x},${y + bh} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y + bh} Z" fill="${se.color}" class="mark"/>`;
        }
      });
      if (i % every === 0) s += `<text x="${m.l + band * i + band / 2}" y="${h - 8}" text-anchor="middle" class="axis">${esc(lab)}</text>`;
      s += `<rect x="${m.l + band * i}" y="${m.t}" width="${band}" height="${plotH}" class="hit" data-i="${i}"/>`;
    });
    if (ref) {
      const y = m.t + plotH - (ref.value / maxV) * plotH;
      s += `<line x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}" class="ref-line"/>`;
      s += `<text x="${w - m.r}" y="${y - 6}" text-anchor="end" class="ref-label">${esc(ref.label)}</text>`;
    }
    s += '</svg>';
    el.innerHTML = s + legend(series);
    $$('.hit', el).forEach(r => {
      const i = +r.dataset.i;
      r.addEventListener('mousemove', e => {
        r.classList.add('on');
        showTip(`<b>${esc(cfg.tipLabels ? cfg.tipLabels[i] : labels[i])}</b>` + series.map(se => `<div class="tr"><i style="background:${se.color}"></i>${esc(se.name)}<span>${tipFmt(se.values[i] || 0)}</span></div>`).join('') + (ref ? `<div class="tr muted">${esc(ref.label)}<span>${tipFmt(ref.value)}</span></div>` : ''), e);
      });
      r.addEventListener('mouseleave', () => { r.classList.remove('on'); hideTip(); });
    });
  }

  function line(el, cfg) {
    const { labels, series, fmt = Money.axis, tipFmt = Money.fmt, height = 260 } = cfg;
    const w = Math.max(el.clientWidth || 600, 280), h = height;
    const m = { t: 14, r: 16, b: 28, l: 56 };
    const maxV = niceMax(Math.max(1, ...series.flatMap(s => s.values.filter(v => v != null))) * 1.05);
    const plotW = w - m.l - m.r, plotH = h - m.t - m.b;
    const n = labels.length;
    const xAt = i => m.l + (n === 1 ? plotW / 2 : (plotW * i) / (n - 1));
    const yAt = v => m.t + plotH - (v / maxV) * plotH;
    const every = Math.ceil(n / Math.max(1, Math.floor(plotW / 52)));
    let s = svgEl(w, h) + grid(w, h, m, maxV, fmt);
    labels.forEach((lab, i) => { if (i % every === 0) s += `<text x="${xAt(i)}" y="${h - 8}" text-anchor="middle" class="axis">${esc(lab)}</text>`; });
    series.forEach(se => {
      const pts = se.values.map((v, i) => (v == null ? null : [xAt(i), yAt(v)])).filter(Boolean);
      if (!pts.length) return;
      if (se.area) s += `<path d="M${pts[0][0]},${yAt(0)} ${pts.map(p => 'L' + p.join(',')).join(' ')} L${pts[pts.length - 1][0]},${yAt(0)} Z" fill="${se.color}" opacity=".10"/>`;
      s += `<path d="M${pts.map(p => p.join(',')).join(' L')}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${se.dashed ? 'stroke-dasharray="6 5"' : ''}/>`;
      if (se.endLabel) {
        const p = pts[pts.length - 1];
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${se.color}" stroke="var(--surface)" stroke-width="2"/>`;
      }
    });
    s += `<line class="xhair" y1="${m.t}" y2="${m.t + plotH}" x1="-10" x2="-10"/>`;
    series.forEach((se, k) => { s += `<circle class="xdot" data-k="${k}" r="4" cx="-10" cy="-10" fill="${se.color}" stroke="var(--surface)" stroke-width="2"/>`; });
    s += `<rect class="hit-all" x="${m.l}" y="${m.t}" width="${plotW}" height="${plotH}"/></svg>`;
    el.innerHTML = s + legend(series);
    const svg = $('svg', el), hit = $('.hit-all', el), xh = $('.xhair', el);
    hit.addEventListener('mousemove', e => {
      const r = svg.getBoundingClientRect();
      const px = (e.clientX - r.left) * (w / r.width);
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / plotW) * (n - 1))));
      xh.setAttribute('x1', xAt(i)); xh.setAttribute('x2', xAt(i));
      $$('.xdot', el).forEach(d => {
        const v = series[+d.dataset.k].values[i];
        d.style.display = v == null ? 'none' : '';
        if (v != null) { d.setAttribute('cx', xAt(i)); d.setAttribute('cy', yAt(v)); }
      });
      svg.classList.add('hovering');
      showTip(`<b>${esc(cfg.tipLabels ? cfg.tipLabels[i] : labels[i])}</b>` + series.filter(se => se.values[i] != null).map(se => `<div class="tr"><i style="background:${se.color}"></i>${esc(se.name)}<span>${tipFmt(se.values[i])}</span></div>`).join(''), e);
    });
    hit.addEventListener('mouseleave', () => { svg.classList.remove('hovering'); hideTip(); });
  }

  function hbar(el, cfg) {
    const { items, color = 'var(--series-1)', fmt = Money.fmt, total } = cfg;
    if (!items.length) { el.innerHTML = '<div class="empty-sm">No data for this period</div>'; return; }
    const max = Math.max(...items.map(i => i.value), 1);
    const tot = total ?? sum(items, i => i.value);
    el.innerHTML = `<div class="hbars">${items.map((it, i) => `
      <div class="hb-row" data-i="${i}">
        <div class="hb-label" title="${esc(it.label)}">${esc(it.label)}</div>
        <div class="hb-track"><div class="hb-fill" style="width:${Math.max(1, (it.value / max) * 100)}%;background:${color}"></div></div>
        <div class="hb-val">${fmt(it.value)}<small>${tot ? Math.round((it.value / tot) * 100) : 0}%</small></div>
      </div>`).join('')}</div>`;
    $$('.hb-row', el).forEach(r => {
      const it = items[+r.dataset.i];
      r.addEventListener('mousemove', e => showTip(`<b>${esc(it.label)}</b><div class="tr">Amount<span>${fmt(it.value)}</span></div><div class="tr">Share<span>${tot ? ((it.value / tot) * 100).toFixed(1) : 0}%</span></div>${it.extra ? `<div class="tr muted">${esc(it.extra)}</div>` : ''}`, e));
      r.addEventListener('mouseleave', hideTip);
    });
  }

  return { bar, line, hbar, showTip, hideTip };
})();
