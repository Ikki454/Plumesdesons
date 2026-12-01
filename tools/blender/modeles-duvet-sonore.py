"""Modèles 3D « Duvet Sonore » : plume, croche, croches liées, clef de sol.

Tout est généré par code (rien n'est sculpté à la main), puis écrit dans un
seul fichier GLB compact lu par js/models.js. Le fichier ne contient que la
forme : les couleurs viennent des jetons :root du site, jamais du modèle.
Après une modification, changer le numéro de version du fichier de sortie
(cache long côté Vercel) et le chemin dans js/models.js.

Usage, depuis la racine du projet (Blender 5.2) :
    blender --background --factory-startup --python tools/blender/modeles-duvet-sonore.py -- models/duvet-sonore-v1.glb [apercu.png]

Repères Blender : X vers la droite, Z vers le haut, Y = profondeur (vue de face
depuis -Y). L'export glTF convertit en Y vers le haut.
"""

import json
import math
import random
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = ARGS[0] if ARGS else None
PREVIEW = ARGS[1] if len(ARGS) > 1 else None

DEPTH = Vector((0.0, 1.0, 0.0))


# --------------------------------------------------------------- Outils ----

def catmull(points, per_seg=8, alpha=0.5):
    """Courbe de Catmull-Rom centripète passant par tous les points."""
    pts = [Vector(p) for p in points]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []

    def knot(t, a, b):
        return t + max((b - a).length, 1e-6) ** alpha

    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        t0 = 0.0
        t1 = knot(t0, p0, p1)
        t2 = knot(t1, p1, p2)
        t3 = knot(t2, p2, p3)
        for k in range(per_seg):
            t = t1 + (t2 - t1) * k / per_seg
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(pts[-1].copy())
    return out


def smooth_values(values, per_seg):
    """Interpole des valeurs données par point de contrôle (lissage cosinus)."""
    out = []
    for i in range(len(values) - 1):
        a, b = values[i], values[i + 1]
        for k in range(per_seg):
            s = (1 - math.cos(math.pi * k / per_seg)) / 2
            out.append(a + (b - a) * s)
    out.append(values[-1])
    return out


def xz(points, y=0.0):
    """Points 2D (x, z) vers 3D ; un 3e nombre éventuel donne la profondeur."""
    return [(p[0], p[2] if len(p) > 2 else y, p[1]) for p in points]


def circle(th):
    return math.cos(th), math.sin(th)


def superellipse(n):
    def profile(th):
        c, s = math.cos(th), math.sin(th)
        return math.copysign(abs(c) ** (2 / n), c), math.copysign(abs(s) ** (2 / n), s)
    return profile


