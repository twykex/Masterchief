// Halo energy-shield bar: segmented, drains under load, flickers at the
// bleed edge, plays a recharge sweep when refilling.

const SEGMENTS = 28;

export function initShield() {
    const bar = document.getElementById('shield-bar');
    const pctEl = document.getElementById('shield-pct');
    const segments = [];
    for (let i = 0; i < SEGMENTS; i++) {
        const seg = document.createElement('div');
        seg.className = 'shield-seg';
        bar.appendChild(seg);
        segments.push(seg);
    }

    let lastOn = -1;
    return {
        update(shieldPct, recharging) {
            const on = Math.round((shieldPct / 100) * SEGMENTS);
            pctEl.textContent = `${Math.round(shieldPct)}%`;
            if (on !== lastOn) {
                segments.forEach((seg, i) => {
                    seg.classList.toggle('on', i < on);
                    seg.classList.toggle('edge', i === on - 1 && on < SEGMENTS);
                });
                lastOn = on;
            }
            bar.classList.toggle('recharge', recharging);
        },
    };
}
