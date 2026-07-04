// Maps a snapshot to the HUD's single source of visual truth:
//   level      'nominal' | 'warning' | 'critical'  (with hysteresis)
//   accent     CSS color string, cyan -> amber -> red
//   heat01     0..1 normalized worst temperature (drives shell/pulse)
//   load01     0..1 blended system load           (drives bloom/particles)
//   shieldPct  0..100 Halo energy shield (drains under load)
//
// Escalation is instant; de-escalation requires the temperature to sit
// 2 degC below the threshold for 5 consecutive seconds (no banner flicker).

const COLORS = {
    nominal: [0, 232, 255],   // #00e8ff
    warning: [255, 179, 0],   // #ffb300
    critical: [255, 42, 42],  // #ff2a2a
};

const DEESCALATE_MARGIN_C = 2;
const DEESCALATE_HOLD_MS = 5000;

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

function mixColor(heat01) {
    // 0..0.6 cyan->amber, 0.6..1 amber->red
    let from, to, t;
    if (heat01 < 0.6) { from = COLORS.nominal; to = COLORS.warning; t = heat01 / 0.6; }
    else { from = COLORS.warning; to = COLORS.critical; t = (heat01 - 0.6) / 0.4; }
    const r = Math.round(lerp(from[0], to[0], t));
    const g = Math.round(lerp(from[1], to[1], t));
    const b = Math.round(lerp(from[2], to[2], t));
    return { css: `rgb(${r},${g},${b})`, rgb: [r / 255, g / 255, b / 255] };
}

export class StatusTracker {
    constructor(thresholds) {
        this.th = thresholds ?? { cpu_warn_c: 85, cpu_crit_c: 95, gpu_warn_c: 80, gpu_crit_c: 90 };
        this.level = 'nominal';
        this._coolSince = null;
        this._shield = 100;
    }

    setThresholds(th) { if (th) this.th = th; }

    evaluate(snap, nowMs = performance.now()) {
        const cpuTemp = snap?.cpu?.temp ?? null;
        const gpuTemp = snap?.gpu?.temp ?? null;
        const cpuLoad = snap?.cpu?.load ?? 0;
        const gpuLoad = snap?.gpu?.load ?? 0;
        const th = this.th;

        // heat01: worst of CPU/GPU, each normalized over (warn - 15) .. crit
        const heats = [];
        if (cpuTemp != null) heats.push(clamp01((cpuTemp - (th.cpu_warn_c - 15)) / (th.cpu_crit_c - th.cpu_warn_c + 15)));
        if (gpuTemp != null) heats.push(clamp01((gpuTemp - (th.gpu_warn_c - 15)) / (th.gpu_crit_c - th.gpu_warn_c + 15)));
        const heat01 = heats.length ? Math.max(...heats) : 0;

        const load01 = clamp01(Math.max(cpuLoad, gpuLoad) / 100);

        // target level from raw temps
        let target = 'nominal';
        if ((cpuTemp != null && cpuTemp >= th.cpu_crit_c) || (gpuTemp != null && gpuTemp >= th.gpu_crit_c)) {
            target = 'critical';
        } else if ((cpuTemp != null && cpuTemp >= th.cpu_warn_c) || (gpuTemp != null && gpuTemp >= th.gpu_warn_c)) {
            target = 'warning';
        }

        const rank = { nominal: 0, warning: 1, critical: 2 };
        if (rank[target] > rank[this.level]) {
            this.level = target; // escalate immediately
            this._coolSince = null;
        } else if (rank[target] < rank[this.level]) {
            // de-escalate only after sitting clearly below the threshold for a while
            const margin =
                (cpuTemp == null || cpuTemp < (this.level === 'critical' ? th.cpu_crit_c : th.cpu_warn_c) - DEESCALATE_MARGIN_C) &&
                (gpuTemp == null || gpuTemp < (this.level === 'critical' ? th.gpu_crit_c : th.gpu_warn_c) - DEESCALATE_MARGIN_C);
            if (margin) {
                this._coolSince ??= nowMs;
                if (nowMs - this._coolSince >= DEESCALATE_HOLD_MS) {
                    this.level = target;
                    this._coolSince = null;
                }
            } else {
                this._coolSince = null;
            }
        } else {
            this._coolSince = null;
        }

        // shield: drains toward (100 - blended load), recharges slowly
        const targetShield = 100 - (0.45 * cpuLoad + 0.55 * gpuLoad);
        const rechargeRate = targetShield > this._shield ? 0.15 : 0.5; // drains faster than it recharges
        this._shield = lerp(this._shield, targetShield, rechargeRate);
        const recharging = targetShield > this._shield + 2;

        const accent = mixColor(this.level === 'critical' ? 1 : heat01);
        return {
            level: this.level,
            accent,
            heat01,
            load01,
            shieldPct: Math.max(0, Math.min(100, this._shield)),
            recharging,
        };
    }
}