class MeshBuilder:
    def __init__(self, with_uv=False):
        self.verts = []
        self.faces = []
        self.uvs = []
        self.with_uv = with_uv

    def vert(self, co, uv=(0.0, 0.0)):
        self.verts.append(Vector(co))
        self.uvs.append(uv)
        return len(self.verts) - 1

    def bridge(self, a, b):
        n = len(a)
        for j in range(n):
            k = (j + 1) % n
            self.faces.append((a[j], a[k], b[k], b[j]))

    def fan(self, ring, pole, reverse=False):
        n = len(ring)
        for j in range(n):
            k = (j + 1) % n
            self.faces.append((ring[k], ring[j], pole) if reverse else (ring[j], ring[k], pole))

    def bounds(self):
        lo = Vector((min(v.x for v in self.verts), min(v.y for v in self.verts), min(v.z for v in self.verts)))
        hi = Vector((max(v.x for v in self.verts), max(v.y for v in self.verts), max(v.z for v in self.verts)))
        return lo, hi

    def to_object(self, name, height=None, frame=None):
        # Centre la forme sur son origine et l'amène à la hauteur voulue.
        # frame = (centre, échelle) imposés, pour les pièces d'un même modèle.
        if frame is None:
            lo, hi = self.bounds()
            frame = ((lo + hi) / 2, height / (hi.z - lo.z) if height else 1.0)
        center, k = frame
        verts = [tuple((v - center) * k) for v in self.verts]

        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], self.faces)
        if self.with_uv:
            layer = me.uv_layers.new(name="UVMap")
            for loop in me.loops:
                layer.data[loop.index].uv = self.uvs[loop.vertex_index]
        me.validate()

        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()

        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def tube(mb, path, radii, segs=12, depth_scale=1.0, profile=circle, caps=(True, True), cap_rings=5):
    """Tube le long d'un chemin, rayon variable, bouts arrondis (ou plats)."""
    n = len(path)
    tangents = [(path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized() for i in range(n)]

    def ring(center, t, r):
        normal = DEPTH.cross(t)
        if normal.length < 1e-6:
            normal = Vector((1.0, 0.0, 0.0))
        normal.normalize()
        binormal = t.cross(normal).normalized()
        out = []
        for j in range(segs):
            cn, cb = profile(2 * math.pi * j / segs)
            out.append(mb.vert(center + normal * cn * r + binormal * cb * r * depth_scale))
        return out

    rings = [ring(path[i], tangents[i], radii[i]) for i in range(n)]

    def cap(end, t, out, r, ring0, rounded):
        # Les anneaux du bout gardent le repère du tube (t) : sinon ils
        # seraient retournés et les faces vrillées.
        if not rounded:
            mb.fan(ring0, mb.vert(end))
            return
        prev = ring0
        for j in range(1, cap_rings):
            phi = j / cap_rings * math.pi / 2
            cur = ring(end + out * math.sin(phi) * r, t, r * math.cos(phi))
            mb.bridge(prev, cur)
            prev = cur
        mb.fan(prev, mb.vert(end + out * r))

    for i in range(n - 1):
        mb.bridge(rings[i], rings[i + 1])
    cap(path[0], tangents[0], -tangents[0], radii[0], rings[0], caps[0])
    cap(path[-1], tangents[-1], tangents[-1], radii[-1], rings[-1], caps[1])


def ellipsoid(mb, center, radii, rot_y=0.0, rings=12, segs=24):
    """Ellipsoïde (rayons x, profondeur, z), incliné dans le plan de face."""
    a, b, c = radii
    rot = Matrix.Rotation(rot_y, 3, "Y")
    center = Vector(center)
    top = mb.vert(center + rot @ Vector((0, 0, c)))
    rows = []
    for i in range(1, rings):
        phi = math.pi * i / rings
        row = []
        for j in range(segs):
            th = 2 * math.pi * j / segs
            p = Vector((a * math.sin(phi) * math.cos(th), b * math.sin(phi) * math.sin(th), c * math.cos(phi)))
            row.append(mb.vert(center + rot @ p))
        rows.append(row)
    bottom = mb.vert(center + rot @ Vector((0, 0, -c)))
    mb.fan(rows[0], top, reverse=True)
    for i in range(len(rows) - 1):
        mb.bridge(rows[i], rows[i + 1])
    mb.fan(rows[-1], bottom)


def polyline(a, b, steps):
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, i / steps) for i in range(steps + 1)]


# -------------------------------------------------------------- Plume ----

