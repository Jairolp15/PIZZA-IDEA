// ═══════════════════════════════════════════════════
//   QuickBite – Maps Module v2.0
//   Leaflet + OpenStreetMap + Nominatim (FREE)
//   Ciudad Ojeda, Zulia, Venezuela
// ═══════════════════════════════════════════════════
'use strict';

const Maps = (() => {
  // Ciudad Ojeda, Zulia center
  const CENTER = [10.2227, -71.3082];
  const RESTAURANT = [10.2241, -71.3068];
  const ZOOM = 15;

  let _deliveryMap = null;
  let _trackingMap = null;
  let _deliveryMarker = null;
  let _riderMarker = null;
  let _riderInterval = null;
  let _selectedLL = [...CENTER];
  let _searchTimeout = null;

  // ── CUSTOM ICONS ─────────────────────────────
  const icon = (emoji, size = 32) => L.divIcon({
    html: `<span style="font-size:${size}px;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.6));display:block;line-height:1">${emoji}</span>`,
    className: 'qb-map-icon',
    iconAnchor: [size / 2, size],
  });

  // ── DELIVERY MAP ─────────────────────────────
  const initDeliveryMap = (containerId, onChange) => {
    if (_deliveryMap) { try { _deliveryMap.remove(); } catch {} _deliveryMap = null; }

    const el = document.getElementById(containerId);
    if (!el) return null;

    _deliveryMap = L.map(containerId, {
      zoomControl: true, attributionControl: false, tap: false,
    }).setView(CENTER, ZOOM);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, crossOrigin: true,
    }).addTo(_deliveryMap);

    _deliveryMarker = L.marker(CENTER, {
      icon: icon('📍', 36), draggable: true,
    }).addTo(_deliveryMap);

    const notify = (ll) => {
      _selectedLL = [ll.lat, ll.lng];
      reverseGeocode(_selectedLL).then(addr => onChange && onChange(_selectedLL, addr));
    };

    _deliveryMap.on('click', e => {
      _deliveryMarker.setLatLng(e.latlng);
      notify(e.latlng);
    });
    _deliveryMarker.on('dragend', () => notify(_deliveryMarker.getLatLng()));

    // Try user geolocation
    navigator.geolocation?.getCurrentPosition(
      pos => {
        const ll = L.latLng(pos.coords.latitude, pos.coords.longitude);
        _deliveryMap.setView(ll, 16);
        _deliveryMarker.setLatLng(ll);
        notify(ll);
      },
      () => {
        reverseGeocode(CENTER).then(addr => onChange && onChange(CENTER, addr));
      },
      { timeout: 6000, enableHighAccuracy: true }
    );

    setTimeout(() => _deliveryMap?.invalidateSize(), 400);
    return _deliveryMap;
  };

  const setDeliveryPin = (latlng) => {
    if (!_deliveryMap || !_deliveryMarker) return;
    const ll = L.latLng(latlng[0], latlng[1]);
    _deliveryMarker.setLatLng(ll);
    _deliveryMap.setView(ll, 16);
    _selectedLL = latlng;
  };

  const getSelected = () => _selectedLL;

  // ── TRACKING MAP ─────────────────────────────
  const initTrackingMap = (containerId, destLL, status = 'pending') => {
    if (_trackingMap) { try { _trackingMap.remove(); } catch {} _trackingMap = null; }
    if (_riderInterval) { clearInterval(_riderInterval); _riderInterval = null; }

    const dest = destLL || CENTER;
    _trackingMap = L.map(containerId, {
      zoomControl: false, attributionControl: false, dragging: false, tap: false,
    }).setView(RESTAURANT, 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 })
      .addTo(_trackingMap);

    // Markers
    L.marker(RESTAURANT, { icon: icon('🏪', 28) }).addTo(_trackingMap)
      .bindTooltip('QuickBite', { permanent: true, direction: 'top', className: 'qb-tooltip' });
    L.marker(dest, { icon: icon('🏠', 28) }).addTo(_trackingMap)
      .bindTooltip('Tu dirección', { permanent: true, direction: 'top', className: 'qb-tooltip' });

    // Route
    L.polyline([RESTAURANT, dest], {
      color: '#FF416C', weight: 4, dashArray: '10 6', opacity: 0.9,
    }).addTo(_trackingMap);

    _trackingMap.fitBounds([RESTAURANT, dest], { padding: [30, 30] });

    if (status === 'cancelled') {
      setTimeout(() => _trackingMap?.invalidateSize(), 400);
      return _trackingMap;
    }

    // Animated rider
    const startLoc = (status === 'delivered') ? dest : (driverLL ? driverLL : RESTAURANT);
    _riderMarker = L.marker(startLoc, { icon: icon('🛵', 30) }).addTo(_trackingMap);

    if (status === 'on_way' && !driverLL) {
      let step = 0; const STEPS = 40;
      const dLat = (dest[0] - RESTAURANT[0]) / STEPS;
      const dLng = (dest[1] - RESTAURANT[1]) / STEPS;

      _riderInterval = setInterval(() => {
        if (step >= STEPS) { clearInterval(_riderInterval); return; }
        step++;
        _riderMarker.setLatLng([RESTAURANT[0] + dLat * step, RESTAURANT[1] + dLng * step]);
      }, 1500);
    }

    setTimeout(() => _trackingMap?.invalidateSize(), 400);
    return _trackingMap;
  };

  const updateRiderPosition = (lat, lng) => {
    if (_riderMarker) {
      _riderMarker.setLatLng([lat, lng]);
    }
  };

  // ── GEOCODING ─────────────────────────────────
  const reverseGeocode = async (latlng) => {
    const [lat, lng] = Array.isArray(latlng) ? latlng : [latlng.lat, latlng.lng];
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&accept-language=es`,
        { headers: { 'Accept': 'application/json' } }
      );
      const d = await r.json();
      const a = d.address || {};
      const parts = [a.road, a.suburb || a.neighbourhood, a.city || a.town || a.village]
        .filter(Boolean);
      return parts.join(', ') || d.display_name?.split(',').slice(0, 2).join(',') || 'Ubicación seleccionada';
    } catch {
      return 'Ubicación seleccionada';
    }
  };

  const searchAddress = (query) => {
    return new Promise(resolve => {
      clearTimeout(_searchTimeout);
      if (!query || query.trim().length < 3) { resolve([]); return; }
      _searchTimeout = setTimeout(async () => {
        try {
          const q = encodeURIComponent(`${query.trim()}, Ciudad Ojeda, Zulia, Venezuela`);
          const r = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${q}&limit=5&countrycodes=ve&accept-language=es`,
            { headers: { 'Accept': 'application/json' } }
          );
          const data = await r.json();
          resolve(data.map(d => ({
            label: d.display_name.split(',').slice(0, 3).join(',').trim(),
            lat: parseFloat(d.lat),
            lng: parseFloat(d.lon),
          })));
        } catch { resolve([]); }
      }, 450);
    });
  };

  // ── DISTANCE & ETA ───────────────────────────
  const distance = (ll1, ll2) => {
    const R = 6371;
    const [lat1, lng1] = ll1; const [lat2, lng2] = ll2;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat/2)**2 +
      Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLng/2)**2;
    return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))).toFixed(2);
  };

  const etaMinutes = (km) => Math.max(15, Math.round(km / 30 * 60) + 12);

  const deliveryFeeForDistance = (km) => {
    const base = DB.setting('deliveryFee') || 2.50;
    if (km <= 2) return base;
    if (km <= 4) return base + 1;
    return base + 2;
  };

  return {
    CENTER, RESTAURANT,
    initDeliveryMap, setDeliveryPin, getSelected,
    initTrackingMap, updateRiderPosition,
    reverseGeocode, searchAddress,
    distance, etaMinutes, deliveryFeeForDistance,
  };
})();
