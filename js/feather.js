// Outils partagés de la 3D « Duvet Sonore » : couleurs de marque, aléa
// reproductible et plume procédurale (rachis + barbes en traits fins).

import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Vector3 } from './three.js';

// Aléa déterministe : mêmes formes à chaque visite, mais aucune barbe identique.
export function seeded(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Jetons :root de styles.css, pour ne jamais coder une couleur en dur.
export function brandColors() {
    const css = getComputedStyle(document.documentElement);
    const c = (name) => new Color(css.getPropertyValue(name).trim());
    return {
        bone: c('--bone'),
        boneDeep: c('--bone-deep'),
        cream: c('--cream-card'),
        ink: c('--ink'),
        inkSoft: c('--ink-soft'),
        rose: c('--rose'),
        roseDeep: c('--rose-deep'),
        roseTint: c('--rose-tint'),
        moss: c('--moss'),
        mossDeep: c('--moss-deep'),
        mossTint: c('--moss-tint'),
        ochre: c('--ochre'),
        ochreDeep: c('--ochre-deep'),
        ochreTint: c('--ochre-tint'),
    };
}

// Plume de 2 unités de haut (y de -1 à 1), à dessiner en LineSegments
// avec vertexColors. La couleur n'annote que de rares barbes (rose, ocre, mousse).
export function makeFeatherGeometry(rand, C, { barbs = 64, seg = 8 } = {}) {
    const spine = new CatmullRomCurve3([
        new Vector3(0.04, -1.0, 0),
        new Vector3(0.0, -0.5, 0.02),
        new Vector3(0.02, 0.1, 0),
        new Vector3(0.09, 0.62, -0.02),
        new Vector3(0.18, 0.98, 0),
    ]);

    const pos = [];
    const col = [];
    const push = (p, c) => {
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
    };

    // Rachis
    const sp = spine.getPoints(40);
    for (let i = 0; i < sp.length - 1; i++) {
        push(sp[i], C.ink);
        push(sp[i + 1], C.ink);
    }

    const accents = [C.rose, C.ochre, C.moss];
    let accentIndex = Math.floor(rand() * accents.length);
    const down = C.inkSoft.clone().lerp(C.roseTint, 0.5);

    for (let i = 0; i < barbs; i++) {
        const u = i / (barbs - 1); // 0 = base, 1 = pointe
        const t = 0.13 + u * 0.86;
        const base = spine.getPointAt(t);
        const tan = spine.getTangentAt(t);

        for (const side of [-1, 1]) {
            const isDown = u < 0.17; // duvet souple près de la base
            const taper = Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.06 + u * 0.97)), 0.55);
            const len = (isDown ? 0.27 : 0.43) * (side > 0 ? 1 : 0.78) * taper * (0.9 + rand() * 0.2);
            const split = i % 23 === 6 ? 0.2 : 0; // fentes naturelles du vexille
            const ang = side * ((isDown ? 1.25 : 1.02 - u * 0.32) + split + (rand() - 0.5) * 0.06);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const dx = tan.x * ca - tan.y * sa;
            const dy = tan.x * sa + tan.y * ca;
            const curl = isDown ? 0.15 : 0.3 + rand() * 0.08;

            let baseColor = isDown ? down : C.ink;
            let accent = false;
            if (!isDown && side > 0 && i % 13 === 4) {
                baseColor = accents[accentIndex++ % accents.length];
                accent = true;
            }

            let prev = null;
            for (let k = 0; k <= seg; k++) {
                const s = k / seg;
                const p = new Vector3(
                    base.x + dx * len * s + tan.x * len * curl * s * s,
                    base.y + dy * len * s + tan.y * len * curl * s * s,
                    base.z
                );
                if (isDown) {
                    p.x += Math.sin(s * 9 + i) * 0.015 * s;
                    p.y += Math.cos(s * 7 + i * 1.3) * 0.012 * s;
                    p.z += Math.sin(s * 5 + i * 0.7) * 0.03 * s;
                }
                const c = baseColor.clone().lerp(C.bone, accent ? s * 0.2 : 0.1 + s * 0.5);
                if (prev) {
                    push(prev.p, prev.c);
                    push(p, c);
                }
                prev = { p, c };
            }
        }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
    geometry.computeBoundingSphere();
    return geometry;
}