def make_feather():
    """Rachis (tube effilé) + vexille fait de barbes en rubans « persiennes »."""
    rnd = random.Random(7)
    spine = catmull(xz([(0.04, -1.0), (0.0, -0.5), (0.02, 0.1), (0.09, 0.62), (0.18, 0.98)]), per_seg=24)
    lengths = [0.0]
    for i in range(1, len(spine)):
        lengths.append(lengths[-1] + (spine[i] - spine[i - 1]).length)
    total = lengths[-1]

    def at(t):
        d = t * total
        for i in range(1, len(spine)):
            if lengths[i] >= d:
                k = (d - lengths[i - 1]) / max(lengths[i] - lengths[i - 1], 1e-9)
                p = spine[i - 1].lerp(spine[i], k)
                tan = (spine[i] - spine[i - 1]).normalized()
                return p, tan
        return spine[-1].copy(), (spine[-1] - spine[-2]).normalized()

    # Rachis : UV u = position le long de la plume, v = 0.
    rachis = MeshBuilder(with_uv=True)
    steps = 32
    path, radii = [], []
    for i in range(steps + 1):
        t = i / steps
        p, _ = at(t)
        path.append(p)
        radii.append(0.0035 + 0.019 * (1 - t) ** 0.8)
    start = len(rachis.verts)
    tube(rachis, path, radii, segs=6, caps=(True, True), cap_rings=2)
    for vi in range(start, len(rachis.verts)):
        z = rachis.verts[vi].z
        rachis.uvs[vi] = (max(0.0, min(1.0, (z + 1.0) / 2.0)), 0.0)

    # Vexille : chaque barbe est un ruban ; UV u = position de la barbe le
    # long du rachis (0 base, 1 pointe), v = côté (signe) x avancée sur la barbe.
    vane = MeshBuilder(with_uv=True)
    barbs, seg = 72, 6
    tilt = 0.5  # inclinaison des rubans : relief de barbes sans se chevaucher à plat
    for i in range(barbs):
        u = i / (barbs - 1)
        t = 0.13 + u * 0.86
        base, tan = at(t)
        for side in (-1, 1):
            down = u < 0.17  # duvet souple près de la base
            taper = math.sin(math.pi * min(0.999, 0.06 + u * 0.97)) ** 0.55
            length = (0.27 if down else 0.43) * (1.0 if side > 0 else 0.78) * taper * (0.9 + rnd.random() * 0.2)
            split = 0.2 if i % 23 == 6 else 0.0  # fentes naturelles
            ang = side * ((1.25 if down else 1.02 - u * 0.32) + split + (rnd.random() - 0.5) * 0.06)
            ca, sa = math.cos(ang), math.sin(ang)
            direction = Vector((tan.x * ca - tan.z * sa, 0.0, tan.x * sa + tan.z * ca))
            curl = 0.15 if down else 0.3 + rnd.random() * 0.08
            width = 0.009 if down else 0.028
            left, right = [], []
            for k in range(seg + 1):
                s = k / seg
                p = base + direction * length * s + tan * length * curl * s * s
                p.y += 0.22 * (length * s) ** 2  # vexille légèrement creusé
                if down:
                    p.x += math.sin(s * 9 + i) * 0.015 * s
                    p.z += math.cos(s * 7 + i * 1.3) * 0.012 * s
                    p.y += math.sin(s * 5 + i * 0.7) * 0.03 * s
                d = (direction + tan * 2 * curl * s).normalized()
                across = tan - d * tan.dot(d)
                across = (across.normalized() * math.cos(tilt) + DEPTH * math.sin(tilt)).normalized()
                w = width * (1.0 - 0.7 * s ** 1.5) / 2
                uv = (u, side * s)
                left.append(vane.vert(p - across * w, uv))
                right.append(vane.vert(p + across * w, uv))
            for k in range(seg):
                vane.faces.append((left[k], right[k], right[k + 1], left[k + 1]))

    # Même centrage et même échelle (2 unités de haut) pour les deux pièces.
    both = MeshBuilder()
    both.verts = rachis.verts + vane.verts
    lo, hi = both.bounds()
    frame = ((lo + hi) / 2, 2.0 / (hi.z - lo.z))
    return [rachis.to_object("plume_rachis", frame=frame), vane.to_object("plume_vexille", frame=frame)]


# -------------------------------------------------------------- Notes ----

HEAD_TILT = -0.42  # tête de note inclinée vers le haut à droite
HEAD = (0.27, 0.14, 0.19)


def make_croche():
    mb = MeshBuilder()
    ellipsoid(mb, (0.0, 0.0, -0.48), HEAD, rot_y=HEAD_TILT, rings=10, segs=20)
    stem_x = 0.225
    tube(mb, polyline((stem_x, 0, -0.42), (stem_x, 0, 0.78), 1), [0.034] * 2, segs=10, caps=(False, True), cap_rings=3)
    flag = catmull(xz([(stem_x + 0.005, 0.77), (0.30, 0.64), (0.44, 0.52), (0.52, 0.36), (0.50, 0.18), (0.43, 0.05)]), per_seg=6)
    radii = smooth_values([0.034, 0.066, 0.062, 0.05, 0.034, 0.018], 6)
    tube(mb, flag, radii, segs=12, depth_scale=0.55, caps=(True, True), cap_rings=3)
    return mb.to_object("croche", height=1.5)


