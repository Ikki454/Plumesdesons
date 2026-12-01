// Fond animé de la page d'accueil — « Duvet Sonore ».
// Le canvas est fixé à la fenêtre, derrière toute la page : il reste en place
// pendant le défilement. Des plumes 3D (modèles Blender, js/models.js), des
// notes et des clefs de sol flottent dans la fenêtre et rebondissent sur ses
// bords ; des anneaux sonores partent du centre, du duvet flotte.
// Interactions : le pointeur fait un petit courant d'air qui pousse les objets,
// un clic sur le fond nu (pas sur un texte, une image, une carte, un lien, un
// bouton ou un carrousel) lance un anneau et une bourrasque.
// Si le fichier des modèles ne charge pas, les plumes dessinées trait par
// trait (feather.js) prennent le relais, sans notes.
//
// Sobriété : pause quand l'onglet est masqué, résolution plafonnée, moins
// d'objets et plus petits sur mobile. Chargé seulement si WebGL est là et que
// le mouvement n'est pas réduit (voir enhance3d.js) ; sinon l'image du héros reste.

import {
    WebGLRenderer, Scene, PerspectiveCamera, LineSegments, LineBasicMaterial, LineLoop,
    BufferGeometry, BufferAttribute, Points, PointsMaterial, Mesh, MeshMatcapMaterial,
    DoubleSide, Fog, CanvasTexture, SRGBColorSpace, DynamicDrawUsage, MathUtils, Vector3,
} from './three.js';
import { brandColors, makeFeatherGeometry, seeded } from './feather.js';
import { colorizeVane, loadModels, makeMatcap } from './models.js';

// Le clic ne lance une bourrasque que sur le fond nu : la couleur crème de la
// page (ou une bande voilée), jamais sur un texte, une image, une carte, un
// lien, un bouton ou un carrousel.
const INTERACTIVE = 'a, button, input, textarea, select, label, summary, .c3d_mount, [data-c3d-slide]';
const MEDIA = 'img, picture, video, svg, canvas, iframe';

function backgroundAlpha(color) {
    if (color === 'transparent') return 0;
    const slash = color.match(/\/\s*([\d.]+)(%?)\s*\)$/); // color(srgb … / 0.7)
    if (slash) return parseFloat(slash[1]) / (slash[2] ? 100 : 1);
    const rgba = color.match(/^rgba\((.+)\)$/);
    if (rgba) return parseFloat(rgba[1].split(',').pop());
    return 1;
}

// Le point est-il sur une lettre ? (et pas seulement près d'un texte)
function overText(x, y) {
    let node;
    let offset;
    if (document.caretPositionFromPoint) {
        const p = document.caretPositionFromPoint(x, y);
        if (!p) return false;
        ({ offsetNode: node, offset } = p);
    } else if (document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(x, y);
        if (!r) return false;
        node = r.startContainer;
        offset = r.startOffset;
    } else {
        return false;
    }
    if (!node || node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) return false;
    const range = document.createRange();
    for (const i of [offset, offset - 1]) {
        if (i < 0 || i >= node.length) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        for (const rect of range.getClientRects()) {
            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
        }
    }
    return false;
}

function onBareBackground(e) {
    const el = e.target;
    if (!(el instanceof Element) || el.closest(INTERACTIVE) || el.closest(MEDIA)) return false;
    // Carte, en-tête, pied de page… : un fond plein entre l'élément et <body>.
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.backgroundImage !== 'none' || backgroundAlpha(s.backgroundColor) > 0.9) return false;
    }
    return !overText(e.clientX, e.clientY);
}

