/* =========================================================
   map.js — Leaflet maps (bundled in vendor/leaflet)
   riskmap : barangay risk map, High / Moderate / Low
   pickmap : pick a center's exact location (Admin, CHO/CESU)
   Boundaries: js/geo.js (PSA / NAMRIA barangay shapes).
   ========================================================= */
(function (A) {
  'use strict';
  A.RISK_COLORS = { High: '#C62828', Moderate: '#F08A24', Low: '#F6E08F' };
  const ok = () => !!(window.L && A.GEO);
  const CENTER = [6.115, 125.175];

  // point in polygon (ray casting) for GeoJSON rings [lng, lat]
  function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; }
  A.brgyAt = function (lat, lng) {
    if (!A.GEO) return '';
    const f = A.GEO.features.find(ft => { const g = ft.geometry, polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]; return polys.some(p => inRing([lng, lat], p[0]) && !p.slice(1).some(h => inRing([lng, lat], h))); });
    return f ? f.properties.name : '';
  };
  // Base map. "Plain" is the default: it needs no internet and no API key, and
  // shows only the barangay shapes and names (good for a presentation).
  // "Street" loads street tiles from the internet:
  //  - opened through a server (XAMPP, http://localhost): OpenStreetMap
  //  - opened from a file (file://): CARTO, then Esri. OpenStreetMap blocks
  //    pages opened from a file, so it is not used there.
  // If every street source fails, the map goes back to Plain by itself.
  const BOUNDS = 'Boundaries: PSA/NAMRIA via OCHA (CC BY-IGO)';
  const OSM = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', opt: { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors · ' + BOUNDS } };
  const CARTO = { url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', opt: { subdomains: 'abcd', maxZoom: 19, attribution: '&copy; OpenStreetMap contributors &copy; CARTO · ' + BOUNDS } };
  const ESRI = { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', opt: { maxZoom: 19, attribution: 'Tiles &copy; Esri · ' + BOUNDS } };
  const STREETS = /^https?:/.test(location.protocol) ? [OSM, CARTO, ESRI] : [CARTO, ESRI];
  const PREF = 'zoonotic_basemap';
  function getPref() { try { return localStorage.getItem(PREF) === 'street' ? 'street' : 'plain'; } catch (e) { return 'plain'; } }
  function setPref(v) { try { localStorage.setItem(PREF, v); } catch (e) { /* private window */ } }
  function base(map) {
    const L = window.L;
    let tiles = null, mode = 'plain', note = '';
    const ctl = L.control({ position: 'topright' });
    ctl.onAdd = function () {
      const d = L.DomUtil.create('div', 'basemap-ctl');
      d.innerHTML = '<button type="button" data-m="plain">Plain map</button><button type="button" data-m="street">Street map</button>';
      L.DomEvent.disableClickPropagation(d);
      d.addEventListener('click', ev => { const m = ev.target.getAttribute('data-m'); if (m) { setPref(m); use(m); } });
      return d;
    };
    ctl.addTo(map);
    function paint() {
      const d = ctl.getContainer(); if (!d) return;
      d.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.getAttribute('data-m') === mode));
      map.getContainer().classList.toggle('plain-map', mode === 'plain');
    }
    function setNote(t) { if (note) map.attributionControl.removeAttribution(note); note = t; if (t) map.attributionControl.addAttribution(t); }
    function street(i) {
      if (i >= STREETS.length) { use('plain', 'Street map could not load (no internet) · ' + BOUNDS); return; }
      const t = STREETS[i], layer = L.tileLayer(t.url, t.opt);
      let bad = 0, good = 0, done = false;
      layer.on('tileload', () => { good++; });
      layer.on('tileerror', () => { bad++; if (!done && good === 0 && bad >= 4) { done = true; map.removeLayer(layer); if (tiles === layer) tiles = null; street(i + 1); } });
      tiles = layer; layer.addTo(map); layer.bringToBack();
    }
    function use(m, msg) {
      if (tiles) { map.removeLayer(tiles); tiles = null; }
      mode = m; setNote('');
      if (m === 'street') street(0); else setNote(msg || BOUNDS);
      paint();
    }
    use(getPref());
  }
  // barangay names on the map (small ones only when zoomed in)
  function labels(map, geo) {
    const L = window.L, g = L.layerGroup().addTo(map), items = [];
    geo.eachLayer(ly => {
      const b = ly.getBounds(), size = map.distance(b.getSouthWest(), b.getNorthEast());
      const name = ly.feature.properties.name.replace('Dadiangas ', 'Dad. ');
      const t = L.tooltip({ permanent: true, direction: 'center', className: 'brgy-label', interactive: false }).setLatLng(ly.getCenter ? ly.getCenter() : b.getCenter()).setContent(A.esc(name));
      items.push([t, size]);
    });
    function show() { const z = map.getZoom(); g.clearLayers(); items.forEach(([t, size]) => { if (z >= 12.5 || size > 4000) g.addLayer(t); }); }
    map.on('zoomend', show); show();
    return () => { map.off('zoomend', show); g.remove(); };
  }
  function box(cls) { const d = document.createElement('div'); d.className = cls; return d; }
  function watchResize(el, map) {
    let t;
    const kick = () => { clearTimeout(t); t = setTimeout(() => { if (el.isConnected) map.invalidateSize(); }, 80); };
    if (window.ResizeObserver) new ResizeObserver(kick).observe(el);
    else window.addEventListener('resize', kick);
  }

  A.mountFactories.riskmap = function () {
    const el = box('map-box');
    if (!ok()) { el.innerHTML = '<p class="empty">The map library did not load.</p>'; return el; }
    const L = window.L;
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.25 }).setView(CENTER, 11);
    base(map);
    watchResize(el, map);
    let layer = null, marks = L.layerGroup().addTo(map), fitted = false, unlabel = null;
    function draw() {
      const s = A.ui.risk || {}, rows = A.riskRows(s.dz || 'rabies', s.method), by = {};
      rows.forEach(r => { by[r.brgy] = r; });
      if (layer) layer.remove();
      layer = L.geoJSON(A.GEO, {
        style: ft => { const r = by[ft.properties.name]; const sel = s.sel === ft.properties.name; return { color: sel ? '#11168A' : '#5b5f7a', weight: sel ? 3 : 1, fillOpacity: r ? 0.72 : 0.15, fillColor: r ? A.RISK_COLORS[r.level] : '#cccccc' }; },
        onEachFeature: (ft, ly) => {
          const r = by[ft.properties.name];
          ly.bindTooltip('<b>' + A.esc(ft.properties.name) + '</b><br>' + (r ? r.level + ' risk · P(High) ' + r.score.toFixed(2) + (r.alert ? ' · early warning' : '') : 'No model yet'), { sticky: true });
          ly.on('click', () => { A.ui.risk.sel = ft.properties.name; A.render(); });
        }
      }).addTo(map);
      if (!fitted) { map.fitBounds(layer.getBounds(), { padding: [8, 8] }); fitted = true; }
      if (unlabel) unlabel();
      unlabel = labels(map, layer);
      marks.clearLayers();
      A.db.centers.filter(c => c.active && c.lat && c.clinic).forEach(c => L.circleMarker([c.lat, c.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#11168A', fillOpacity: 1 }).bindTooltip(A.esc(c.name)).addTo(marks));
    }
    el._onMount = () => { setTimeout(() => { map.invalidateSize(); draw(); if (!fitted2) { fitted2 = true; setTimeout(() => { map.invalidateSize(); map.fitBounds(layer.getBounds(), { padding: [8, 8] }); }, 120); } }, 0); };
    let fitted2 = false;
    return el;
  };

  A.mountFactories.pickmap = function () {
    const el = box('map-box map-pick');
    if (!ok()) { el.innerHTML = '<p class="empty">The map library did not load. Type the latitude and longitude instead.</p>'; return el; }
    const L = window.L;
    const map = L.map(el, { scrollWheelZoom: true, zoomSnap: 0.25 }).setView(CENTER, 12);
    base(map);
    watchResize(el, map);
    const shapes = L.geoJSON(A.GEO, { style: { color: '#5b5f7a', weight: 1, fillOpacity: 0.05 }, onEachFeature: (ft, ly) => ly.bindTooltip(A.esc(ft.properties.name), { sticky: true }) }).addTo(map);
    let mk = null;
    function setPoint(lat, lng) {
      const m = A.modalState; if (!m) return;
      const v = m.state.vals || (m.state.vals = {});
      v.lat = lat.toFixed(6); v.lng = lng.toFixed(6);
      const b = A.brgyAt(lat, lng); if (b) v.brgy = b;
      m.state.picked = true;
      // renderModal keeps what is typed in the form, so write the new values into the form first
      const root = document.getElementById('modal-root');
      ['lat', 'lng', 'brgy'].forEach(k => { const i = root && root.querySelector('[name="' + k + '"]'); if (i && v[k] !== undefined) i.value = v[k]; });
      A.renderModal();
    }
    map.on('click', ev => setPoint(ev.latlng.lat, ev.latlng.lng));
    shapes.on('click', ev => setPoint(ev.latlng.lat, ev.latlng.lng));
    let first = true;
    el._onMount = () => {
      setTimeout(() => {
        map.invalidateSize();
        if (first) { first = false; setTimeout(() => { map.invalidateSize(); if (!mk) map.fitBounds(shapes.getBounds()); }, 120); }
        const v = (A.modalState && A.modalState.state.vals) || {};
        const lat = parseFloat(v.lat), lng = parseFloat(v.lng);
        if (mk) { mk.remove(); mk = null; }
        if (lat && lng) {
          mk = L.marker([lat, lng], { draggable: true }).addTo(map);
          mk.on('dragend', () => { const p = mk.getLatLng(); setPoint(p.lat, p.lng); });
          if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], 15);
        } else map.fitBounds(shapes.getBounds());
      }, 0);
    };
    return el;
  };
  // the picker is rebuilt for each modal so it starts at the right center
  A.resetPickMap = function () { delete A.mounts.pickmap; };
})(window.App);
