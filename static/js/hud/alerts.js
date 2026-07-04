// Discrete state -> DOM: body[data-status] / [data-link], the thermal
// banner, the uplink-lost banner, and the sensor link readout.

const BANNER_TEXT = {
    warning: 'MJOLNIR THERMAL WARNING',
    critical: 'CRITICAL · THERMAL LIMIT',
};

export function initAlerts(store) {
    const banner = document.getElementById('alert-banner');
    const bannerText = document.getElementById('alert-text');
    const uplink = document.getElementById('uplink-banner');
    const linkEl = document.getElementById('sensor-link');
    let tier = '----';

    store.addEventListener('hello', (e) => {
        tier = (e.detail.tier || '----').toUpperCase();
        if (store.linkUp) linkEl.textContent = `LINK: ${tier}`;
    });

    store.addEventListener('link', (e) => {
        const up = e.detail.up;
        document.body.dataset.link = up ? 'up' : 'down';
        uplink.hidden = up;
        linkEl.textContent = up ? `LINK: ${tier}` : 'LINK: LOST';
    });

    return {
        setLevel(level) {
            if (document.body.dataset.status === level) return;
            document.body.dataset.status = level;
            banner.hidden = level === 'nominal';
            if (level !== 'nominal') bannerText.textContent = BANNER_TEXT[level];
        },
    };
}
