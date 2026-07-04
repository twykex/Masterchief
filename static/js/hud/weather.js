// Weather chip: WMO weather codes -> glyphs; hides itself when the last
// successful fetch is more than an hour old (graceful offline).

const STALE_MS = 60 * 60 * 1000;

function glyph(code, isDay) {
    if (code === 0) return isDay ? '☀' : '☾';
    if (code <= 2) return isDay ? '🌤' : '☁';
    if (code === 3) return '☁';
    if (code <= 48) return '≋';               // fog
    if (code <= 57 || (code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return '🌧';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '❄';
    if (code >= 95) return '⛈';
    return '☁';
}

export function initWeather(store) {
    const chip = document.getElementById('weather-chip');
    const icon = document.getElementById('weather-icon');
    const temp = document.getElementById('weather-temp');
    const wind = document.getElementById('weather-wind');

    function refresh() {
        const w = store.weather;
        if (!w || (Date.now() / 1000 - w.fetched_at) * 1000 > STALE_MS) {
            chip.hidden = true;
            return;
        }
        chip.hidden = false;
        icon.textContent = glyph(w.code, w.is_day);
        temp.textContent = `${Math.round(w.temp_c)}°C`;
        wind.textContent = `${Math.round(w.wind_kmh)} KM/H`;
    }

    store.addEventListener('weather', refresh);
    setInterval(refresh, 60 * 1000);
}