def make_croches_liees():
    mb = MeshBuilder()
    heads = [(-0.33, -0.55), (0.33, -0.40)]
    top = [0.60, 0.75]
    stems = []
    for (hx, hz), tz in zip(heads, top):
        ellipsoid(mb, (hx, 0.0, hz), HEAD, rot_y=HEAD_TILT, rings=10, segs=20)
        sx = hx + 0.225
        stems.append(sx)
        tube(mb, polyline((sx, 0, hz + 0.06), (sx, 0, tz), 1), [0.034] * 2, segs=10, caps=(False, False))
    # Barre (ligature) : rectangle aux angles adoucis, posée sur le haut des hampes.
    a = Vector((stems[0] - 0.02, 0.0, top[0] - 0.05))
    b = Vector((stems[1] + 0.02, 0.0, top[1] - 0.05))
    tube(mb, polyline(a, b, 1), [0.075] * 2, segs=20, depth_scale=0.7, profile=superellipse(5), caps=(True, True), cap_rings=3)
    return mb.to_object("croches_liees", height=1.45)


# --------------------------------------------------------- Clef de sol ----

def make_clef():
    """Clef de sol d'un seul trait : spirale, boucle du haut, hampe, boule."""
    # (x, z, profondeur), rayon. La hampe passe un peu devant la spirale.
    pts = [
        ((0.03, -0.17, 0.0), 0.016),
        ((0.11, -0.13, 0.0), 0.022),
        ((0.135, -0.04, 0.0), 0.028),
        ((0.08, 0.04, 0.0), 0.032),
        ((-0.03, 0.045, 0.0), 0.036),
        ((-0.12, -0.03, 0.0), 0.04),
        ((-0.155, -0.17, 0.0), 0.043),
        ((-0.10, -0.30, 0.0), 0.043),
        ((0.02, -0.37, 0.0), 0.041),
        ((0.17, -0.33, 0.0), 0.039),
        ((0.25, -0.20, 0.0), 0.039),
        ((0.25, -0.04, 0.0), 0.037),
        ((0.17, 0.10, 0.0), 0.035),
        ((0.05, 0.21, 0.01), 0.033),
        ((-0.06, 0.33, 0.01), 0.031),
        ((-0.125, 0.47, 0.0), 0.029),
        ((-0.095, 0.61, 0.0), 0.026),
        ((0.00, 0.73, 0.0), 0.023),
        ((0.075, 0.735, 0.0), 0.021),
        ((0.115, 0.65, 0.0), 0.021),
        ((0.09, 0.53, -0.01), 0.023),
        ((0.03, 0.40, -0.03), 0.026),
        ((0.01, 0.20, -0.04), 0.029),
        ((0.02, -0.05, -0.04), 0.031),
        ((0.04, -0.30, -0.04), 0.031),
        ((0.05, -0.52, -0.02), 0.029),
        ((0.02, -0.63, 0.0), 0.029),
        ((-0.05, -0.67, 0.0), 0.031),
        ((-0.11, -0.62, 0.0), 0.036),
    ]
    per = 6
    path = catmull(xz([p for p, _ in pts]), per_seg=per)
    radii = smooth_values([r for _, r in pts], per)
    mb = MeshBuilder()
    tube(mb, path, radii, segs=10, caps=(True, True), cap_rings=3)
    end = path[-1]
    ellipsoid(mb, (end.x - 0.005, end.y, end.z + 0.02), (0.068, 0.06, 0.068), rings=8, segs=16)
    return mb.to_object("clef_sol", height=1.8)


# ----------------------------------------------------------- Export ----

