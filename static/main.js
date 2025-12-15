// static/main.js (FINAL POLISHED PRODUCTION - "Living" Interface)

import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

let chiefModel = null; // We need a global reference to the model for animation

// --- 1. Scene Setup ---
const scene = new THREE.Scene();
// Updated aspect ratio calc might be safer
const container = document.getElementById('canvas-container');
const camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio); // sharper rendering
container.appendChild(renderer.domElement);

// Handle window resize
window.addEventListener('resize', () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    composer.setSize(width, height);
});

// --- 2. Lighting ---
const fillLight = new THREE.PointLight(0xffffff, 0.8);
camera.add(fillLight);
scene.add(camera);

// --- 3. Controls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.enableZoom = true; // Allow zoom now for better inspection
// Add a small amount of auto-rotation for a dynamic feel when idle
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5; // Slightly faster for more life

// --- 4. Post-Processing ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.5, 0.5, 0.85);
bloomPass.strength = 0.6; // Bump bloom for holo feel
bloomPass.radius = 0.4;
bloomPass.threshold = 0.1;
composer.addPass(bloomPass);

const bokehPass = new BokehPass(scene, camera, { focus: 2.3, aperture: 0.005, maxblur: 0.005 });
composer.addPass(bokehPass);

// --- 5. Environment ---
const rgbeLoader = new RGBELoader();
rgbeLoader.load('/static/assets/kiara_9d_dawn_4k.hdr', (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;

    // --- THIS IS THE DIMMER SWITCH ---
    // A value of 1.0 is default brightness. Lower values make it dimmer.
    const backgroundIntensity = 0.3;

    scene.background = texture;
    scene.backgroundIntensity = backgroundIntensity;

    scene.environment = texture;
    scene.environmentIntensity = backgroundIntensity;
});

// --- 6. Load Model ---
const modelPath = '/static/halo-infinite-master-chief-remastered/source/master_chief.fbx';
const texturePath = '/static/halo-infinite-master-chief-remastered/textures/';
const fbxLoader = new FBXLoader();
const textureLoader = new THREE.TextureLoader();

fbxLoader.load(modelPath, (object) => {
    object.scale.set(0.035, 0.035, 0.035);
    // Adjusted camera for better fit with new UI
    const targetX = 0.00, targetY = 1.2, cameraZ = 2.8;
    controls.target.set(targetX, targetY, 0);
    camera.position.set(targetX, targetY, cameraZ);

    object.traverse((child) => {
        if (child.isMesh && Array.isArray(child.material)) {
            const newMaterials = [];
            child.material.forEach((material) => {
                const matName = material.name.toLowerCase();
                const newMaterial = new THREE.MeshStandardMaterial({ name: material.name });
                if (matName.includes('arms')) {
                    newMaterial.map = textureLoader.load(texturePath + 'Arms_Base_color.png');
                    newMaterial.metalnessMap = textureLoader.load(texturePath + 'Arms_Metallic.png');
                    newMaterial.roughnessMap = textureLoader.load(texturePath + 'Arms_Roughness.png');
                    newMaterial.normalMap = textureLoader.load(texturePath + 'Arms_Normal_OpenGL.png');
                } else if (matName.includes('chest')) {
                    newMaterial.map = textureLoader.load(texturePath + 'Chest_Base_color.png');
                    newMaterial.metalnessMap = textureLoader.load(texturePath + 'Chest_Metallic.png');
                    newMaterial.roughnessMap = textureLoader.load(texturePath + 'Chest_Roughness.png');
                    newMaterial.normalMap = textureLoader.load(texturePath + 'Chest_Normal_OpenGL.png');
                } else if (matName.includes('helmet')) {
                    newMaterial.map = textureLoader.load(texturePath + 'Helmet_Base_color.png');
                    newMaterial.metalnessMap = textureLoader.load(texturePath + 'Helmet_Metallic.png');
                    newMaterial.roughnessMap = textureLoader.load(texturePath + 'Helmet_Roughness.png');
                    newMaterial.normalMap = textureLoader.load(texturePath + 'Helmet_Normal_OpenGL.png');
                } else if (matName.includes('legs')) {
                    newMaterial.map = textureLoader.load(texturePath + 'Legs_Base_color.png');
                    newMaterial.metalnessMap = textureLoader.load(texturePath + 'Legs_Metallic.png');
                    newMaterial.roughnessMap = textureLoader.load(texturePath + 'Legs_Roughness.png');
                    newMaterial.normalMap = textureLoader.load(texturePath + 'Legs_Normal_OpenGL.png');
                }
                if (newMaterial.map) newMaterial.map.colorSpace = THREE.SRGBColorSpace;
                newMaterials.push(newMaterial);
            });
            child.material = newMaterials;
        }
    });
    scene.add(object);
    chiefModel = object; // Assign to our global variable
});

// --- 7. Animation & Stats ---
function animate() {
    requestAnimationFrame(animate);
    controls.update(); // This is needed for auto-rotate and damping
    composer.render();
}
animate();

// Helper to update bars
function updateBar(id, value, max = 100) {
    const el = document.getElementById(id);
    if (el) {
        let percent = Math.min(Math.max((value / max) * 100, 0), 100);
        el.style.width = percent + '%';

        // Color change based on load/temp?
        if (value > 80) {
            el.style.backgroundColor = 'var(--halo-alert)';
            el.style.boxShadow = '0 0 10px var(--halo-alert)';
        } else {
            el.style.backgroundColor = ''; // Revert to CSS default
            el.style.boxShadow = '';
        }
    }
}

async function updateStats() {
    try {
        const response = await fetch('/stats');
        const data = await response.json();

        // Text Updates
        document.getElementById('time').innerText = data.time;
        document.getElementById('date').innerText = data.date;
        document.getElementById('cpu-load').innerText = data.cpu.load.toFixed(1);
        document.getElementById('cpu-temp').innerText = data.cpu.temp;
        document.getElementById('gpu-load').innerText = data.gpu.load;
        document.getElementById('gpu-temp').innerText = data.gpu.temp;
        document.getElementById('ram-usage').innerText = data.ram.used_percent.toFixed(1);

        // Bar Updates
        updateBar('cpu-load-bar', data.cpu.load);
        updateBar('cpu-temp-bar', data.cpu.temp, 100); // Assuming 100C max
        updateBar('gpu-load-bar', data.gpu.load);
        updateBar('gpu-temp-bar', data.gpu.temp, 100);
        updateBar('ram-load-bar', data.ram.used_percent);

    } catch (error) {
        // console.error("Stats update failed", error);
    }
}
setInterval(updateStats, 1000); // Faster updates for smooth bars
updateStats();