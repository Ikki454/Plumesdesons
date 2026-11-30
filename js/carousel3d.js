// Carrousels 3D interactifs (three.js) : « Nous découvrir », « Nos
// représentations musicales » et « Représentations à venir ».
//
// Amélioration progressive : le contenu reste du HTML normal (lu par les
// robots, les lecteurs d'écran et les visiteurs sans WebGL). Ce module ajoute
// au-dessus une scène où chaque diapositive devient une carte en 3D, rangées
// en éventail. Sous la scène, seule la diapositive active reste affichée.
//
// Balisage attendu (voir index.html et script.js) :
//   <div class="c3d" data-c3d data-c3d-label="…">
//     <div class="c3d_mount" hidden></div>          ← la scène est insérée ici
//     … éléments [data-c3d-slide] avec data-c3d-image / -title / -kicker /
//       -meta / -big / -emblem / -accent / -href
//   </div>
// script.js envoie l'événement "c3d:update" quand il remplace les diapositives.
//
// Interactions : glisser (souris ou doigt), boutons, flèches du clavier,
// défilement horizontal du pavé tactile, clic sur une carte (centre la carte,
// ou ouvre sa page si elle est déjà au centre). Survol : la carte suit le pointeur.

import {
    WebGLRenderer, Scene, PerspectiveCamera, PlaneGeometry, MeshBasicMaterial, Mesh,
    CanvasTexture, SRGBColorSpace, Raycaster, Vector2, MathUtils,
} from './three.js';

const TEX_W = 600;
const TEX_H = 740;
const PAD = 30; // marge du canvas pour l'ombre portée
const CARD_H = 2;
const PLANE_W = (CARD_H * (TEX_W + PAD * 2)) / TEX_H;
const PLANE_H = (CARD_H * (TEX_H + PAD * 2)) / TEX_H;
const ACCENT_ORDER = ['rose', 'ochre', 'moss'];

export function initCarousels(root = document) {
    root.querySelectorAll('[data-c3d]').forEach((el) => {
        if (!el.c3d) el.c3d = new Carousel3D(el);
    });
}

// ------------------------------------------------------------ Couleurs ----
function readTokens() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    return {
        bone: v('--bone'),
        cream: v('--cream-card'),
        ink: v('--ink'),
        inkSoft: v('--ink-soft'),
        rose: { base: v('--rose'), tint: v('--rose-tint'), deep: v('--rose-deep') },
        ochre: { base: v('--ochre'), tint: v('--ochre-tint'), deep: v('--ochre-deep') },
        moss: { base: v('--moss'), tint: v('--moss-tint'), deep: v('--moss-deep') },
    };
}

// --------------------------------------------------- Dessin des cartes ----
let fontsPromise = null;
function fontsReady() {
    if (!fontsPromise) {
        const wanted = Promise.all([
            document.fonts.load('400 60px "Instrument Serif"'),
            document.fonts.load('700 24px Nunito'),
            document.fonts.load('600 26px Nunito'),
        ]).catch(() => {});
        fontsPromise = Promise.race([wanted, new Promise((r) => setTimeout(r, 2500))]);
    }
    return fontsPromise;
}

function loadImage(src) {
    return new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        const url = new URL(src, document.baseURI);
        if (url.origin !== location.origin) img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        const timer = setTimeout(() => resolve(null), 10000);
        img.onload = () => { clearTimeout(timer); resolve(img); };
        img.onerror = () => { clearTimeout(timer); resolve(null); };
        img.src = url.href;
    });
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (img.naturalWidth - sw) / 2;
    const sy = (img.naturalHeight - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean);
    let line = '';
    let lines = 0;
    for (let i = 0; i < words.length; i++) {
        const test = line ? `${line} ${words[i]}` : words[i];
        if (ctx.measureText(test).width > maxWidth && line) {
            if (lines === maxLines - 1) {
                let cut = line;
                while (cut && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
                ctx.fillText(`${cut}…`, x, y);
                return y + lineHeight;
            }
            ctx.fillText(line, x, y);
            y += lineHeight;
            lines++;
            line = words[i];
        } else {
            line = test;
        }
    }
    if (line) {
        ctx.fillText(line, x, y);
        y += lineHeight;
    }
    return y;
}

