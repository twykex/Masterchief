// Telemetry panels: numbers, meters, per-core bars, sparklines.
// Redraws once per stats tick (~1 Hz) — never per animation frame.

function $(id) { return document.getElementById(id); }
function show(el, value, digits = 0) {
    el.textContent = value == null ? '--' : Number(value).toFixed(digits);
}

function fmtRate(bps) {
    if (bps == null) return '--';
    if (bps >= 1e9) return (bps / 1e9).toFixed(2) + ' GB/s';
    if (bps >= 1e6) return (bps / 1e6).toFixed(1) + ' MB/s';
    if (bps >= 1e3) return (bps / 1e3).toFixed(0) + ' KB/s';
    return Math.round(bps) + ' B/s';
}

function accentColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#00e8ff';
}

function prepCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return null;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
}

function drawSparkline(canvas, ring, { max = 100, color } = {}) {
    const prep = prepCanvas(canvas);
    if (!prep || ring.length < 2) return;
    const { ctx, w, h } = prep;
    const stroke = color || accentColor();
    const n = ring.length;
    const stepX = w / (ring.size - 1);
    const x0 = w - (n - 1) * stepX; // right-aligned: newest sample at right edge

    ctx.beginPath();
    ring.forEach((v, i) => {
        const x = x0 + i * stepX;
        const y = h - (Math.min(v, max) / max) * (h - 2) - 1;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // soft fill under the line
    ctx.lineTo(w, h); ctx.lineTo(x0, h); ctx.closePath();
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, stroke.replace('rgb', 'rgba').replace(')', ',0.22)'));
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = stroke.startsWith('rgb(') ? gradient : 'rgba(0,232,255,0.12)';
    ctx.fill();
}

function drawDualSparkline(canvas, ringA, ringB) {
    const prep = prepCanvas(canvas);
    if (!prep || ringA.length < 2) return;
    const { ctx, w, h } = prep;
    const max = Math.max(ringA.max(), ringB.max(), 1);
    const stepX = w / (ringA.size - 1);

    const draw = (ring, stroke, width) => {
        const x0 = w - (ring.length - 1) * stepX;
        ctx.beginPath();
        ring.forEach((v, i) => {
            const x = x0 + i * stepX;
            const y = h - (v / max) * (h - 2) - 1;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
    };
    draw(ringA, accentColor(), 1.5);
    draw(ringB, 'rgba(220,240,255,0.45)', 1);
}

function drawCores(canvas, perCore) {
    const prep = prepCanvas(canvas);
    if (!prep || !perCore) return;
    const { ctx, w, h } = prep;
    const n = perCore.length;
    const gap = 2;
    const barW = (w - gap * (n - 1)) / n;
    const stroke = accentColor();
    for (let i = 0; i < n; i++) {
        const x = i * (barW + gap);
        ctx.fillStyle = 'rgba(120,190,230,0.12)';
        ctx.fillRect(x, 0, barW, h);
        const bh = Math.max(1.5, (perCore[i] / 100) * h);
        ctx.fillStyle = stroke;
        ctx.fillRect(x, h - bh, barW, bh);
    }
}

export function initStats(store) {
    const els = {
        cpuName: $('cpu-name'), gpuName: $('gpu-name'),
        cpuLoad: $('cpu-load'), cpuTemp: $('cpu-temp'), cpuPower: $('cpu-power'),
        gpuLoad: $('gpu-load'), gpuTemp: $('gpu-temp'), gpuHotspot: $('gpu-hotspot'),
        gpuVramFill: $('gpu-vram-fill'), gpuVramText: $('gpu-vram-text'),
        gpuPower: $('gpu-power'), gpuFan: $('gpu-fan'),
        ramPercent: $('ram-percent'), ramFill: $('ram-fill'), ramUsed: $('ram-used'), ramTotal: $('ram-total'),
        netDown: $('net-down'), netUp: $('net-up'),
        diskRead: $('disk-read'), diskWrite: $('disk-write'), diskFill: $('disk-fill'), diskUsage: $('disk-usage'),
        cpuCores: $('cpu-cores'), cpuSpark: $('cpu-spark'), gpuSpark: $('gpu-spark'), netSpark: $('net-spark'),
    };

    store.addEventListener('hello', (e) => {
        const h = e.detail;
        els.cpuName.textContent = h.cpu_name || '';
        els.gpuName.textContent = h.gpu_name || '';
        if (h.ram_total_gb) els.ramTotal.textContent = h.ram_total_gb;
    });

    function render(s) {
        show(els.cpuLoad, s.cpu.load);
        show(els.cpuTemp, s.cpu.temp);
        show(els.cpuPower, s.cpu.power);
        show(els.gpuLoad, s.gpu.load);
        show(els.gpuTemp, s.gpu.temp);
        show(els.gpuHotspot, s.gpu.hotspot);
        show(els.gpuPower, s.gpu.power);
        show(els.gpuFan, s.gpu.fan);

        if (s.gpu.vram_used != null && s.gpu.vram_total) {
            els.gpuVramFill.style.width = `${(s.gpu.vram_used / s.gpu.vram_total) * 100}%`;
            els.gpuVramText.textContent =
                `${(s.gpu.vram_used / 1024).toFixed(1)} / ${(s.gpu.vram_total / 1024).toFixed(0)} GB`;
        }

        show(els.ramPercent, s.ram.percent);
        if (s.ram.percent != null) els.ramFill.style.width = `${s.ram.percent}%`;
        show(els.ramUsed, s.ram.used_gb, 1);
        if (s.ram.total_gb != null) els.ramTotal.textContent = s.ram.total_gb;

        els.netDown.textContent = fmtRate(s.net.down_bps);
        els.netUp.textContent = fmtRate(s.net.up_bps);
        els.diskRead.textContent = fmtRate(s.disk.read_bps);
        els.diskWrite.textContent = fmtRate(s.disk.write_bps);
        show(els.diskUsage, s.disk.usage_percent);
        if (s.disk.usage_percent != null) els.diskFill.style.width = `${s.disk.usage_percent}%`;

        drawCores(els.cpuCores, s.cpu.per_core);
        drawSparkline(els.cpuSpark, store.rings.cpuLoad);
        drawSparkline(els.gpuSpark, store.rings.gpuLoad);
        drawDualSparkline(els.netSpark, store.rings.netDown, store.rings.netUp);
    }

    store.addEventListener('stats', (e) => render(e.detail));
}
