import json
import os
import numpy as np
import cv2
from PIL import Image
from scipy.ndimage import gaussian_filter

IMG_PATH = r"C:\Users\ktgg5\.gemini\antigravity\brain\fa6cf42d-fdf5-4bd5-9297-c64b9d1af4bc\.user_uploaded\media_1798265201233_e6b3b5d9.jpg"
OUT_BIN = r"c:\Users\ktgg5\OneDrive\Desktop\particle-face-swarm\public\data\face_particles.bin"
OUT_META = r"c:\Users\ktgg5\OneDrive\Desktop\particle-face-swarm\public\data\meta.json"
PREVIEW_DEPTH = r"c:\Users\ktgg5\OneDrive\Desktop\particle-face-swarm\scripts\depth_sculpted.png"
PREVIEW_NORM = r"c:\Users\ktgg5\OneDrive\Desktop\particle-face-swarm\scripts\normals_sculpted.png"


def gauss2d(x, y, cx, cy, sx, sy, amp=1.0, p=2.0):
    t = np.power(np.abs((x - cx) / sx), p) + np.power(np.abs((y - cy) / sy), p)
    return amp * np.exp(-0.5 * t)


def build_anatomical_face_depth(u, v, cx=0.502, cy=0.505):
    """
    Precision 3D sculpted human face heightfield fitted to the exact measured
    facial landmarks of the uploaded reference portrait.
    Normalized coordinates: u in [0,1] left->right, v in [0,1] top->bottom.
    """
    # Face-local normalized coordinates (-1..1 across core face width/height)
    # Half-width at cheekbones ~0.195, half-height crown-to-chin ~0.432
    x = (u - cx) / 0.198
    y = (v - cy) / 0.432
    ax = np.abs(x)

    # Broad, natural human forehead & graceful rounded-oval jaw (matches uploaded portrait exactly!)
    jaw_taper = np.where(
        y > 0.08,
        1.0 - 0.28 * np.power(np.clip((y - 0.08) / 0.92, 0.0, 1.25), 2.15),
        1.0 + 0.03 * np.sin(np.clip((0.08 - y) / 0.95, 0.0, 1.0) * np.pi),
    )
    # Keep top forehead full and gently rounded (no diamond point!)
    top_taper = np.where(
        y < -0.68,
        1.0 - 0.14 * np.power(np.clip((-y - 0.68) / 0.42, 0.0, 1.25), 2.3),
        1.0,
    )
    half_w = jaw_taper * top_taper
    xr = x / np.maximum(half_w, 0.30)

    # 1. Primary rounded cranial egg / facial mask dome (squircle-elliptical for realistic temples & cheeks)
    r2 = np.power(np.abs(xr), 2.18) + np.power(np.abs(y) * 0.93, 2.22)
    base_dome = np.sqrt(np.clip(1.0 - r2 * 0.86, 0.0, 1.0)) * 0.72
    base_dome = np.power(np.clip(base_dome / 0.72, 0.0, 1.0), 0.78) * 0.74

    # 2. Forehead dome fullness (broad rounded plateau matching reference)
    forehead = gauss2d(ax, y, 0.0, -0.68, 0.78, 0.24, amp=0.11)
    forehead += gauss2d(ax, y, 0.36, -0.62, 0.36, 0.18, amp=0.032)

    # 3. Brow ridge arch (classical natural human projection)
    brow_y = -0.505 - 0.048 * np.exp(-((ax - 0.44) / 0.28) ** 2) + 0.035 * (ax ** 2)
    brow_ridge = np.exp(-0.5 * ((y - brow_y) / 0.068) ** 2) * np.exp(-0.5 * (ax / 0.76) ** 2) * 0.068
    brow_ridge -= gauss2d(ax, y, 0.0, -0.44, 0.14, 0.075, amp=0.020)

    # 4. Recessed orbital eye sockets
    eye_cx = 0.485
    eye_cy = -0.305
    socket = -gauss2d(ax, y, eye_cx, eye_cy, 0.25, 0.128, amp=0.145, p=2.2)
    socket -= gauss2d(ax, y, 0.25, -0.31, 0.10, 0.09, amp=0.052)

    # 5. Rounded closed eyeball & upper eyelid mound inside the socket
    eyeball = gauss2d(ax, y, eye_cx, -0.242, 0.172, 0.080, amp=0.085)
    lash_curve = -0.195 - 0.018 * np.cos(np.clip((ax - eye_cx) / 0.20, -1.0, 1.0) * np.pi * 0.5)
    lash_crease = -np.exp(-0.5 * ((y - lash_curve) / 0.022) ** 2) * np.exp(-0.5 * ((ax - eye_cx) / 0.19) ** 2) * 0.048
    lower_lid = gauss2d(ax, y, eye_cx, -0.13, 0.175, 0.045, amp=0.028)

    # 6. Classically proportioned 3D Nose (natural Greek-sculpture profile, NO Pinocchio peak!)
    t_nose = np.clip((y - (-0.42)) / (0.045 - (-0.42)), 0.0, 1.0)
    nose_ramp = np.power(t_nose, 0.92) * np.where(y < 0.07, 1.0, np.exp(-0.5 * ((y - 0.07) / 0.052) ** 2))
    nose_half_w = 0.092 + 0.072 * np.power(t_nose, 1.55)
    bridge_prof = np.exp(-0.5 * (ax / nose_half_w) ** 2.2)
    nose_bridge = bridge_prof * nose_ramp * 0.165

    nose_tip = gauss2d(ax, y, 0.0, 0.020, 0.138, 0.082, amp=0.088)
    nose_walls = gauss2d(ax, y, 0.118, -0.09, 0.098, 0.18, amp=0.036)
    alar_wings = gauss2d(ax, y, 0.215, 0.112, 0.098, 0.072, amp=0.062)
    columella = gauss2d(ax, y, 0.0, 0.138, 0.056, 0.045, amp=0.038)
    nostrils = -gauss2d(ax, y, 0.125, 0.160, 0.062, 0.040, amp=0.078)
    sub_nasal = -gauss2d(ax, y, 0.0, 0.212, 0.22, 0.042, amp=0.042)

    # 7. Cheekbones (zygomatic arches peaking below outer eyes)
    cheek_peak = gauss2d(ax, y, 0.56, -0.02, 0.32, 0.20, amp=0.096)
    cheek_mid = gauss2d(ax, y, 0.42, 0.14, 0.31, 0.24, amp=0.058)
    cheek_hollow = -gauss2d(ax, y, 0.64, 0.36, 0.24, 0.24, amp=0.038)

    # 8. Nasolabial fold crease
    nlf_x = 0.24 + np.clip(y - 0.10, 0.0, 0.45) * 0.48
    nlf = -np.exp(-0.5 * ((ax - nlf_x) / 0.055) ** 2) * np.exp(-0.5 * ((y - 0.30) / 0.22) ** 2) * 0.024

    # 9. Philtrum & Sculpted Lips
    philtrum_groove = -gauss2d(ax, y, 0.0, 0.34, 0.055, 0.075, amp=0.022)
    philtrum_ridges = gauss2d(ax, y, 0.068, 0.345, 0.038, 0.07, amp=0.018)
    mouth_muzzle = gauss2d(ax, y, 0.0, 0.52, 0.39, 0.18, amp=0.062)

    upper_lip = gauss2d(ax, y, 0.0, 0.468, 0.295, 0.052, amp=0.064)
    upper_lip += gauss2d(ax, y, 0.095, 0.448, 0.088, 0.035, amp=0.024)
    upper_lip += gauss2d(ax, y, 0.0, 0.482, 0.078, 0.034, amp=0.018)

    mouth_curve = 0.542 + 0.014 * (ax / 0.42) ** 2
    mouth_line = -np.exp(-0.5 * ((y - mouth_curve) / 0.022) ** 2) * np.exp(-0.5 * (ax / 0.39) ** 2.6) * 0.092
    mouth_corners = -gauss2d(ax, y, 0.42, 0.558, 0.065, 0.048, amp=0.040)

    lower_lip = gauss2d(ax, y, 0.0, 0.608, 0.268, 0.062, amp=0.078)
    mento_fold = -gauss2d(ax, y, 0.0, 0.688, 0.27, 0.052, amp=0.064)

    # 10. Sculpted rounded Chin mound
    chin = gauss2d(ax, y, 0.0, 0.818, 0.295, 0.122, amp=0.096)
    chin_tuck = -np.clip((y - 0.90) / 0.16, 0.0, 1.0) ** 1.6 * 0.13 * np.exp(-0.5 * (xr / 0.72) ** 2)

    # Combine full sculpted heightfield
    depth = (
        base_dome
        + forehead
        + brow_ridge
        + socket
        + eyeball
        + lash_crease
        + lower_lid
        + nose_bridge
        + nose_tip
        + nose_walls
        + alar_wings
        + columella
        + nostrils
        + sub_nasal
        + cheek_peak
        + cheek_mid
        + cheek_hollow
        + nlf
        + philtrum_groove
        + philtrum_ridges
        + mouth_muzzle
        + upper_lip
        + mouth_line
        + mouth_corners
        + lower_lip
        + mento_fold
        + chin
        + chin_tuck
    )

    # Smooth edges cleanly beyond the core skull silhouette
    ell_r = np.sqrt(xr * xr + y * y)
    edge_fade = np.clip(1.0 - np.clip((ell_r - 0.90) / 0.34, 0.0, 1.0), 0.0, 1.0)
    edge_fade = edge_fade * edge_fade * (3.0 - 2.0 * edge_fade)
    depth = depth * (0.28 + 0.72 * edge_fade) - (1.0 - edge_fade) * 0.28

    return depth, ell_r, edge_fade


