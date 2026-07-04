// Now-playing bar: slides in when something plays, interpolates the
// progress line between the server's ~5s position pushes.

export function initMedia(store) {
    const bar = document.getElementById('zone-media');
    const art = document.getElementById('media-art');
    const title = document.getElementById('media-title');
    const artist = document.getElementById('media-artist');
    const fill = document.getElementById('media-progress-fill');

    let state = null;
    let receivedAt = 0;

    store.addEventListener('media', (e) => {
        const m = e.detail;
        state = m;
        receivedAt = performance.now();
        const active = !!m.playing || (m.title && m.duration_s > 0);
        bar.classList.toggle('away', !m.playing && !m.title);
        if (m.title) {
            title.textContent = m.title;
            artist.textContent = m.artist || m.album || '';
            if (m.thumb) art.src = m.thumb;
        }
        if (!active) fill.style.width = '0%';
    });

    setInterval(() => {
        if (!state || !state.duration_s) return;
        let position = state.position_s;
        if (state.playing) position += (performance.now() - receivedAt) / 1000;
        fill.style.width = `${Math.min(100, (position / state.duration_s) * 100)}%`;
    }, 1000);
}
