// HDR environment (loaded ONCE — v1 loaded it twice and the second load
// clobbered the dimmed intensity) plus the light rig. The rim/fill lights
// are tinted by the live accent color.

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const HDR_PATH = '/static/assets/kiara_9d_dawn_4k.hdr';

export function setupEnvironment(scene, camera, loadingManager) {
    new RGBELoader(loadingManager).load(HDR_PATH, (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture;
        scene.backgroundIntensity = 0.18;
        scene.environment = texture;
        scene.environmentIntensity = 0.6;
    });

    // rim light: behind & above the model, accent-tinted
    const rim = new THREE.DirectionalLight(0x00e8ff, 2.2);
    rim.position.set(-1.5, 3.2, -2.5);
    scene.add(rim);

    // fill light rides with the camera (replaces v1's camera point light)
    const fill = new THREE.PointLight(0xffffff, 0.55);
    camera.add(fill);
    scene.add(camera);

    const scratch = new THREE.Color();
    return {
        rim, fill,
        setAccent(rgb, heat01) {
            scratch.setRGB(rgb[0], rgb[1], rgb[2]);
            rim.color.lerp(scratch, 0.08);
            rim.intensity = 2.2 + heat01 * 1.6;
        },
    };
}
