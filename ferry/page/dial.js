/* FERRY by DATUM - the dial, drawn in SVG.
 *
 * The dial used to be a conic-gradient on a div. conic-gradient arrived in Chrome 69, and this
 * app declares minSdk 23 (Android 6), whose factory WebView is several years older: on a device
 * that never updated its WebView the gradient is dropped silently and the dial is a flat disc with
 * no arc in it. A progress ring that shows no progress does not look broken - it looks like a dial
 * with nothing in it - so nobody would report it.
 *
 * So the ring is drawn as two SVG circles with a dash offset. Same radius, same thickness, same
 * colours, same tick marks as the gradient drew, and it renders the same arc on every WebView that
 * can run this page at all.
 *
 * Colours come from the page's own custom properties, so a look is still a palette: nothing here
 * names a colour.
 */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs.hasOwnProperty(k)) n.setAttribute(k, attrs[k]);
    return n;
  }

  /* ring({size, stroke, pct, ticks, track, arc})
   *
   * size    the square the dial is drawn in, in the SVG's own units
   * stroke  the thickness of the band
   * pct     0..100, the part of the circle that is accent-coloured
   * ticks   draw the 40 hairlines the old gradient drew with a mask
   */
  function ring(o) {
    o = o || {};
    var size = o.size || 290;
    var stroke = o.stroke || 16;
    var pct = Math.max(0, Math.min(100, Number(o.pct) || 0));
    var c = size / 2;
    var r = (size - stroke) / 2 - 1;
    var circ = 2 * Math.PI * r;

    var el = svg('svg', {
      viewBox: '0 0 ' + size + ' ' + size, width: size, height: size,
      'aria-hidden': 'true', focusable: 'false', 'class': 'dial'
    });

    if (o.ticks) {
      // the hairlines sat in a band between 62% and 72% of the radius; drawn here as 40 short
      // strokes in the same place so the dial keeps the texture it had
      var g = svg('g', { 'class': 'dial-ticks' });
      for (var i = 0; i < 40; i++) {
        var a = (i / 40) * Math.PI * 2 - Math.PI / 2;
        var r1 = r * 0.92, r2 = r * 0.84;
        g.appendChild(svg('line', {
          x1: (c + Math.cos(a) * r1).toFixed(2), y1: (c + Math.sin(a) * r1).toFixed(2),
          x2: (c + Math.cos(a) * r2).toFixed(2), y2: (c + Math.sin(a) * r2).toFixed(2),
          'stroke-linecap': 'round', 'stroke-width': 1
        }));
      }
      el.appendChild(g);
    }

    el.appendChild(svg('circle', {
      cx: c, cy: c, r: r, fill: 'none', 'stroke-width': stroke,
      style: 'stroke:' + (o.track || 'var(--track)')
    }));

    if (pct > 0) {
      var arc = svg('circle', {
        cx: c, cy: c, r: r, fill: 'none', 'stroke-width': stroke,
        'stroke-linecap': o.cap === false ? 'butt' : 'round',
        'stroke-dasharray': circ.toFixed(2) + ' ' + circ.toFixed(2),
        'stroke-dashoffset': (circ * (1 - pct / 100)).toFixed(2),
        style: 'stroke:' + (o.arc || 'var(--accent)'),
        transform: 'rotate(-90 ' + c + ' ' + c + ')'
      });
      el.appendChild(arc);
    }
    return el;
  }

  /* radar({size}) - the search dial: the same rings, plus the sweep that says the app is looking.
   * The wedge is a path, not a gradient, for the same reason the arc is: nothing here needs a
   * feature the WebView might not have. */
  function radar(o) {
    o = o || {};
    var size = o.size || 300;
    var node = ring({ size: size, stroke: 1.5, pct: 100, ticks: true, arc: 'var(--glass-line)', cap: false });
    var c = size / 2;
    var R = c - 8;
    var g = svg('g', { 'class': 'dial-sweep' });
    g.appendChild(svg('path', {
      d: 'M' + c + ',' + c + ' L' + c + ',' + (c - R) +
         ' A' + R + ',' + R + ' 0 0 1 ' + (c + R * 0.5).toFixed(2) + ',' + (c - R * 0.866).toFixed(2) + ' Z',
      style: 'fill:var(--accent);opacity:.10'
    }));
    g.appendChild(svg('line', {
      x1: c, y1: c, x2: c, y2: c - R,
      style: 'stroke:var(--accent);opacity:.5', 'stroke-width': 1.2
    }));
    node.appendChild(g);
    return node;
  }

  root.FerryDial = { ring: ring, radar: radar };

})(window);
