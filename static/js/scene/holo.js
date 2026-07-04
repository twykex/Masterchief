// Holographic layer: emissive floor rings + soft ground glow (replaces
// shadow maps — cheaper and more on-theme), drifting particles whose speed
// tracks GPU load, and an additive fresnel "energy shield" shell over the
// armor that fades in and pulses with heat.

import * as THREE from 'three';

const SHELL_VERT = /* glsl */`
    varying float vFresnel;
    void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec3 v = normalize(-mvPosition.xyz);
        vFresnel = pow(1.0 - abs(dot(n, v)), 2.6);
        gl_Position = projectionMatrix * mvPosition;
    }`;

const SHELL_FRAG = /* glsl */`
    uniform vec3 uColor;
    uniform float uOpacity;
    varying float vFresnel;
    void main() {
        gl_FragColor = vec4(uColor, vFresnel * uOpacity);
    }`;

function makeDotTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.4)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
}

function makeGlowTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(0,232,255,0.5)');
    gradient.addColorStop(0.5, 'rgba(0,232,255,0.12)');
    gradient.addColorStop(1, 'rgba(0,232,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
}

export function setupHolo(scene) {
    const group = new THREE.Group();
    scene.add(group);
    const scratch = new THREE.Color();

    // --- floor rings -----------------------------------------------------
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00e8ff, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.8, 96), ringMat);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.y = 0.01;
    const ringInner = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 6, 1), ringMat.clone());
    ringInner.material.opacity = 0.18;
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.012;
    group.add(ringOuter, ringInner);

    // soft ground glow instead of shadows
    const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 2.4),
        new THREE.MeshBasicMaterial({
            map: makeGlowTexture(), transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false,
        }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.005;
    group.add(glow);

    // --- drifting particles ----------------------------------------------
    const COUNT = 260;
    const positions = new Float32Array(COUNT * 3);
    const seeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
        const radius = 0.5 + Math.random() * 1.1;
        const angle = Math.random() * Math.PI * 2;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = Math.random() * 2.6;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
        seeds[i] = Math.random();
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
        color: 0x00e8ff, size: 0.02, transparent: true, opacity: 0.35,
        map: makeDotTexture(), alphaTest: 0.01,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    group.add(particles);

    // --- fresnel shield shell (built once the Chief arrives) --------------
    const shellMat = new THREE.ShaderMaterial({
        vertexShader: SHELL_VERT,
        fragmentShader: SHELL_FRAG,
        uniforms: {
            uColor: { value: new THREE.Color(0x00e8ff) },
            uOpacity: { value: 0.0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    let shell = null;

    function buildShell(chiefObject) {
        shell = chiefObject.clone();
        shell.traverse((child) => {
            if (child.isMesh) child.material = shellMat;
        });
        shell.scale.multiplyScalar(1.012);
        shell.visible = false;
        scene.add(shell);
    }

    // --- per-frame + per-second drives ------------------------------------
    let load01 = 0, heat01 = 0;

    function update(dt, t, chiefModel) {
        ringOuter.rotation.z = t * 0.08;
        ringInner.rotation.z = -t * 0.15;

        const pos = particleGeo.attributes.position;
        const speed = 0.06 + load01 * 0.5;
        for (let i = 0; i < COUNT; i++) {
            let y = pos.array[i * 3 + 1] + dt * speed * (0.5 + seeds[i]);
            if (y > 2.7) y = 0;
            pos.array[i * 3 + 1] = y;
        }
        pos.needsUpdate = true;

        if (shell) {
            const target = heat01 * 0.35;
            const pulse = 1 + Math.sin(t * (2 + heat01 * 6)) * 0.25;
            const u = shellMat.uniforms.uOpacity;
            u.value += (target * pulse - u.value) * 0.05;
            shell.visible = u.value > 0.012;
            if (shell.visible && chiefModel) {
                shell.rotation.copy(chiefModel.rotation);
                shell.position.copy(chiefModel.position);
            }
        }
    }

    function setStatus(rgb, newHeat01, newLoad01) {
        heat01 = newHeat01;
        load01 = newLoad01;
        scratch.setRGB(rgb[0], rgb[1], rgb[2]);
        ringMat.color.lerp(scratch, 0.3);
        ringInner.material.color.copy(ringMat.color);
        particleMat.color.copy(ringMat.color);
        shellMat.uniforms.uColor.value.lerp(scratch, 0.3);
    }

    return { update, setStatus, buildShell };
}
