// Fond animé de la première section (héros) — « Duvet Sonore ».
// Des plumes dessinées trait par trait tombent en se balançant comme de vraies
// plumes, des anneaux sonores partent derrière le titre, du duvet flotte.
// Interactions : le pointeur fait un petit courant d'air qui pousse les plumes,
// un clic (hors liens) lance un anneau et une bourrasque depuis ce point.
//
// Sobriété : pause hors écran et onglet masqué, résolution plafonnée, moins
// de plumes sur mobile. Chargé seulement si WebGL est là et que le mouvement
// n'est pas réduit (voir enhance3d.js) ; sinon l'image de fond CSS reste.

import {
    WebGLRenderer, Scene, PerspectiveCamera, LineSegments, LineBasicMaterial, LineLoop,
    BufferGeometry, Float32BufferAttribute, BufferAttribute, Points, PointsMaterial,
    CanvasTexture, SRGBColorSpace, DynamicDrawUsage, MathUtils, Vector3,
} from './three.js';
import { brandColors, makeFeatherGeometry, seeded } from './feather.js';

export function initHero() {
    const section = document.querySelector('.section_accueil');
    const canvas = section && section.querySelector('.hero_canvas');
    if (!canvas) return;

    const C = brandColors();
    const rand = seeded(42);
    const small = window.matchMedia('(max-width: 768px)').matches;

    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));
    renderer.setClearColor(C.bone, 1);

    const scene = new Scene();
    const camera = new PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(0, 0, 8);
    const halfTan = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const viewAt = (z) => {
        const h = 2 * (camera.position.z - z) * halfTan;
        return { w: h * camera.aspect, h };
    };

    function resize() {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
    resize();

    // ------------------------------------------------------------ Plumes ----
    const variants = [0, 1, 2].map((v) => makeFeatherGeometry(seeded(7 + v * 31), C, { barbs: 56 + v * 8 }));
    const COUNT = small ? 6 : 10;
    const feathers = [];

    for (let i = 0; i < COUNT; i++) {
        const depth = i / (COUNT - 1); // 0 = devant, 1 = au fond
        const z = -0.6 - depth * 5;
        const material = new LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.85 - depth * 0.4,
            depthWrite: false,
        });
        const mesh = new LineSegments(variants[i % variants.length], material);
        mesh.scale.setScalar(1.0 + rand() * 0.8);
        const v = viewAt(z);
        const f = {
            mesh, z,
            x0: (rand() - 0.5) * v.w * 0.95,
            y: (rand() - 0.5) * v.h,
            vx: 0, uy: 0,
            fall: 0.12 + rand() * 0.16,
            swayA: 0.35 + rand() * 0.55,
            swayF: 0.45 + rand() * 0.35,
            phase: rand() * Math.PI * 2,
            spin: (rand() - 0.5) * 0.5,
            spinBoost: 0,
            tilt: (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.9),
        };
        scene.add(mesh);
        feathers.push(f);
    }

    // --------------------------------------------------- Anneaux sonores ----
    const RING_POINTS = 160;
    const ringColors = [C.rose, C.moss, C.ochre, C.inkSoft];
    const rings = [];
    for (let r = 0; r < 10; r++) {
        const wob = 0.012 + rand() * 0.02;
        const lobes = 3 + Math.floor(rand() * 4);
        const off = rand() * Math.PI * 2;
        const pts = [];
        for (let j = 0; j < RING_POINTS; j++) {
            const a = (j / RING_POINTS) * Math.PI * 2;
            const rad = 1 + Math.sin(a * lobes + off) * wob;
            pts.push(new Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0));
        }
        const loop = new LineLoop(
            new BufferGeometry().setFromPoints(pts),
            new LineBasicMaterial({ color: ringColors[r % ringColors.length], transparent: true, opacity: 0, depthWrite: false })
        );
        loop.visible = false;
        scene.add(loop);
        rings.push({ loop, age: 0, life: 6, max: 4, peak: 0.45, alive: false });
    }
    let ringIndex = 0;
    const RING_Z = -2;

    function spawnRing(nx, ny, strong) {
        const v = viewAt(RING_Z);
        const r = rings[ringIndex++ % rings.length];
        r.loop.position.set((nx * v.w) / 2, (ny * v.h) / 2, RING_Z);
        r.age = 0;
        r.life = strong ? 3.2 : 6;
        r.max = strong ? 2.6 : 4.4;
        r.peak = strong ? 0.75 : 0.45;
        r.alive = true;
        r.loop.visible = true;
    }

    // ------------------------------------------------------------- Duvet ----
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const g = dot.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const dotTexture = new CanvasTexture(dot);
    dotTexture.colorSpace = SRGBColorSpace;

    const MOTES = small ? 80 : 150;
    const motePos = new Float32Array(MOTES * 3);
    const moteData = [];
    const moteView = viewAt(-2);
    const moteTop = moteView.h / 2 + 0.3;
    for (let m = 0; m < MOTES; m++) {
        motePos[m * 3] = (rand() - 0.5) * moteView.w * 1.1;
        motePos[m * 3 + 1] = (rand() - 0.5) * moteTop * 2;
        motePos[m * 3 + 2] = -rand() * 4;
        moteData.push({ speed: 0.04 + rand() * 0.1, sway: rand() * Math.PI * 2, amp: 0.1 + rand() * 0.25 });
    }
    const moteGeo = new BufferGeometry();
    moteGeo.setAttribute('position', new BufferAttribute(motePos, 3).setUsage(DynamicDrawUsage));
    scene.add(new Points(moteGeo, new PointsMaterial({
        size: 0.07, map: dotTexture, color: C.rose, transparent: true, opacity: 0.5, depthWrite: false,
    })));

    // ----------------------------------------------------------- Pointeur ----
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, active: false, t: 0 };
    const toNdc = (e) => {
        const r = canvas.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
    };
    section.addEventListener('pointermove', (e) => {
        const [nx, ny] = toNdc(e);
        const now = performance.now();
        if (pointer.active) {
            const dt = Math.max(0.016, (now - pointer.t) / 1000);
            pointer.vx = MathUtils.clamp((nx - pointer.x) / dt, -6, 6);
            pointer.vy = MathUtils.clamp((ny - pointer.y) / dt, -6, 6);
        }
        pointer.x = nx;
        pointer.y = ny;
        pointer.t = now;
        pointer.active = true;
    });
    section.addEventListener('pointerleave', () => {
        pointer.active = false;
    });
    section.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        const [nx, ny] = toNdc(e);
        spawnRing(nx, ny, true);
        // Bourrasque : chaque plume est poussée loin du point de clic.
        for (const f of feathers) {
            const v = viewAt(f.z);
            const dx = f.mesh.position.x - (nx * v.w) / 2;
            const dy = f.mesh.position.y - (ny * v.h) / 2;
            const dist = Math.hypot(dx, dy) || 1;
            const k = 2.2 / (1 + dist * 0.6);
            f.vx += (dx / dist) * k;
            f.uy += (dy / dist) * k * 0.8;
            f.spinBoost += (rand() - 0.5) * 3;
        }
    });

    // ------------------------------------------------------------- Boucle ----
    let time = 0;
    let last = performance.now();
    let ringTimer = 0.5;
    let visible = true;
    let running = false;

    function step(dt) {
        time += dt;
        pointer.vx *= Math.exp(-dt * 4);
        pointer.vy *= Math.exp(-dt * 4);

        for (const f of feathers) {
            const v = viewAt(f.z);
            const { mesh } = f;

            // Courant d'air autour du pointeur.
            if (pointer.active) {
                const px = (pointer.x * v.w) / 2;
                const py = (pointer.y * v.h) / 2;
                const dist = Math.hypot(mesh.position.x - px, mesh.position.y - py);
                if (dist < 1.8) {
                    const k = (1 - dist / 1.8) * dt * 2.5;
                    f.vx += ((pointer.vx * v.w) / 2) * k * 0.5;
                    f.uy += ((pointer.vy * v.h) / 2) * k * 0.4;
                    f.spinBoost += Math.abs(pointer.vx) * k * 0.6;
                }
            }

            const damp = Math.exp(-dt * 1.3);
            f.vx *= damp;
            f.uy *= damp;
            f.spinBoost *= Math.exp(-dt * 0.8);
            f.x0 += f.vx * dt;
            f.y += (f.uy - f.fall) * dt;

            const wave = time * f.swayF + f.phase;
            mesh.position.set(f.x0 + f.swayA * Math.sin(wave), f.y, f.z);
            mesh.rotation.z = f.tilt + 0.55 * Math.cos(wave); // balancier de plume qui tombe
            mesh.rotation.x = 0.35 * Math.sin(wave * 0.5);
            mesh.rotation.y += (f.spin + f.spinBoost) * dt;

            // Recyclage : la plume repart d'en haut, ailleurs.
            const limitY = v.h / 2 + 1.5;
            if (f.y < -limitY) {
                f.y = limitY;
                f.x0 = (rand() - 0.5) * v.w * 0.95;
                f.vx = 0;
                f.uy = 0;
            } else if (f.y > limitY + 0.5) {
                f.y = -limitY;
            }
            const limitX = v.w / 2 + 1.5;
            if (f.x0 > limitX) f.x0 = -limitX;
            else if (f.x0 < -limitX) f.x0 = limitX;
        }

        ringTimer -= dt;
        if (ringTimer <= 0) {
            spawnRing(0, 0.12, false);
            ringTimer = 2.8;
        }
        for (const r of rings) {
            if (!r.alive) continue;
            r.age += dt;
            const k = r.age / r.life;
            if (k >= 1) {
                r.alive = false;
                r.loop.visible = false;
                continue;
            }
            r.loop.scale.setScalar(0.25 + k * r.max);
            r.loop.material.opacity = Math.min(1, k * 8) * Math.pow(1 - k, 1.5) * r.peak;
        }

        for (let m = 0; m < MOTES; m++) {
            const d = moteData[m];
            let y = motePos[m * 3 + 1] + d.speed * dt;
            if (y > moteTop) y = -moteTop;
            motePos[m * 3 + 1] = y;
            motePos[m * 3] += Math.sin(time * 0.6 + d.sway) * d.amp * dt * 0.3;
        }
        moteGeo.attributes.position.needsUpdate = true;
    }

    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        step(dt);
        renderer.render(scene, camera);
    }

    function start() {
        if (running || !visible || document.hidden) return;
        running = true;
        last = performance.now();
        renderer.setAnimationLoop(frame);
    }

    function stop() {
        running = false;
        renderer.setAnimationLoop(null);
    }

    new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start();
        else stop();
    }).observe(section);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop();
        else start();
    });

    new ResizeObserver(() => {
        resize();
        if (!running) renderer.render(scene, camera);
    }).observe(canvas);

    canvas.addEventListener('webglcontextlost', () => {
        stop();
        canvas.classList.remove('ready');
    });

    // Premier rendu (quelques anneaux déjà en route), puis fondu sur l'image de fond.
    for (let i = 0; i < 30; i++) step(0.1);
    renderer.render(scene, camera);
    canvas.classList.add('ready');
    start();
}
