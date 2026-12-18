"""Build an original seated horror creature as one smooth SDF body + eyes + teeth.
Units: meters. Y up, creature faces +Z. Origin = seat surface under the pelvis.
Output: monster.glb with vertex colors (COLOR_0), smooth normals, ~40k tris body.
"""
import numpy as np
from skimage.measure import marching_cubes
import trimesh, fast_simplification

rng = np.random.default_rng(7)
f32 = np.float32

# ---------------- SDF helpers ----------------
def smin(a, b, k):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * k * 0.25

def smax(a, b, k):
    return -smin(-a, -b, k)

def capsule(P, a, b, ra, rb):
    a = np.asarray(a, f32); b = np.asarray(b, f32)
    ba = b - a
    pa = P - a
    t = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    d = np.linalg.norm(pa - t[:, None] * ba, axis=1)
    return d - (ra + (rb - ra) * t)

def ellipsoid(P, c, r):
    q = (P - np.asarray(c, f32)) / np.asarray(r, f32)
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / np.asarray(r, f32), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)

def sphere(P, c, r):
    return np.linalg.norm(P - np.asarray(c, f32), axis=1) - r

def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    x, y, z = axis
    return np.array([[c+x*x*(1-c), x*y*(1-c)-z*s, x*z*(1-c)+y*s],
                     [y*x*(1-c)+z*s, c+y*y*(1-c), y*z*(1-c)-x*s],
                     [z*x*(1-c)-y*s, z*y*(1-c)+x*s, c+z*z*(1-c)]], f32)