// Anneaux sonores (motif de la planche « Duvet Sonore »).
function drawRings(ctx, cx, cy, color, count = 9) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 1; i <= count; i++) {
        ctx.globalAlpha = 0.55 * (1 - i / (count + 1));
        ctx.beginPath();
        ctx.arc(cx, cy, i * 34, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}

// Emblèmes dessinés pour les diapositives sans photo (pas d'image inventée).
function drawEmblem(ctx, kind, accent, w, h) {
    ctx.save();
    ctx.lineCap = 'round';
    if (kind === 'voice') {
        // La voix : des ondes qui partent d'une source.
        const cx = w * 0.3;
        const cy = h * 0.52;
        ctx.fillStyle = accent.deep;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 1; i <= 7; i++) {
            ctx.strokeStyle = i % 3 === 0 ? accent.deep : accent.base;
            ctx.globalAlpha = 1 - i * 0.1;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, 26 + i * 30, -0.75, 0.75);
            ctx.stroke();
        }
    } else if (kind === 'strings') {
        // Les cordes : l'une vibre.
        const top = h * 0.12;
        const bottom = h * 0.9;
        for (let i = 0; i < 6; i++) {
            const x = w * 0.22 + i * w * 0.112;
            ctx.strokeStyle = i === 3 ? accent.deep : accent.base;
            ctx.lineWidth = i === 3 ? 3 : 2;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            if (i === 3) {
                for (let y = top; y <= bottom; y += 4) {
                    const t = (y - top) / (bottom - top);
                    const dx = Math.sin(t * Math.PI * 9) * 9 * Math.sin(t * Math.PI);
                    if (y === top) ctx.moveTo(x + dx, y);
                    else ctx.lineTo(x + dx, y);
                }
            } else {
                ctx.moveTo(x, top);
                ctx.lineTo(x, bottom);
            }
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = accent.deep;
            ctx.beginPath();
            ctx.arc(x, top - 14, 7, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

async function drawCard(data, T) {
    const canvas = document.createElement('canvas');
    canvas.width = TEX_W + PAD * 2;
    canvas.height = TEX_H + PAD * 2;
    const ctx = canvas.getContext('2d');
    const accent = T[data.accent] || T.rose;
    const radius = 34;
    const topH = Math.round(TEX_H * 0.6);
    const img = data.image ? await loadImage(data.image) : null;

    // Carte + ombre chaude
    ctx.save();
    ctx.shadowColor = 'rgba(43, 36, 26, 0.26)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = T.cream;
    roundRect(ctx, PAD, PAD, TEX_W, TEX_H, radius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, PAD, PAD, TEX_W, TEX_H, radius);
    ctx.clip();
    ctx.translate(PAD, PAD);

    // Haut de carte : photo, ou fond teinté avec date / emblème / anneaux.
    if (img) {
        drawCover(ctx, img, 0, 0, TEX_W, topH);
    } else {
        ctx.fillStyle = accent.tint;
        ctx.fillRect(0, 0, TEX_W, topH);
        drawRings(ctx, TEX_W * 0.82, topH * 0.2, accent.base);
        if (data.emblem) drawEmblem(ctx, data.emblem, accent, TEX_W, topH);
        if (data.big) {
            ctx.fillStyle = accent.deep;
            ctx.font = '400 150px "Instrument Serif", Georgia, serif';
            ctx.textBaseline = 'alphabetic';
            wrapText(ctx, data.big, 44, topH - 70, TEX_W - 88, 140, 2);
        }
    }
    ctx.fillStyle = accent.base;
    ctx.fillRect(0, topH, TEX_W, 8);

    // Bas de carte : surtitre, titre, ligne d'info.
    let y = topH + 58;
    if (data.kicker) {
        ctx.fillStyle = accent.deep;
        ctx.font = '700 22px Nunito, sans-serif';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
        y = wrapText(ctx, data.kicker.toUpperCase(), 44, y, TEX_W - 88, 28, 2) - 4;
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    ctx.fillStyle = T.ink;
    ctx.font = '400 58px "Instrument Serif", Georgia, serif';
    y = wrapText(ctx, data.title, 44, y + 52, TEX_W - 88, 58, 2);
    if (data.meta) {
        ctx.fillStyle = T.inkSoft;
        ctx.font = '600 26px Nunito, sans-serif';
        wrapText(ctx, data.meta, 44, TEX_H - 44, TEX_W - 160, 30, 1);
    }
    if (data.href) {
        // Pastille « ouvrir » en bas à droite.
        ctx.fillStyle = accent.deep;
        ctx.beginPath();
        ctx.arc(TEX_W - 66, TEX_H - 54, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = T.cream;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(TEX_W - 77, TEX_H - 54);
        ctx.lineTo(TEX_W - 55, TEX_H - 54);
        ctx.moveTo(TEX_W - 64, TEX_H - 63);
        ctx.lineTo(TEX_W - 55, TEX_H - 54);
        ctx.lineTo(TEX_W - 64, TEX_H - 45);
        ctx.stroke();
    }
    ctx.restore();

    // Filet fin, comme une planche de naturaliste.
    ctx.strokeStyle = 'rgba(46, 40, 34, 0.16)';
    ctx.lineWidth = 2;
    roundRect(ctx, PAD + 1, PAD + 1, TEX_W - 2, TEX_H - 2, radius);
    ctx.stroke();
    return canvas;
}

function readSlide(slide, i) {
    const d = slide.dataset;
    const heading = slide.querySelector('h3');
    return {
        image: d.c3dImage || '',
        title: d.c3dTitle || (heading ? heading.textContent.trim() : ''),
        kicker: d.c3dKicker || '',
        meta: d.c3dMeta || '',
        big: d.c3dBig || '',
        emblem: d.c3dEmblem || '',
        accent: d.c3dAccent || ACCENT_ORDER[i % ACCENT_ORDER.length],
        href: d.c3dHref || '',
    };
}

// ------------------------------------------------------------ Carrousel ----
class Carousel3D {
    constructor(root) {
        this.root = root;
        this.mount = root.querySelector('.c3d_mount');
        if (!this.mount) return;
        this.T = readTokens();
        this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.cards = [];
        this.slides = [];
        this.index = 0;
        this.pos = 0;
        this.target = 0;
        this.time = 0;
        this.spread = 1.6;
        this.visible = false;
        this.running = false;
        this.enabled = false;
        this.drag = null;
        this.wheel = 0;
        this.version = 0;
        this.hover = new Vector2();
        this.hoverSmooth = new Vector2();
        this.hovering = false;

        this.buildDom();
        this.buildScene();
        this.bind();
        root.addEventListener('c3d:update', () => this.refresh());
        this.refresh();
    }

    buildDom() {
        const label = this.root.dataset.c3dLabel || 'Carrousel';
        this.stage = document.createElement('div');
        this.stage.className = 'c3d_stage';
        this.stage.tabIndex = 0;
        this.stage.setAttribute('role', 'group');
        this.stage.setAttribute('aria-roledescription', 'carrousel');
        this.stage.setAttribute('aria-label', `${label} : glisser, ou flèches gauche et droite`);
        this.canvas = document.createElement('canvas');
        this.canvas.setAttribute('aria-hidden', 'true');
        this.stage.append(this.canvas);

        this.controls = document.createElement('div');
        this.controls.className = 'c3d_controls';
        const button = (text, aria) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'c3d_btn';
            b.textContent = text;
            b.setAttribute('aria-label', aria);
            return b;
        };
        this.prevBtn = button('‹', 'Précédent');
        this.nextBtn = button('›', 'Suivant');
        this.status = document.createElement('p');
        this.status.className = 'c3d_status';
        this.status.setAttribute('aria-live', 'polite');
        this.controls.append(this.prevBtn, this.status, this.nextBtn);
        this.mount.append(this.stage, this.controls);
    }

    buildScene() {
        this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x000000, 0);
        this.scene = new Scene();
        this.camera = new PerspectiveCamera(30, 2, 0.1, 50);
        this.camera.position.set(0, 0, 7);
        this.raycaster = new Raycaster();
        this.geometry = new PlaneGeometry(PLANE_W, PLANE_H);
        this.canvas.addEventListener('webglcontextlost', () => this.disable());
    }

    bind() {
        const st = this.stage;
        const ndc = (e) => {
            const r = this.canvas.getBoundingClientRect();
            return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
        };

        st.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || !this.enabled) return;
            this.drag = {
                id: e.pointerId, x: e.clientX, pos: this.pos,
                lastX: e.clientX, lastT: performance.now(), v: 0, moved: false,
            };
            this.start();
        });

        st.addEventListener('pointermove', (e) => {
            this.hover.copy(ndc(e));
            this.hovering = e.pointerType === 'mouse';
            if (this.hovering && !this.drag) st.classList.toggle('over-card', this.pick(this.hover) !== -1);
            if (this.hovering) this.start();

            const d = this.drag;
            if (!d || d.id !== e.pointerId) return;
            const dx = e.clientX - d.x;
            if (!d.moved && Math.abs(dx) > 6) {
                d.moved = true;
                st.setPointerCapture(e.pointerId);
                st.classList.add('dragging');
            }
            if (!d.moved) return;
            const perItem = this.canvas.clientWidth * 0.3;
            const max = this.cards.length - 1;
            let p = d.pos - dx / perItem;
            if (p < 0) p *= 0.3; // élastique aux extrémités
            else if (p > max) p = max + (p - max) * 0.3;
            this.pos = p;
            const now = performance.now();
            d.v = (-(e.clientX - d.lastX) / perItem) / Math.max(0.016, (now - d.lastT) / 1000);
            d.lastX = e.clientX;
            d.lastT = now;
        });

        const end = (e) => {
            const d = this.drag;
            if (!d || d.id !== e.pointerId) return;
            this.drag = null;
            st.classList.remove('dragging');
            if (d.moved) {
                this.goTo(Math.round(this.pos + MathUtils.clamp(d.v * 0.15, -1.2, 1.2)));
            } else if (e.type === 'pointerup') {
                const hit = this.pick(ndc(e));
                if (hit === -1) return;
                if (hit !== this.index) this.goTo(hit);
                else this.open(hit);
            }
        };
        st.addEventListener('pointerup', end);
        st.addEventListener('pointercancel', end);
        st.addEventListener('pointerleave', () => {
            this.hovering = false;
            st.classList.remove('over-card');
        });

        st.addEventListener('keydown', (e) => {
            if (!this.enabled) return;
            const keys = {
                ArrowLeft: () => this.goTo(this.index - 1),
                ArrowRight: () => this.goTo(this.index + 1),
                Home: () => this.goTo(0),
                End: () => this.goTo(this.cards.length - 1),
                Enter: () => this.open(this.index),
            };
            if (keys[e.key]) {
                e.preventDefault();
                keys[e.key]();
            }
        });

        // Pavé tactile : seulement le geste horizontal (le défilement vertical reste libre).
        st.addEventListener('wheel', (e) => {
            if (!this.enabled || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            e.preventDefault();
            this.wheel += e.deltaX;
            if (Math.abs(this.wheel) > 70) {
                this.goTo(this.index + Math.sign(this.wheel));
                this.wheel = 0;
            }
        }, { passive: false });

        this.prevBtn.addEventListener('click', () => this.goTo(this.index - 1));
        this.nextBtn.addEventListener('click', () => this.goTo(this.index + 1));

        new IntersectionObserver((entries) => {
            this.visible = entries[0].isIntersecting;
            if (this.visible) this.start();
            else this.stop();
        }).observe(this.stage);

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.stop();
            else this.start();
        });

        new ResizeObserver(() => this.resize()).observe(this.stage);
    }

    async refresh() {
        const version = ++this.version;
        const slides = [...this.root.querySelectorAll('[data-c3d-slide]')];
        this.clearCards();
        this.slides = slides;
        if (slides.length < 2) {
            this.disable();
            return;
        }
        await fontsReady();
        const canvases = await Promise.all(slides.map((s, i) => drawCard(readSlide(s, i), this.T)));
        if (version !== this.version) return; // une mise à jour plus récente a pris le relais

        const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
        canvases.forEach((cv, i) => {
            const texture = new CanvasTexture(cv);
            texture.colorSpace = SRGBColorSpace;
            texture.anisotropy = Math.min(8, maxAniso);
            const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
            const mesh = new Mesh(this.geometry, material);
            mesh.userData.index = i;
            this.scene.add(mesh);
            this.cards.push(mesh);
        });

        this.index = Math.min(this.index, slides.length - 1);
        this.pos = this.target = this.index;
        this.enable();
        this.updateDom();
        this.resize();
        this.stage.classList.add('ready');
        this.start();
    }

    clearCards() {
        for (const mesh of this.cards) {
            this.scene.remove(mesh);
            mesh.material.map.dispose();
            mesh.material.dispose();
        }
        this.cards = [];
    }

    enable() {
        this.enabled = true;
        this.root.classList.add('is-3d');
        this.mount.hidden = false;
    }

    disable() {
        this.enabled = false;
        this.stop();
        this.root.classList.remove('is-3d');
        this.mount.hidden = true;
        for (const s of this.slides) {
            s.classList.remove('is-active');
            s.removeAttribute('aria-hidden');
            s.removeAttribute('role');
            s.removeAttribute('aria-roledescription');
            s.removeAttribute('aria-label');
            s.inert = false;
        }
    }

    updateDom() {
        const n = this.slides.length;
        this.slides.forEach((s, i) => {
            const on = i === this.index;
            s.classList.toggle('is-active', on);
            s.setAttribute('aria-hidden', String(!on));
            s.setAttribute('role', 'group');
            s.setAttribute('aria-roledescription', 'diapositive');
            s.setAttribute('aria-label', `${i + 1} sur ${n}`);
            s.inert = !on;
        });
        this.status.textContent = `${this.index + 1} / ${n}`;
        this.prevBtn.disabled = this.index === 0;
        this.nextBtn.disabled = this.index === n - 1;
    }

    goTo(i) {
        if (!this.enabled) return;
        const next = MathUtils.clamp(i, 0, this.cards.length - 1);
        this.target = next;
        if (next !== this.index) {
            this.index = next;
            this.updateDom();
        }
        this.start();
    }

    open(i) {
        const href = this.slides[i] && this.slides[i].dataset.c3dHref;
        if (href) window.location.href = href;
    }

    pick(point) {
        if (!this.cards.length) return -1;
        this.raycaster.setFromCamera(point, this.camera);
        const hits = this.raycaster.intersectObjects(this.cards, false);
        if (!hits.length) return -1;
        // La carte la plus en avant (ordre de rendu) gagne.
        hits.sort((a, b) => b.object.renderOrder - a.object.renderOrder);
        return hits[0].object.userData.index;
    }

    resize() {
        const w = this.stage.clientWidth;
        const h = this.stage.clientHeight;
        if (!w || !h) return;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        const tan = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
        const fitH = (PLANE_H * 1.08) / 2 / tan;
        const fitW = (PLANE_W * 1.25) / 2 / (tan * this.camera.aspect);
        this.camera.position.z = Math.max(fitH, fitW);
        this.camera.updateProjectionMatrix();
        const visibleW = 2 * this.camera.position.z * tan * this.camera.aspect;
        this.spread = MathUtils.clamp(visibleW * 0.27, 1.15, 1.9);
        this.render();
    }

    layout() {
        const hx = this.hoverSmooth.x;
        const hy = this.hoverSmooth.y;
        this.cards.forEach((mesh, i) => {
            const d = i - this.pos;
            const ad = Math.abs(d);
            const s = Math.sign(d);
            const x = s * (ad < 1 ? ad * this.spread : this.spread + (ad - 1) * this.spread * 0.55);
            const float = this.reduce ? 0 : Math.sin(this.time * 0.8 + i * 1.7) * 0.035;
            mesh.position.set(x, float, -Math.min(ad, 3) * 0.9);
            const focus = Math.max(0, 1 - ad);
            mesh.rotation.set(-hy * 0.16 * focus, -s * Math.min(ad, 1) * 0.62 + hx * 0.22 * focus, 0);
            mesh.scale.setScalar(1 - Math.min(ad, 3) * 0.08);
            mesh.material.opacity = MathUtils.clamp(1.2 - ad * 0.36, 0, 1);
            mesh.renderOrder = 1000 - Math.round(ad * 100);
            mesh.visible = mesh.material.opacity > 0.01;
        });
    }

    render() {
        this.layout();
        this.renderer.render(this.scene, this.camera);
    }

    frame(now) {
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.time += dt;
        if (!this.drag) {
            const k = this.reduce ? 1 : 1 - Math.exp(-dt * 7);
            this.pos += (this.target - this.pos) * k;
            if (Math.abs(this.target - this.pos) < 0.0005) this.pos = this.target;
        }
        const aim = this.hovering && !this.drag ? this.hover : new Vector2();
        this.hoverSmooth.lerp(aim, this.reduce ? 1 : 1 - Math.exp(-dt * 6));
        this.render();

        // Mouvement réduit : pas d'animation continue, on s'arrête une fois posé.
        const settled = !this.drag && this.pos === this.target && !this.hovering;
        if (this.reduce && settled) this.stop();
    }

    start() {
        if (this.running || !this.enabled || !this.visible || document.hidden) return;
        this.running = true;
        this.last = performance.now();
        this.renderer.setAnimationLoop((t) => this.frame(t));
    }

    stop() {
        this.running = false;
        this.renderer.setAnimationLoop(null);
    }
}