def main():
    rng = np.random.default_rng(42)

    img = Image.open(IMG_PATH).convert("RGB")
    rgb = np.array(img, dtype=np.float32) / 255.0
    h, w, _ = rgb.shape

    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]

    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xs + 0.5) / w
    v = (ys + 0.5) / h

    cx = 0.502
    cy = 0.505

    # Build true anatomical 3D sculpted face heightfield
    sculpt, ell_r, core_zone = build_anatomical_face_depth(u, v, cx=cx, cy=cy)

    # Add silky subtle image-guided micro-relief so fine features pop without JPEG grain in normals
    lum_fine = gaussian_filter(lum, sigma=1.6)
    lum_blur = gaussian_filter(lum_fine, sigma=7.5)
    micro_relief = np.clip(lum_fine - lum_blur, -0.35, 0.35) * 0.015 * core_zone
    depth_field = gaussian_filter(sculpt, sigma=1.25) + micro_relief

    # World-space scale (face height ~3.6 units centered nicely at origin)
    world_h = 3.65
    aspect = w / h
    world_w = world_h * aspect

    z_scale = 1.24
    z_map = depth_field * z_scale

    # Save visual preview of the sculpted 3D depth map
    d_vis = (z_map - z_map.min()) / max(z_map.max() - z_map.min(), 1e-5)
    cv2.imwrite(PREVIEW_DEPTH, (d_vis * 255).astype(np.uint8))

    # Compute smooth world-space surface normals via central gradients
    z_smooth = gaussian_filter(z_map, sigma=1.2)
    px_step_x = world_w / w
    px_step_y = world_h / h
    dzdx = np.gradient(z_smooth, px_step_x, axis=1)
    dzdy = np.gradient(z_smooth, px_step_y, axis=0)
    nx_map = -dzdx
    ny_map = dzdy
    nz_map = np.ones_like(z_smooth)
    nlen = np.sqrt(nx_map ** 2 + ny_map ** 2 + nz_map ** 2) + 1e-6
    nx_map /= nlen
    ny_map /= nlen
    nz_map /= nlen

    # Save normal map preview for visual inspection
    norm_vis = np.stack([(nx_map * 0.5 + 0.5), (ny_map * 0.5 + 0.5), (nz_map * 0.5 + 0.5)], axis=-1)
    norm_vis_bgr = (np.clip(norm_vis[:, :, ::-1], 0, 1) * 255).astype(np.uint8)
    cv2.imwrite(PREVIEW_NORM, norm_vis_bgr)

    # Physically-inspired crevice AO (deepens eye sockets, nostrils, lash crease, mouth line, mento fold)
    z_broad = gaussian_filter(z_smooth, sigma=18.0)
    z_med = gaussian_filter(z_smooth, sigma=5.0)
    concavity = (z_smooth - z_broad) * 1.15 + (z_smooth - z_med) * 1.25
    ao_map = np.clip(0.90 + concavity * 1.35, 0.22, 1.0)
    # Blend in reference image shadow tone smoothly so lips/chin/nostrils hold rich silver-slate gradations
    ao_map *= np.clip(0.28 + 0.82 * np.power(np.clip(lum, 0.0, 1.0), 0.46), 0.18, 1.0)

    # Exact glacier-icy albedo: frosty silver-white highlights in the center, cool cyan-blue toward outer edges
    lum_safe = np.maximum(lum, 1e-4)
    chroma = np.clip(rgb / lum_safe[:, :, None], 0.72, 1.30)
    albedo_lum = np.power(np.clip(lum, 0.0, 1.0), 0.56)
    albedo = np.clip(chroma * albedo_lum[:, :, None], 0.0, 1.0)
    edge_cool = np.clip((ell_r - 0.55) / 0.55, 0.0, 1.0)
    albedo[:, :, 0] = np.clip(albedo[:, :, 0] * (0.98 - 0.14 * edge_cool) + 0.02, 0.0, 1.0)
    albedo[:, :, 1] = np.clip(albedo[:, :, 1] * (1.00 - 0.02 * edge_cool) + 0.025, 0.0, 1.0)
    albedo[:, :, 2] = np.clip(albedo[:, :, 2] * (1.02 + 0.12 * edge_cool) + 0.045, 0.0, 1.0)

    records = []

    # ------------------------------------------------------------
    # TIER 1: Core Face Sculpted Micro-Cube Voxels
    # Matches the iconic dense stippled vertical voxel texture of the reference
    # ------------------------------------------------------------
    x_min_px = int(w * 0.21)
    x_max_px = int(w * 0.79)
    y_min_px = int(h * 0.02)
    y_max_px = int(h * 0.97)

    step_x = 1.44
    step_y = 1.40

    gx = np.arange(x_min_px, x_max_px, step_x)
    gy = np.arange(y_min_px, y_max_px, step_y)

    for fy in gy:
        iy = int(round(fy))
        if iy < 0 or iy >= h:
            continue
        for fx in gx:
            ix = int(round(fx))
            if ix < 0 or ix >= w:
                continue

            er = float(ell_r[iy, ix])
            if er > 1.18:
                continue

            cz = float(core_zone[iy, ix])
            L = float(lum[iy, ix])

            if L < 0.045:
                continue

            # Natural etching gaps matching the reference portrait while keeping lips, nose & chin crisp
            if cz > 0.35:
                keep_prob = np.clip(0.46 + L * 1.55, 0.0, 1.0)
                if L < 0.11:
                    keep_prob *= 0.68
            else:
                keep_prob = np.clip((L - 0.07) * 2.35, 0.0, 1.0)

            if rng.random() > keep_prob:
                continue

            jx = (rng.random() - 0.5) * 0.58 * step_x
            jy = (rng.random() - 0.5) * 0.50 * step_y
            sx = np.clip(fx + jx, 0, w - 1)
            sy = np.clip(fy + jy, 0, h - 1)
            sxi, syi = int(round(sx)), int(round(sy))

            wx = (sx / w - cx) * world_w
            wy = -(sy / h - cy) * world_h

            outer_scatter = (1.0 - cz) * (rng.random() - 0.5) * 0.24
            strata = (rng.random() - 0.5) * 0.020 * (1.0 - 0.45 * L)
            wz = float(z_map[syi, sxi]) + outer_scatter + strata

            nx = float(nx_map[syi, sxi])
            ny = float(ny_map[syi, sxi])
            nz = float(nz_map[syi, sxi])

            r = float(albedo[syi, sxi, 0])
            g = float(albedo[syi, sxi, 1])
            b = float(albedo[syi, sxi, 2])
            ao = float(ao_map[syi, sxi])

            base_size = 0.0114 + (1.0 - cz) * 0.0082 + rng.random() * 0.0046
            if L > 0.68:
                base_size *= 0.96
            elif L < 0.20:
                base_size *= 0.85

            drift = float(np.clip(0.035 + (1.0 - cz) * 0.72 + (0.10 if L < 0.16 else 0.0), 0.035, 1.0))
            seed = float(rng.random())
            layer = 0.0

            records.append((wx, wy, wz, nx, ny, nz, r, g, b, base_size, ao, drift, seed, layer))

    core_count = len(records)

    # ------------------------------------------------------------
    # TIER 2: Exact Dispersing Halo / Burst Shards from Reference
    # ------------------------------------------------------------
    halo_candidates = np.argwhere((lum > 0.12) & (ell_r > 0.83))
    rng.shuffle(halo_candidates)
    target_halo = min(len(halo_candidates), 13500)

    for idx in range(target_halo):
        iy, ix = halo_candidates[idx]
        L = float(lum[iy, ix])
        er = float(ell_r[iy, ix])

        if rng.random() > np.clip((L - 0.07) * 2.0, 0.20, 1.0):
            continue

        sx = np.clip(ix + (rng.random() - 0.5) * 1.8, 0, w - 1)
        sy = np.clip(iy + (rng.random() - 0.5) * 1.8, 0, h - 1)
        wx = (sx / w - cx) * world_w
        wy = -(sy / h - cy) * world_h

        radial_out = max(er - 0.82, 0.0)
        z_spread = (rng.random() - 0.52) * (0.42 + radial_out * 1.05)
        wz = float(z_map[iy, ix]) - radial_out * 0.45 + z_spread

        rad_len = np.sqrt(wx * wx + wy * wy + 1e-4)
        nx = float(wx / rad_len * 0.55 + (rng.random() - 0.5) * 0.45)
        ny = float(wy / rad_len * 0.55 + (rng.random() - 0.5) * 0.45)
        nz = float(0.68 + (rng.random() - 0.5) * 0.35)
        nl = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
        nx, ny, nz = nx / nl, ny / nl, nz / nl

        r = float(np.clip(albedo[iy, ix, 0] * 0.82, 0.14, 0.94))
        g = float(np.clip(albedo[iy, ix, 1] * 1.02, 0.28, 0.99))
        b = float(np.clip(albedo[iy, ix, 2] * 1.16, 0.45, 1.0))
        ao = float(np.clip(0.76 + L * 0.32, 0.58, 1.0))

        size = 0.0108 + rng.power(0.65) * 0.017 * (0.65 + 0.55 * L)
        drift = float(np.clip(0.45 + radial_out * 0.78, 0.45, 1.35))
        seed = float(rng.random())
        layer = 1.0

        records.append((wx, wy, wz, nx, ny, nz, r, g, b, size, ao, drift, seed, layer))

    halo_count = len(records) - core_count

    # ------------------------------------------------------------
    # TIER 3: Sparse Ambient 3D Micro-Dust (concentrated around crown & temples like reference)
    # ------------------------------------------------------------
    dust_count = 680
    for _ in range(dust_count):
        angle = rng.uniform(-0.18 * np.pi, 1.18 * np.pi)
        rad = rng.uniform(1.12, 2.32)
        wx = np.cos(angle) * rad * 1.16
        wy = np.sin(angle) * rad * 0.88 + 0.22
        wz = rng.uniform(-1.35, 0.45)

        nx, ny, nz = float(np.cos(angle)), float(np.sin(angle)), 0.52
        nl = np.sqrt(nx * nx + ny * ny + nz * nz)
        nx, ny, nz = nx / nl, ny / nl, nz / nl

        tint = rng.uniform(0.45, 1.0)
        r = float(0.48 * tint)
        g = float(0.76 * tint)
        b = float(0.98 * tint)
        size = float(rng.uniform(0.0068, 0.0145))
        ao = float(rng.uniform(0.45, 0.85))
        drift = float(rng.uniform(0.85, 1.65))
        seed = float(rng.random())
        layer = 2.0

        records.append((wx, wy, wz, nx, ny, nz, r, g, b, size, ao, drift, seed, layer))

    data = np.array(records, dtype=np.float32)

    # Center Z cleanly so orbiting pivots directly inside the sculpted head volume
    core_z_med = float(np.median(data[:core_count, 2]))
    data[:, 2] -= core_z_med * 0.72

    os.makedirs(os.path.dirname(OUT_BIN), exist_ok=True)
    data.tofile(OUT_BIN)

    meta = {
        "count": int(data.shape[0]),
        "coreCount": int(core_count),
        "haloCount": int(halo_count),
        "dustCount": int(dust_count),
        "stride": 14,
        "bounds": {
            "minX": float(data[:, 0].min()),
            "maxX": float(data[:, 0].max()),
            "minY": float(data[:, 1].min()),
            "maxY": float(data[:, 1].max()),
            "minZ": float(data[:, 2].min()),
            "maxZ": float(data[:, 2].max()),
        },
        "sourceSize": [int(w), int(h)],
    }
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(f"Wrote {meta['count']} particles ({core_count} core, {halo_count} halo, {dust_count} dust) -> {OUT_BIN}")
    print(f"File size: {os.path.getsize(OUT_BIN) / 1024 / 1024:.2f} MB")
    print("Bounds:", meta["bounds"])


if __name__ == "__main__":
    main()