# Sum-of-sines noise (cheap, smooth)
def make_noise(n, fmin, fmax):
    dirs = rng.normal(size=(n, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    freqs = np.exp(rng.uniform(np.log(fmin), np.log(fmax), n))
    k = (dirs * freqs[:, None]).astype(f32)
    ph = rng.uniform(0, 2*np.pi, n).astype(f32)
    amp = (1.0 / np.sqrt(freqs)).astype(f32); amp /= amp.sum()
    return lambda P: np.sin(P @ k.T + ph) @ amp
wrinkle_fine = make_noise(24, 90, 220)
wrinkle_big = make_noise(16, 18, 45)
mottle = make_noise(20, 8, 40)

# ---------------- Pose ----------------
HEAD_C = np.array([0.03, 0.86, 0.30], f32)
HEAD_R = rot((0, 0, 1), -24) @ rot((1, 0, 0), 12)   # sideways tilt + slight nod
HEAD_RI = HEAD_R.T
HEAD_AX = np.array([0.105, 0.145, 0.118], f32)       # elongated oval skull

def to_head(P):
    return (P - HEAD_C) @ HEAD_R  # world -> head local (rows · R == R^T applied)

def head_to_world(q):
    return q @ HEAD_RI + HEAD_C

def grin_center(u):   # mouth curve in head-local (u across, returns v)
    return -0.062 + 3.2 * u * u
MOUTH_HALF_W = 0.098

spine = [(0, 0.10, -0.03), (0, 0.28, -0.05), (0, 0.46, -0.01), (0, 0.60, 0.07), (0.01, 0.70, 0.17), (0.02, 0.76, 0.23)]
spine_r = [0.085, 0.075, 0.095, 0.10, 0.06, 0.035]

def limbs(s):
    sh = (0.14*s, 0.665, 0.10)
    el = (0.25*s, 0.39, 0.20)
    wr = (0.165*s, 0.215, 0.405)
    hip = (0.095*s, 0.07, 0.03)
    kn = (0.125*s, 0.13, 0.43)
    an = (0.115*s, -0.36, 0.47)
    ft = (0.12*s, -0.44, 0.58)
    return sh, el, wr, hip, kn, an, ft

def body_sdf(P):
    d = np.full(len(P), 10.0, f32)
    # pelvis + spine chain
    d = smin(d, ellipsoid(P, (0, 0.09, 0.0), (0.12, 0.085, 0.10)), 0.04)
    for i in range(len(spine)-1):
        d = smin(d, capsule(P, spine[i], spine[i+1], spine_r[i], spine_r[i+1]), 0.05)
    # ribcage (flattened, leaning forward) + collarbones
    d = smin(d, ellipsoid(P, (0, 0.54, 0.05), (0.125, 0.15, 0.10)), 0.05)
    for s in (-1, 1):
        d = smin(d, capsule(P, (0.0, 0.66, 0.15), (0.13*s, 0.675, 0.10), 0.016, 0.02), 0.02)
        # shoulder blades
        d = smin(d, ellipsoid(P, (0.07*s, 0.60, -0.035), (0.05, 0.065, 0.02)), 0.025)
    # skinny belly pinch
    d = smax(d, -ellipsoid(P, (0, 0.34, 0.14), (0.09, 0.06, 0.05)), 0.03)
    # neck to head
    d = smin(d, capsule(P, spine[-1], HEAD_C + np.array([0, -0.07, -0.02], f32), 0.032, 0.04), 0.04)
    # limbs
    for s in (-1, 1):
        sh, el, wr, hip, kn, an, ft = limbs(s)
        d = smin(d, sphere(P, sh, 0.038), 0.03)
        d = smin(d, capsule(P, sh, el, 0.034, 0.024), 0.025)
        d = smin(d, sphere(P, el, 0.03), 0.015)              # bony elbow
        d = smin(d, capsule(P, el, wr, 0.024, 0.017), 0.02)
        d = smin(d, capsule(P, hip, kn, 0.062, 0.04), 0.04)
        d = smin(d, sphere(P, kn, 0.047), 0.02)              # bony knee
        d = smin(d, capsule(P, kn, an, 0.038, 0.022), 0.025)
        d = smin(d, capsule(P, an, ft, 0.03, 0.022), 0.02)
        # hand draped over knee + long fingers curling down over the kneecap
        palm = np.array(wr, f32) + np.array([-0.01*s, -0.01, 0.06], f32)
        d = smin(d, capsule(P, wr, palm, 0.02, 0.022), 0.015)
        for j, off in enumerate((-0.018, -0.006, 0.006, 0.018)):
            base = palm + np.array([off*s*1.4, 0.0, 0.015], f32)
            mid = base + np.array([off*s*0.6, -0.02, 0.055], f32)
            tip = mid + np.array([off*s*0.3, -0.075, 0.03], f32)
            claw = tip + np.array([0, -0.025, -0.006], f32)
            d = smin(d, capsule(P, base, mid, 0.0085, 0.0075), 0.006)
            d = smin(d, capsule(P, mid, tip, 0.0075, 0.006), 0.005)
            d = smin(d, capsule(P, tip, claw, 0.0055, 0.0015), 0.003)
        thumb_b = np.array(wr, f32) + np.array([0.02*s, 0.0, 0.035], f32)
        thumb_t = thumb_b + np.array([0.025*s, -0.04, 0.05], f32)
        d = smin(d, capsule(P, thumb_b, thumb_t, 0.009, 0.006), 0.006)

    # ---- head (in head-local space) ----
    q = to_head(P)
    hd = ellipsoid(q, (0, 0, 0), HEAD_AX)
    hd = smin(hd, ellipsoid(q, (0, -0.075, 0.035), (0.09, 0.06, 0.08)), 0.04)   # jaw
    # cheekbones
    for s in (-1, 1):
        hd = smin(hd, ellipsoid(q, (0.06*s, 0.0, 0.075), (0.035, 0.022, 0.03)), 0.02)
    # big round eye sockets
    for s in (-1, 1):
        hd = smax(hd, -sphere(q, (0.045*s, 0.035, 0.095), 0.041), 0.010)
    # brow ridge
    hd = smin(hd, capsule(q, (-0.07, 0.085, 0.085), (0.07, 0.085, 0.085), 0.016, 0.016), 0.02)
    # nose (two slits under a small ridge)
    hd = smin(hd, ellipsoid(q, (0, -0.005, 0.118), (0.014, 0.028, 0.014)), 0.012)
    for s in (-1, 1):
        hd = smax(hd, -sphere(q, (0.008*s, -0.028, 0.126), 0.006), 0.003)
    # the grin: a thin curved slot across the face
    u, v, w = q[:, 0], q[:, 1], q[:, 2]
    half_h = 0.011 * np.clip(1 - (u / MOUTH_HALF_W) ** 2, 0, 1) + 0.0035
    slot = np.maximum.reduce([np.abs(v - grin_center(u)) - half_h, np.abs(u) - MOUTH_HALF_W, 0.03 - w])
    hd = smax(hd, -slot, 0.006)
    d = smin(d, hd, 0.03)

    # ---- skin detail ----
    d = d + 0.0016 * wrinkle_fine(P) + 0.0035 * wrinkle_big(P)
    # ribs on the sides/front of the chest
    rib_zone = np.clip(1 - np.abs(P[:, 1] - 0.52) / 0.11, 0, 1) * np.clip((np.abs(P[:, 0]) - 0.02) / 0.06, 0, 1)
    d = d - 0.0045 * rib_zone * np.clip(np.sin(P[:, 1] * 2 * np.pi / 0.032), 0, None)
    # spine bumps on the back
    back = np.clip(1 - np.abs(P[:, 0]) / 0.02, 0, 1) * (P[:, 2] < 0.05) * (P[:, 1] > 0.15) * (P[:, 1] < 0.72)
    d = d - 0.006 * back * np.clip(np.sin(P[:, 1] * 2 * np.pi / 0.045), 0, None)
    return d.astype(f32)

# ---------------- Mesh the body ----------------
VOX = 0.0032
lo = np.array([-0.37, -0.50, -0.20], f32); hi = np.array([0.37, 1.07, 0.72], f32)
nx, ny, nz = np.ceil((hi - lo) / VOX).astype(int) + 1
xs = lo[0] + VOX*np.arange(nx); ys = lo[1] + VOX*np.arange(ny); zs = lo[2] + VOX*np.arange(nz)
vol = np.empty((nx, ny, nz), f32)
X, Z = np.meshgrid(xs, zs, indexing='ij')
print('grid', nx, ny, nz, nx*ny*nz/1e6, 'M')
for j, y in enumerate(ys):
    P = np.stack([X.ravel(), np.full(X.size, y, f32), Z.ravel()], 1).astype(f32)
    vol[:, j, :] = body_sdf(P).reshape(nx, nz)
    if j % 60 == 0: print('slice', j, '/', ny, flush=True)
verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(VOX, VOX, VOX))
verts = verts + lo
print('raw tris', len(faces))
v2, f2 = fast_simplification.simplify(verts.astype(np.float64), faces.astype(np.int64), target_reduction=1 - 42000/len(faces))
body = trimesh.Trimesh(v2, f2, process=True)
trimesh.repair.fix_normals(body)
body = max(body.split(only_watertight=False), key=lambda m: len(m.faces))
print('body tris', len(body.faces))

# ---------------- Vertex colors ----------------
V = body.vertices.astype(f32); N = body.vertex_normals.astype(f32)
# cavity / AO: how close the SDF is when stepping out along the normal
ao = np.ones(len(V), f32)
for dist in (0.006, 0.014, 0.03):
    s = body_sdf(V + N * dist)
    ao *= np.clip(0.35 + 0.65 * s / dist, 0, 1) ** 0.5
skin_a = np.array([0.50, 0.43, 0.35], f32)   # sickly gray-brown
skin_b = np.array([0.36, 0.31, 0.25], f32)   # darker mottling
m = np.clip(0.5 + 2.2 * mottle(V), 0, 1)[:, None]
col = skin_a * (1 - m) + skin_b * m
col = col * (0.35 + 0.65 * ao[:, None])
crease = np.array([0.18, 0.13, 0.11], f32)
col = col * ao[:, None] + crease * (1 - ao[:, None]) * 0.6
# mouth interior + gums: dark red where inside the grin slot region
q = to_head(V); u, vv, w = q[:, 0], q[:, 1], q[:, 2]
in_mouth = (np.abs(u) < MOUTH_HALF_W + 0.004) & (np.abs(vv - grin_center(u)) < 0.016) & (w > 0.0) & (w < 0.12)
col[in_mouth] = col[in_mouth] * 0.25 + np.array([0.22, 0.05, 0.05], f32) * 0.75
lips = (np.abs(u) < MOUTH_HALF_W + 0.01) & (np.abs(np.abs(vv - grin_center(u)) - 0.017) < 0.006) & (w > 0.06)
col[lips] *= np.array([0.85, 0.72, 0.70], f32)
body.visual.vertex_colors = np.clip(np.c_[col, np.ones(len(col))] * 255, 0, 255).astype(np.uint8)

# ---------------- Eyes (huge, staring, tiny pupils) ----------------
parts = [body]
for s in (-1, 1):
    eye = trimesh.creation.icosphere(subdivisions=4, radius=0.034)
    ev = eye.vertices
    fwd = ev[:, 2] / 0.034                       # +z local = gaze
    look = np.array([0.15*(-s), -0.18, 1.0]); look /= np.linalg.norm(look)
    cosang = ev @ look / 0.034
    c = np.tile(np.array([0.86, 0.83, 0.72]), (len(ev), 1))            # cloudy ivory
    c -= 0.10 * (1 - fwd[:, None].clip(0, 1))                          # veiny shading
    c[cosang > 0.955] = [0.52, 0.38, 0.18]                              # thin amber iris
    c[cosang > 0.985] = [0.03, 0.02, 0.02]                              # tiny pupil
    eye.visual.vertex_colors = (np.c_[c.clip(0, 1), np.ones(len(c))] * 255).astype(np.uint8)
    center = head_to_world(np.array([[0.045*s, 0.035, 0.079]], f32))[0]
    eye.apply_transform(np.block([[HEAD_RI.T, center[:, None]], [np.zeros((1, 3)), np.ones((1, 1))]]))
    parts.append(eye)

# ---------------- Teeth (many small sharp, yellowed) ----------------
def head_surface_w(u, v, inset):
    a, b, c = HEAD_AX
    return c * np.sqrt(np.clip(1 - (u/a)**2 - (v/b)**2, 0.02, 1)) - inset

tooth_col = np.array([0.80, 0.72, 0.52])
for row, sign in (('top', 1), ('bot', -1)):
    n = 26
    for i in range(n):
        u = -MOUTH_HALF_W*0.95 + (2*MOUTH_HALF_W*0.95) * (i + 0.5) / n
        hh = 0.011 * max(0, 1 - (u/MOUTH_HALF_W)**2) + 0.0035
        v_edge = grin_center(u) + sign * (hh + 0.002)
        length = 0.008 + 0.012 * max(0, 1 - (u/MOUTH_HALF_W)**2) * rng.uniform(0.7, 1.1)
        r = 0.0034 * rng.uniform(0.85, 1.15)
        w = head_surface_w(u, v_edge, 0.010)
        cone = trimesh.creation.cone(radius=r, height=length + 0.004, sections=7)
        # cone points +z; aim it toward the slot centre (down for top row, up for bottom)
        aim = rot((1, 0, 0), 90 if sign > 0 else -90)
        tilt = rot((0, 0, 1), rng.uniform(-8, 8))
        R = (HEAD_RI.T @ (tilt @ aim))
        base_local = np.array([u, v_edge + sign*0.004, w])
        base = head_to_world(base_local[None].astype(f32))[0]
        T = np.eye(4); T[:3, :3] = R; T[:3, 3] = base
        cone.apply_transform(T)
        shade = tooth_col * rng.uniform(0.8, 1.05)
        cone.visual.vertex_colors = (np.r_[shade.clip(0, 1), 1] * 255).astype(np.uint8)
        parts.append(cone)

scene = trimesh.Scene()
scene.add_geometry(parts[0], node_name='monster_body')
for i, p in enumerate(parts[1:3]):
    scene.add_geometry(p, node_name=f'monster_eye_{i}')
teeth = trimesh.util.concatenate(parts[3:])
scene.add_geometry(teeth, node_name='monster_teeth')
scene.export('/home/claude/monster/monster.glb', include_normals=True)
total = sum(len(p.faces) for p in parts)
print('exported, total tris', total)
np.save('/home/claude/monster/headframe.npy', np.r_[HEAD_C, HEAD_R.ravel()])
