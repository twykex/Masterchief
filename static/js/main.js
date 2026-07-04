// Bootstrap: boot splash -> data layer -> 3D scene -> HUD -> status loop.
// The accent color / status level is recomputed once per stats tick (1 Hz);
// the three.js side lerps toward it every frame, the CSS side uses
// transitions — so a single cheap update drives the whole HUD.

import * as THREE from 'three';
import { store } from './store.js';
import { connectSocket } from './socket.js';
import { StatusTracker } from './status.js';
import { createSceneHost } from './scene/scene.js';
import { setupEnvironment } from './scene/environment.js';
import { loadChief } from './scene/chief.js';
import { setupHolo } from './scene/holo.js';
import { setupEffects } from './scene/effects.js';
import { initClock } from './hud/clock.js';
import { initShield } from './hud/shield.js';
import { initStats } from './hud/stats.js';
import { initMedia } from './hud/media.js';
import { initWeather } from './hud/weather.js';
import { initAlerts } from './hud/alerts.js';

const DEV_MODE = new URLSearchParams(location.search).has('dev');

// ---------------------------------------------------------------- boot splash
const splash = document.getElementById('boot-splash');
const splashBar = document.getElementById('boot-progress');
const splashDetail = document.getElementById('boot-detail');
let assetsReady = false;
let firstStats = false;

function maybeFinishBoot() {
    if (assetsReady && firstStats) {
        splashBar.style.width = '100%';
        setTimeout(() => splash.classList.add('done'), 400);
    }
}

const loadingManager = new THREE.LoadingManager();
loadingManager.onProgress = (url, loaded, total) => {
    splashBar.style.width = `${Math.round((loaded / total) * 92)}%`;
    splashDetail.textContent = `LOADING ASSETS ${loaded}/${total}`;
};
loadingManager.onLoad = () => {
    assetsReady = true;
    splashDetail.textContent = 'AWAITING TELEMETRY…';
    maybeFinishBoot();
};

// ---------------------------------------------------------------- data layer
connectSocket(store);
store.addEventListener('stats', () => {
    if (!firstStats) { firstStats = true; maybeFinishBoot(); }
}, { once: false });

// ---------------------------------------------------------------- 3D scene
const container = document.getElementById('canvas-container');
const sceneHost = createSceneHost(container, {});
store.addEventListener('hello', (e) => {
    // late display config (render_scale/max_fps) is advisory; renderer was
    // created with safe defaults, so only pixel ratio is worth adjusting
    const scale = e.detail.display?.render_scale;
    if (scale) sceneHost.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, scale));
});

const env = setupEnvironment(sceneHost.scene, sceneHost.camera, loadingManager);
const holo = setupHolo(sceneHost.scene);
const chief = loadChief(sceneHost.scene, sceneHost.camera, loadingManager, (model) => {
    holo.buildShell(model);
});
const fx = setupEffects(sceneHost.renderer, sceneHost.scene, sceneHost.camera, container);
sceneHost.setComposer(fx.composer);

if (DEV_MODE) {
    import('three/addons/controls/OrbitControls.js').then(({ OrbitControls }) => {
        const controls = new OrbitControls(sceneHost.camera, sceneHost.renderer.domElement);
        controls.target.set(0, 1.2, 0);
        controls.enableDamping = true;
        sceneHost.onTick(() => controls.update());
    });
} else {
    sceneHost.onTick((dt, t) => chief.update(dt, t));
}

sceneHost.onTick((dt, t) => {
    holo.update(dt, t, chief.model);
    fx.update();
});

// ---------------------------------------------------------------- HUD
initClock();
initStats(store);
initMedia(store);
initWeather(store);
const shield = initShield();
const alerts = initAlerts(store);

// ---------------------------------------------------------------- status loop
const tracker = new StatusTracker();
store.addEventListener('hello', (e) => tracker.setThresholds(e.detail.thresholds));
store.addEventListener('stats', (e) => {
    const st = tracker.evaluate(e.detail);
    document.documentElement.style.setProperty('--accent', st.accent.css);
    document.documentElement.style.setProperty('--accent-dim',
        st.accent.css.replace('rgb', 'rgba').replace(')', ',0.35)'));
    document.documentElement.style.setProperty('--accent-faint',
        st.accent.css.replace('rgb', 'rgba').replace(')', ',0.12)'));
    alerts.setLevel(st.level);
    shield.update(st.shieldPct, st.recharging);
    env.setAccent(st.accent.rgb, st.heat01);
    holo.setStatus(st.accent.rgb, st.heat01, st.load01);
    fx.setLoad(st.load01);
});
