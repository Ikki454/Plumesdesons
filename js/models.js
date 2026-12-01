// Modèles 3D « Duvet Sonore » : plume (rachis + vexille), croche, croches
// liées et clef de sol, générés dans Blender par
// tools/blender/modeles-duvet-sonore.py.
//
// Le GLB ne contient que la forme, en entiers compressés (KHR_mesh_quantization) :
// ce petit lecteur en fait des BufferGeometry sans GLTFLoader. Les couleurs
// viennent des jetons :root (brandColors), jamais du fichier.

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, MathUtils, SRGBColorSpace } from './three.js';

// Nom versionné : cache long côté Vercel. Changer le numéro à chaque nouvel export.
const MODELS_URL = new URL('../models/duvet-sonore-v1.glb', import.meta.url);

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ATTRIBUTES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv' };

function readAccessor(json, bin, index) {
    const acc = json.accessors[index];
    const view = json.bufferViews[acc.bufferView];
    const Arr = ARRAYS[acc.componentType];
    const size = SIZES[acc.type];
    const start = bin.byteOffset + (view.byteOffset || 0) + (acc.byteOffset || 0);
    const step = (view.byteStride || size * Arr.BYTES_PER_ELEMENT) / Arr.BYTES_PER_ELEMENT;
    const src = new Arr(bin.buffer, start, step * (acc.count - 1) + size);
    const out = new Arr(acc.count * size);
    for (let i = 0; i < acc.count; i++) {
        for (let k = 0; k < size; k++) out[i * size + k] = src[i * step + k];
    }
    return new BufferAttribute(out, size, Boolean(acc.normalized));
}

// { nomDuMaillage: BufferGeometry }, ou une erreur (le héros garde alors ses plumes dessinées).
export async function loadModels() {
    const res = await fetch(MODELS_URL);
    if (!res.ok) throw new Error(`modèles 3D : HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x46546c67) throw new Error('modèles 3D : fichier GLB invalide');

    let json = null;
    let bin = null;
    for (let offset = 12; offset < buffer.byteLength;) {
        const length = view.getUint32(offset, true);
        const type = view.getUint32(offset + 4, true);
        if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset + 8, length)));
        else if (type === 0x004e4942) bin = new Uint8Array(buffer, offset + 8, length);
        offset += 8 + length;
    }
    if (!json || !bin) throw new Error('modèles 3D : GLB incomplet');

    const geometries = {};
    for (const mesh of json.meshes) {
        const primitive = mesh.primitives[0];
        const geometry = new BufferGeometry();
        for (const [key, name] of Object.entries(ATTRIBUTES)) {
            if (primitive.attributes[key] !== undefined) geometry.setAttribute(name, readAccessor(json, bin, primitive.attributes[key]));
        }
        geometry.setIndex(readAccessor(json, bin, primitive.indices));
        geometry.computeBoundingSphere();
        geometries[mesh.name] = geometry;
    }
    return geometries;
}

// Matcap (éclairage peint sur une sphère) tiré des jetons : volume doux et
// chaud sans lumière dans la scène. Il est multiplié par la couleur de chaque objet.
export function makeMatcap(C) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    const shade = C.boneDeep.clone().lerp(C.inkSoft, 0.38).getStyle();
    const rim = C.boneDeep.clone().lerp(C.inkSoft, 0.2).getStyle();
    g.fillStyle = shade;
    g.fillRect(0, 0, size, size);
    const grd = g.createRadialGradient(size * 0.38, size * 0.3, size * 0.02, size * 0.5, size * 0.5, size * 0.5);
    grd.addColorStop(0, C.cream.getStyle());
    grd.addColorStop(0.45, C.bone.getStyle());
    grd.addColorStop(0.86, shade);
    grd.addColorStop(1, rim);
    g.fillStyle = grd;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    g.fill();
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
}

// Couleurs du vexille : duvet pâle à la base, teinte pleine vers la pointe,
// bouts des barbes éclaircis. UV du modèle : u = position le long de la plume,
// |v| = avancée sur la barbe.
export function colorizeVane(source, main, tint, light) {
    const geometry = source.clone();
    const uv = geometry.getAttribute('uv');
    const colors = new Float32Array(uv.count * 3);
    const c = new Color();
    for (let i = 0; i < uv.count; i++) {
        const k = MathUtils.smoothstep(uv.getX(i), 0.08, 0.45);
        c.copy(tint).lerp(main, k).lerp(light, Math.abs(uv.getY(i)) * 0.3);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    return geometry;
}
