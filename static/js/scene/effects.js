// Post-processing chain: Render -> Bloom -> Bokeh -> Output (OutputPass is
// required in r160 for correct sRGB/tone mapping with the composer).
// Bloom strength breathes with system load.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const BLOOM_MIN = 0.35;
const BLOOM_MAX = 0.9;

export function setupEffects(renderer, scene, camera, container) {
    const size = new THREE.Vector2(container.clientWidth, container.clientHeight);
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const bloom = new UnrealBloomPass(size, BLOOM_MIN, 0.5, 0.85);
    composer.addPass(bloom);

    const bokeh = new BokehPass(scene, camera, { focus: 3.6, aperture: 0.005, maxblur: 0.005 });
    composer.addPass(bokeh);

    composer.addPass(new OutputPass());

    let loadTarget = 0;
    return {
        composer,
        setLoad(load01) { loadTarget = load01; },
        update() {
            const target = BLOOM_MIN + (BLOOM_MAX - BLOOM_MIN) * loadTarget;
            bloom.strength += (target - bloom.strength) * 0.04;
        },
    };
}