export async function initHero() {
    const canvas = document.querySelector('.hero_canvas');
    if (!canvas) return;

    let models = null;
    try {
        models = await loadModels();
    } catch (err) {
        console.warn('Modèles 3D indisponibles, plumes dessinées à la place :', err);
    }

    const C = brandColors();
    const rand = seeded(42);
    const small = window.matchMedia('(max-width: 768px)').matches;
    const sizeK = small ? 0.62 : 1;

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

    // Part de la fenêtre cachée par l'en-tête fixe : les objets rebondissent dessous.
    const header = document.querySelector('header');
    let topInset = 0;

    function resize() {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        topInset = header ? Math.min(0.4, header.offsetHeight / h) : 0;
    }
    resize();

    // ------------------------------------------- Plumes, notes, clefs ----
    // Chaque objet dérive à vitesse constante (vx, vy) et rebondit sur les
    // bords ; les coups de vent s'ajoutent (ix, iy) puis s'amortissent.
    const items = [];
    const corner = new Vector3();

    function addItem(mesh, z, box, props) {
        const v = viewAt(z);
        const angle = rand() * Math.PI * 2;
        const item = {
            mesh, z, box,
            x: (rand() - 0.5) * v.w * 0.6,
            y: (rand() - 0.5) * v.h * 0.6,
            vx: Math.cos(angle) * props.speed,
            vy: Math.sin(angle) * props.speed,
            ix: 0, iy: 0,
            phase: rand() * Math.PI * 2,
            spinBoost: 0,
            ...props,
        };
        scene.add(mesh);
        items.push(item);
    }

    // Boîte englobante (repère de l'objet) de plusieurs géométries.
    function boxOf(...geometries) {
        const min = new Vector3(Infinity, Infinity, Infinity);
        const max = new Vector3(-Infinity, -Infinity, -Infinity);
        for (const g of geometries) {
            if (!g.boundingBox) g.computeBoundingBox();
            min.min(g.boundingBox.min);
            max.max(g.boundingBox.max);
        }
        return { min, max };
    }

    const FEATHERS = small ? 6 : 10;
    let makeFeather;
    let matcap = null;

    if (models) {
        // Les objets lointains se fondent dans le fond (perspective aérienne).
        scene.fog = new Fog(C.bone, 9, 24);
        matcap = makeMatcap(C);
        const featherBox = boxOf(models.plume_vexille, models.plume_rachis);
        const kinds = [[C.rose, C.roseDeep, C.roseTint], [C.ochre, C.ochreDeep, C.ochreTint], [C.moss, C.mossDeep, C.mossTint]]
            .map(([main, deep, tint]) => ({
                geometry: colorizeVane(models.plume_vexille, main, tint, C.bone),
                vane: new MeshMatcapMaterial({ matcap, vertexColors: true, side: DoubleSide }),
                rachis: new MeshMatcapMaterial({ matcap, color: deep }),
            }));
        makeFeather = (i) => {
            const k = kinds[i % kinds.length];
            const mesh = new Mesh(k.geometry, k.vane);
            mesh.add(new Mesh(models.plume_rachis, k.rachis));
            mesh.scale.setScalar((0.85 + rand() * 0.55) * sizeK);
            return { mesh, box: featherBox };
        };
    } else {
        const variants = [0, 1, 2].map((v) => makeFeatherGeometry(seeded(7 + v * 31), C, { barbs: 56 + v * 8 }));
        makeFeather = (i, depth) => {
            const geometry = variants[i % variants.length];
            const mesh = new LineSegments(geometry, new LineBasicMaterial({
                vertexColors: true,
                transparent: true,
                opacity: 0.85 - depth * 0.4,
                depthWrite: false,
                fog: false,
            }));
            mesh.scale.setScalar((1.0 + rand() * 0.8) * sizeK);
            return { mesh, box: boxOf(geometry) };
        };
    }

    for (let i = 0; i < FEATHERS; i++) {
        const depth = i / (FEATHERS - 1); // 0 = devant, 1 = au fond
        const { mesh, box } = makeFeather(i, depth);
        addItem(mesh, -1.0 - depth * 4.6, box, {
            note: false,
            speed: 0.16 + rand() * 0.14,
            swayA: 0.3 + rand() * 0.45,
            swayF: 0.45 + rand() * 0.35,
            spin: (rand() - 0.5) * 0.5,
            tilt: (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.9),
        });
    }

    if (models) {
        const NOTES = small ? 3 : 6;
        const shapes = ['croche', 'croches_liees', 'clef_sol', 'croche', 'clef_sol', 'croches_liees'];
        const colors = [C.mossDeep, C.ochre, C.roseDeep, C.rose, C.ochreDeep, C.moss];
        for (let i = 0; i < NOTES; i++) {
            const depth = i / Math.max(1, NOTES - 1);
            const geometry = models[shapes[i]];
            const mesh = new Mesh(geometry, new MeshMatcapMaterial({ matcap, color: colors[i] }));
            mesh.scale.setScalar((0.5 + rand() * 0.22) * sizeK);
            addItem(mesh, -1.2 - depth * 3.6, boxOf(geometry), {
                note: true,
                speed: 0.12 + rand() * 0.1,
                swayA: 0.15 + rand() * 0.25,
                swayF: 0.35 + rand() * 0.3,
                spin: (rand() < 0.5 ? -1 : 1) * (0.15 + rand() * 0.2),
                tilt: (rand() - 0.5) * 0.5,
            });
        }
    }

    // Étendue de l'objet à l'écran (autour de sa position), avec sa rotation du moment.
    function extents(item) {
        const { mesh, box } = item;
        mesh.updateMatrix();
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let c = 0; c < 8; c++) {
            corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z)
                .applyMatrix4(mesh.matrix)
                .sub(mesh.position);
            minX = Math.min(minX, corner.x);
            maxX = Math.max(maxX, corner.x);
            minY = Math.min(minY, corner.y);
            maxY = Math.max(maxY, corner.y);
        }
        return { minX, maxX, minY, maxY };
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
            new LineBasicMaterial({ color: ringColors[r % ringColors.length], transparent: true, opacity: 0, depthWrite: false, fog: false })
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
        size: 0.07, map: dotTexture, color: C.rose, transparent: true, opacity: 0.5, depthWrite: false, fog: false,
    })));

    // ----------------------------------------------------------- Pointeur ----
    // Écouté sur toute la page : le canvas, derrière le contenu, ne reçoit rien.
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, active: false, t: 0 };
    const toNdc = (e) => [(e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1)];
    window.addEventListener('pointermove', (e) => {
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
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
        pointer.active = false;
    });
    document.addEventListener('click', (e) => {
        if (!onBareBackground(e)) return;
        const [nx, ny] = toNdc(e);
        spawnRing(nx, ny, true);
        // Bourrasque : chaque objet est poussé loin du point de clic.
        for (const f of items) {
            const v = viewAt(f.z);
            const dx = f.mesh.position.x - (nx * v.w) / 2;
            const dy = f.mesh.position.y - (ny * v.h) / 2;
            const dist = Math.hypot(dx, dy) || 1;
            const k = 2.2 / (1 + dist * 0.6);
            f.ix += (dx / dist) * k;
            f.iy += (dy / dist) * k * 0.8;
            f.spinBoost += (rand() - 0.5) * 3;
        }
    });

    // ------------------------------------------------------------- Boucle ----
    let time = 0;
    let last = performance.now();
    let ringTimer = 0.5;
    let running = false;

    function step(dt) {
        time += dt;
        pointer.vx *= Math.exp(-dt * 4);
        pointer.vy *= Math.exp(-dt * 4);

        for (const f of items) {
            const v = viewAt(f.z);
            const { mesh } = f;

            // Courant d'air autour du pointeur.
            if (pointer.active) {
                const px = (pointer.x * v.w) / 2;
                const py = (pointer.y * v.h) / 2;
                const dist = Math.hypot(mesh.position.x - px, mesh.position.y - py);
                if (dist < 1.8) {
                    const k = (1 - dist / 1.8) * dt * 2.5;
                    f.ix += ((pointer.vx * v.w) / 2) * k * 0.5;
                    f.iy += ((pointer.vy * v.h) / 2) * k * 0.4;
                    f.spinBoost += Math.abs(pointer.vx) * k * 0.6;
                }
            }

            const damp = Math.exp(-dt * 1.3);
            f.ix *= damp;
            f.iy *= damp;
            f.spinBoost *= Math.exp(-dt * 0.8);
            f.x += (f.vx + f.ix) * dt;
            f.y += (f.vy + f.iy) * dt;

            const wave = time * f.swayF + f.phase;
            const sway = f.swayA * Math.sin(wave);
            if (f.note) {
                mesh.rotation.z = f.tilt + 0.18 * Math.sin(wave); // léger roulis
                mesh.rotation.x = 0.15 * Math.sin(wave * 0.6);
            } else {
                mesh.rotation.z = f.tilt + 0.55 * Math.cos(wave); // balancier de plume
                mesh.rotation.x = 0.35 * Math.sin(wave * 0.5);
            }
            mesh.rotation.y += (f.spin + f.spinBoost) * dt;
            mesh.position.set(f.x + sway, f.y, f.z);

            // Rebonds : l'objet entier reste dans la fenêtre (sous l'en-tête).
            const e = extents(f);
            const halfW = v.w / 2;
            const top = v.h / 2 - v.h * topInset;
            const bottom = -v.h / 2;
            const px = f.x + sway;
            let hit = false;
            if (e.maxX - e.minX > 2 * halfW) {
                f.x = -(e.minX + e.maxX) / 2 - sway; // plus large que la fenêtre : centré
            } else if (px + e.maxX > halfW) {
                f.x -= px + e.maxX - halfW;
                f.vx = -Math.abs(f.vx);
                f.ix = -Math.abs(f.ix) * 0.6;
                hit = true;
            } else if (px + e.minX < -halfW) {
                f.x += -halfW - (px + e.minX);
                f.vx = Math.abs(f.vx);
                f.ix = Math.abs(f.ix) * 0.6;
                hit = true;
            }
            if (e.maxY - e.minY > top - bottom) {
                f.y = (top + bottom) / 2 - (e.minY + e.maxY) / 2;
            } else if (f.y + e.maxY > top) {
                f.y -= f.y + e.maxY - top;
                f.vy = -Math.abs(f.vy);
                f.iy = -Math.abs(f.iy) * 0.6;
                hit = true;
            } else if (f.y + e.minY < bottom) {
                f.y += bottom - (f.y + e.minY);
                f.vy = Math.abs(f.vy);
                f.iy = Math.abs(f.iy) * 0.6;
                hit = true;
            }
            if (hit) {
                f.spinBoost += (rand() - 0.5) * 0.8; // petit sursaut au rebond
                mesh.position.set(f.x + sway, f.y, f.z);
            }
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
        if (running || document.hidden) return;
        running = true;
        last = performance.now();
        renderer.setAnimationLoop(frame);
    }

    function stop() {
        running = false;
        renderer.setAnimationLoop(null);
    }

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
        document.documentElement.classList.remove('fond-3d');
    });

    // Premier rendu (quelques anneaux déjà en route), puis fondu : le canvas
    // apparaît et l'image du héros s'efface.
    for (let i = 0; i < 30; i++) step(0.1);
    renderer.render(scene, camera);
    canvas.classList.add('ready');
    document.documentElement.classList.add('fond-3d');
    start();
}
