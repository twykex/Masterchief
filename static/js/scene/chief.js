// Master Chief: FBX + manual PBR texture assignment (carried over from v1,
// where the framing/scale values were tuned) plus scripted idle motion so
// the display feels alive without OrbitControls.

import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const MODEL_PATH = '/static/halo-infinite-master-chief-remastered/source/master_chief.fbx';
const TEXTURE_PATH = '/static/halo-infinite-master-chief-remastered/textures/';
const PART_NAMES = ['arms', 'chest', 'helmet', 'legs'];
const PART_FILES = { arms: 'Arms', chest: 'Chest', helmet: 'Helmet', legs: 'Legs' };

export function loadChief(scene, camera, loadingManager, onLoaded) {
    const fbxLoader = new FBXLoader(loadingManager);
    const textureLoader = new THREE.TextureLoader(loadingManager);
    const maxAniso = 4;

    const rig = {
        model: null,
        baseY: 0,
        update(dt, t) {
            if (!this.model) return;
            // slow yaw sway + breathing bob + gentle camera dolly
            this.model.rotation.y = Math.sin(t * 0.12) * 0.55;
            this.model.position.y = this.baseY + Math.sin(t * 0.5) * 0.012;
            camera.position.z = this.cameraZ + Math.sin(t * 0.07) * 0.06;
        },
        cameraZ: 3.45,
    };

    fbxLoader.load(MODEL_PATH, (object) => {
        object.scale.set(0.035, 0.035, 0.035);
        const targetX = 0.0, targetY = 1.08;
        camera.position.set(targetX, targetY, rig.cameraZ);
        camera.lookAt(targetX, targetY, 0);

        object.traverse((child) => {
            if (!child.isMesh || !Array.isArray(child.material)) return;
            child.material = child.material.map((material) => {
                const matName = material.name.toLowerCase();
                const part = PART_NAMES.find((p) => matName.includes(p));
                const pbr = new THREE.MeshStandardMaterial({ name: material.name });
                if (part) {
                    const prefix = TEXTURE_PATH + PART_FILES[part];
                    pbr.map = textureLoader.load(`${prefix}_Base_color.png`);
                    pbr.metalnessMap = textureLoader.load(`${prefix}_Metallic.png`);
                    pbr.roughnessMap = textureLoader.load(`${prefix}_Roughness.png`);
                    pbr.normalMap = textureLoader.load(`${prefix}_Normal_OpenGL.png`);
                    pbr.map.colorSpace = THREE.SRGBColorSpace;
                    pbr.map.anisotropy = maxAniso;
                }
                pbr.envMapIntensity = 0.9;
                return pbr;
            });
        });

        scene.add(object);
        rig.model = object;
        rig.baseY = object.position.y;
        if (onLoaded) onLoaded(object);
    });

    return rig;
}
