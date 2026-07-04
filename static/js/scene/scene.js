// Renderer/camera host: owns the RAF loop (fps-capped, paused when the tab
// is hidden — this thing runs 24/7), the resize handler, and a registry of
// per-frame tick callbacks. Aspect always follows the container; nothing is
// hardcoded to one display.

import * as THREE from 'three';

export function createSceneHost(container, display = {}) {
    const renderScale = display.render_scale ?? 1.0;
    const maxFps = display.max_fps ?? 60;
    const minFrameMs = 1000 / maxFps;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
        75, container.clientWidth / container.clientHeight, 0.1, 1000);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, renderScale));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    renderer.domElement.addEventListener('webglcontextlost', () => location.reload());

    const ticks = [];
    let composer = null;
    let running = true;
    let lastFrame = 0;
    const clock = new THREE.Clock();

    function frame(now) {
        requestAnimationFrame(frame);
        if (!running) return;
        if (now - lastFrame < minFrameMs - 0.5) return;
        lastFrame = now;
        const dt = Math.min(clock.getDelta(), 0.1);
        const t = clock.elapsedTime;
        for (const tick of ticks) tick(dt, t);
        if (composer) composer.render();
        else renderer.render(scene, camera);
    }

    function resize() {
        const w = container.clientWidth, h = container.clientHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (composer) composer.setSize(w, h);
    }
    window.addEventListener('resize', resize);

    document.addEventListener('visibilitychange', () => {
        running = !document.hidden;
        if (running) clock.getDelta(); // swallow the hidden gap
    });

    requestAnimationFrame(frame);

    return {
        scene, camera, renderer,
        onTick: (fn) => ticks.push(fn),
        setComposer: (c) => { composer = c; resize(); },
    };
}