def write_glb(objects, filepath):
    """GLB compact écrit à la main (KHR_mesh_quantization) : positions en
    entiers 16 bits normalisés (toutes les formes tiennent dans [-1, 1]),
    normales en 8 bits, UV en 16 bits, indices en 16 bits. Environ deux fois
    plus léger que l'export glTF standard en flottants. Un maillage par objet,
    sans matériau ; repère converti en Y vers le haut."""
    chunks, views, accessors, meshes, nodes = [], [], [], [], []
    offset = 0

    def view(data, target, stride=None):
        nonlocal offset
        pad = (-offset) % 4
        if pad:
            chunks.append(b"\0" * pad)
            offset += pad
        v = {"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target}
        if stride:
            v["byteStride"] = stride
        chunks.append(bytes(data))
        offset += len(data)
        views.append(v)
        return len(views) - 1

    def accessor(view_index, component, count, kind, normalized=False, bounds=None):
        a = {"bufferView": view_index, "componentType": component, "count": count, "type": kind}
        if normalized:
            a["normalized"] = True
        if bounds:
            a["min"], a["max"] = bounds
        accessors.append(a)
        return len(accessors) - 1

    def q(x, m):
        return max(-m, min(m, round(x * m)))

    for ob in objects:
        me = ob.data
        me.calc_loop_triangles()
        uv_layer = me.uv_layers.active
        vertex_uv = {}
        if uv_layer:
            for loop in me.loops:
                vertex_uv[loop.vertex_index] = uv_layer.data[loop.index].uv
        pos, nor, uvs = bytearray(), bytearray(), bytearray()
        lo, hi = [32767] * 3, [-32767] * 3
        for v in me.vertices:
            co = (v.co.x, v.co.z, -v.co.y)
            if max(abs(c) for c in co) > 1.0:
                raise ValueError("{} sort de [-1, 1] : {}".format(ob.name, co))
            p = [q(c, 32767) for c in co]
            lo = [min(a, b) for a, b in zip(lo, p)]
            hi = [max(a, b) for a, b in zip(hi, p)]
            pos += struct.pack("<4h", *p, 0)
            n = v.normal
            nor += struct.pack("<4b", q(n.x, 127), q(n.z, 127), q(-n.y, 127), 0)
            if uv_layer:
                u, w = vertex_uv[v.index]
                uvs += struct.pack("<2h", q(u, 32767), q(w, 32767))
        idx = bytearray()
        for tri in me.loop_triangles:
            idx += struct.pack("<3H", *tri.vertices)

        count = len(me.vertices)
        attributes = {
            "POSITION": accessor(view(pos, 34962, 8), 5122, count, "VEC3", True, (lo, hi)),
            "NORMAL": accessor(view(nor, 34962, 4), 5120, count, "VEC3", True),
        }
        if uv_layer:
            attributes["TEXCOORD_0"] = accessor(view(uvs, 34962, 4), 5122, count, "VEC2", True)
        indices = accessor(view(idx, 34963), 5123, len(me.loop_triangles) * 3, "SCALAR")
        meshes.append({"name": ob.name, "primitives": [{"attributes": attributes, "indices": indices}]})
        nodes.append({"name": ob.name, "mesh": len(meshes) - 1})

    gltf = {
        "asset": {"version": "2.0", "generator": "tools/blender/modeles-duvet-sonore.py"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": offset}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    js += b" " * ((-len(js)) % 4)
    binary = b"".join(chunks)
    binary += b"\0" * ((-len(binary)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(filepath, "wb") as f:
        f.write(struct.pack("<3I", 0x46546C67, 2, total))
        f.write(struct.pack("<2I", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<2I", len(binary), 0x004E4942))
        f.write(binary)
    return total


# ------------------------------------------------------------ Scène ----

def reset_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def render_preview(objects, filepath):
    """Aperçu Workbench (sans incidence sur l'export)."""
    scene = bpy.context.scene
    hexes = {
        "plume_rachis": "2E2822", "plume_vexille": "CE8874", "croche": "8CA37E",
        "croches_liees": "D3A24E", "clef_sol": "B06B57",
    }

    def lin(h):
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

    layout = {"plume_rachis": -2.5, "plume_vexille": -2.5, "croche": -0.95, "croches_liees": 0.45, "clef_sol": 2.0}
    for ob in objects:
        ob.location.x = layout[ob.name]
        ob.color = (*lin(hexes[ob.name]), 1.0)

    cam_data = bpy.data.cameras.new("apercu")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 6.6
    cam = bpy.data.objects.new("apercu", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (-0.2, -10, 0)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    scene.camera = cam

    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "OBJECT"
    scene.display.shading.show_specular_highlight = True
    if scene.world is None:
        scene.world = bpy.data.worlds.new("fond")
    scene.world.color = lin("F7F1E4")
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 560
    scene.render.film_transparent = False
    scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam, do_unlink=True)
    for ob in objects:
        ob.location.x = 0.0


def main():
    reset_scene()
    objects = make_feather() + [make_croche(), make_croches_liees(), make_clef()]
    stats = {ob.name: (len(ob.data.vertices), len(ob.data.polygons)) for ob in objects}
    print("STATS", stats)

    if PREVIEW:
        render_preview(objects, PREVIEW)

    if OUT:
        size = write_glb(objects, OUT)
        print("EXPORT", OUT, size, "octets")


main()
