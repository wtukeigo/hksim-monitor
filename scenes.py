"""Synthetic light patterns for learning. Deterministic, standard library only.

This is NOT a detector or particle simulation. An assumed line source sends light at a fixed
cone angle along straight lines to a simplified cylinder of PMTs. No particle interaction,
scattering, reflection or electronics is calculated. The tank is a plain cylinder with evenly
spaced PMTs and does not reproduce the layout of any real detector.
"""

import math
import random

RADIUS, HEIGHT = 3200, 6600  # cm. Round numbers for a large water tank.
CONE = math.acos(1 / 1.34)  # Cherenkov angle in water for a particle close to light speed
LIGHT, PARTICLE = 22.0, 30.0  # cm/ns in water, and close to c
ABSORPTION = 9000.0  # cm


def both(ja, en):
    return dict(ja=ja, en=en)


MUON = both("ミュー粒子に似た例", "Muon-like")
ELECTRON = both("電子に似た例", "Electron-like")
COMBINED = both("組み合わせの例", "Combinations")
BACKGROUND = both("背景の例", "Background")
SOFT = both("輪のぼやけ方は手で決めた広がりです。電磁シャワーは計算していません。",
            "The blur is a spread chosen by hand. No electromagnetic shower is calculated.")

# Each source: start point, direction, track length [cm], blur [rad], light [p.e.], start [ns], PDG code.
CENTER, FORWARD = (-700, 200, -300), (0.86, 0.42, 0.29)
SCENES = [
    dict(group=MUON, title=both("鋭い輪郭のリング", "Ring with a sharp edge"),
         caption=both("一本のまっすぐな光源", "One straight light source"),
         note=both("外側の縁がはっきりした輪です。光源に長さがあるので、輪は細い線ではなく厚みのある帯になります。",
                   "The ring has a clear outer edge. It is a band rather than a thin line because the source has a length."),
         schematic=both("円すいの角度を約42°に固定しています。エネルギーは定義していません。",
                        "The cone angle is fixed at about 42°. No energy is defined."),
         sources=[(CENTER, FORWARD, 620, 0.02, 5200, 0, 13)]),
    dict(group=ELECTRON, title=both("ぼやけたリング", "Ring with a fuzzy edge"),
         caption=both("前の例と同じ位置と向き", "Same position and direction as the previous example"),
         note=both("輪の縁がぼやけ、内側と外側の両方に光が広がります。",
                   "The edge is blurred, and light spreads both inside and outside the ring."),
         schematic=SOFT,
         sources=[(CENTER, FORWARD, 180, 0.115, 5200, 0, 11)]),
    dict(group=ELECTRON, title=both("光の少ないリング", "A faint ring"),
         caption=both("ぼやけたリングの約10分の1の光量", "About one tenth of the light of the fuzzy ring"),
         note=both("点がまばらになり、輪の形や中心を決めにくくなります。",
                   "The dots are sparse, so the shape and center of the ring are harder to determine."),
         schematic=both("光量だけを減らしています。実際には飛跡の長さや散乱の仕方も変わります。",
                        "Only the amount of light is reduced. In reality the track length and scattering change too."),
         sources=[(CENTER, FORWARD, 90, 0.135, 520, 0, 11)]),
    dict(group=MUON, title=both("壁の近くから出た光", "Light starting near the wall"),
         caption=both("鋭いリングと同じ光源を壁の近くへ移動", "The sharp-ring source moved closer to the wall"),
         note=both("輪が小さく明るくなり、光が早く届きます。大きさだけでは光源の種類を決められません。",
                   "The ring is smaller and brighter, and the light arrives earlier. Ring size alone does not tell you the source type."),
         schematic=both("壁の内側で光源を止めています。外水槽への通過は扱いません。",
                        "The source stops inside the wall. Leaving the inner tank is not included."),
         sources=[((1150, 850, 100), FORWARD, 620, 0.02, 5200, 0, 13)]),
    dict(group=COMBINED, title=both("二つのリング", "Two rings"),
         caption=both("π⁰ → γγ に似せた二つの光源", "Two sources imitating π⁰ → γγ"),
         note=both("向きの違う二つのぼやけた輪が重なります。光の量も左右で違います。",
                   "Two fuzzy rings with different directions overlap. Their amounts of light also differ."),
         schematic=both("二つの向きと光量は手で決めました。π⁰ の崩壊は計算していません。",
                        "Both directions and light yields are chosen by hand. No π⁰ decay is calculated."),
         sources=[((-300, 0, 0), (0.94, 0.30, 0.16), 170, 0.115, 3200, 0, 22),
                  ((-300, 0, 0), (0.35, -0.90, -0.25), 150, 0.115, 2000, 0, 22)]),
    dict(group=COMBINED, title=both("遅れて現れるリング", "A ring that comes later"),
         caption=both("ミュー粒子の崩壊に似せた、2200 ns 後の弱い光", "A weak flash 2200 ns later, imitating muon decay"),
         note=both("最初の輪が ID:0、遅れた弱い輪が ID:1 に入ります。ヒストグラムでは二つの山に分かれます。",
                   "The first ring is in ID:0 and the faint delayed ring in ID:1. The histogram shows two peaks."),
         schematic=both("遅れは一つの値に固定しています。実際の崩壊時刻は平均寿命約2.2 μs の指数分布に従います。",
                        "The delay is fixed. Real decay times follow an exponential distribution with a mean of about 2.2 μs."),
         sources=[(CENTER, FORWARD, 620, 0.02, 5200, 0, 13),
                  (None, (-0.55, 0.62, 0.56), 60, 0.135, 620, 2200, 11)]),
    dict(group=COMBINED, title=both("水槽を通り抜ける光源", "A source crossing the tank"),
         caption=both("上から下へ抜ける、宇宙線ミュー粒子に似た例", "From top to bottom, imitating a cosmic-ray muon"),
         note=both("内水槽の広い範囲が光ります。「ID・OD 比較」では、外水槽の光が入口と出口の近くに集まります。",
                   "A large part of the inner tank lights up. In “ID vs OD”, the outer-tank light gathers near the entry and exit points."),
         schematic=both("外水槽の光は、入口と出口の近くに置いた模式的な点です。",
                        "The outer-tank light is a schematic cluster placed near the entry and exit points."),
         sources=[((-900, 500, 3299), (0.27, -0.12, -0.955), 6900, 0.02, 21000, 0, 13)], crossing=True),
    dict(group=BACKGROUND, title=both("暗計数だけ", "Dark counts only"),
         caption=both("光源なし", "No light source"),
         note=both("輪は見えず、時刻もばらばらです。ほかの例の淡い点も、多くはこの偶然のヒットです。",
                   "There is no ring and the times are random. Many isolated dots in the other examples are such accidental hits too."),
         schematic=both("頻度は見やすさのために決めた値で、実際の PMT の性能ではありません。",
                        "The rate is chosen for visibility and is not the performance of a real PMT."),
         sources=[]),
]
DARK = 0.006  # probability per PMT and gate
WINDOW = (-150, 650)  # ns, gate length around each trigger
OFFSET = 950


def unit(v):
    n = math.hypot(*v)
    return tuple(x / n for x in v)


def geometry():
    """An evenly spaced cylinder: ID inside, a sparser OD layer just outside."""
    pmts = []
    for layer, around, r, half in [("ID", 150, RADIUS, HEIGHT / 2), ("OD", 60, RADIUS + 160, HEIGHT / 2 + 160)]:
        step = math.tau * r / around
        rows = round(2 * half / step)
        points = [(r * math.cos(a), r * math.sin(a), (j + 0.5) * 2 * half / rows - half, 1)
                  for j in range(rows) for a in (math.tau * (i + 0.5) / around - math.pi for i in range(around))]
        n = int(r // step)
        points += [(x * step, y * step, sign * half, 1 - sign)
                   for x in range(-n, n + 1) for y in range(-n, n + 1) for sign in (1, -1)
                   if math.hypot(x, y) * step < r - 40]
        pmts += [[f"{layer}:{i}", *(round(v, 1) for v in point[:3]), point[3]] for i, point in enumerate(points, 1)]
    return dict(pmts=pmts, center=[0, 0, 0], radius=RADIUS, height=HEIGHT, boundary=True)


def poisson(rng, mean):
    if mean > 40:
        return max(0, round(rng.gauss(mean, math.sqrt(mean))))
    limit, n, product = math.exp(-mean), 0, rng.random()
    while product > limit:
        n, product = n + 1, product * rng.random()
    return n


def illuminate(pmts, start, direction, length, blur):
    """Relative light and mean arrival time at each PMT, summed along the line source."""
    n = max(1, round(length / 30))
    points = [[a + b * length * (k + 0.5) / n for a, b in zip(start, direction)] for k in range(n)]
    result = []
    for pid, x, y, z, face in pmts:
        inward = (-x / RADIUS, -y / RADIUS, 0) if face == 1 else (0, 0, -1 if face == 0 else 1)
        total = when = 0
        for k, (a, b, c) in enumerate(points):
            path = (x - a, y - b, z - c)
            d = math.hypot(*path)
            if d < 20:
                continue
            facing = -sum(p * q for p, q in zip(path, inward)) / d
            if facing <= 0:
                continue
            angle = math.acos(max(-1, min(1, sum(p * q for p, q in zip(path, direction)) / d)))
            offset = (angle - CONE) / blur
            if abs(offset) > 4:
                continue
            w = math.exp(-offset * offset / 2) * facing * math.exp(-d / ABSORPTION) / (max(d, 400) ** 2 * math.sin(max(angle, 0.1)))
            total += w
            when += w * (length * (k + 0.5) / n / PARTICLE + d / LIGHT)
        result.append((pid, total, when / total if total else 0))
    return result


class Scenes:
    source, count, labels, kind = "light-patterns", len(SCENES), [], "pattern"
    truth_complete, offset, frame = True, OFFSET, ""
    profile = both("仮定した光源による模式的な例 • cm / ns / p.e. • 一様に並べた PMT", "Illustrative patterns from assumed light sources • cm / ns / p.e. • evenly spaced PMTs")

    def __init__(self):
        self.geo = geometry()
        self.catalog = dict(catalog="patterns", current=both("同梱の模式例", "Built-in patterns"), samples=[
            {k: scene[k] for k in ("group", "title", "caption", "note", "schematic")} for scene in SCENES])

    def read(self, i):
        scene, rng = SCENES[i], random.Random(20260 + i)
        inner = [p for p in self.geo["pmts"] if p[0].startswith("ID")]
        tracks, records, triggers = [], [], [0]
        for start, direction, length, blur, light, time, pdg in scene["sources"]:
            direction = unit(direction)
            if start is None:  # Starts where the previous source stopped.
                start = tracks[-1]["stop"]
                triggers.append(time)
            stop = [round(a + b * length, 1) for a, b in zip(start, direction)]
            tid = len(tracks) + 1
            delayed = time > 0
            tracks.append(dict(
                id=tid, parent=tid - 1 if delayed else 0, pdg=pdg, E=None, p=None, m=None, time=time,
                start=list(start), stop=stop, direction=list(direction), steps=[list(start), stop], stepLight=[True],
                process="Decay" if delayed else "assumed",
                gate=f"ID:{len(triggers) - 1}"))
            seen = illuminate(inner, start, direction, length, blur)
            scale = light / sum(w for _, w, _ in seen)
            for pid, w, when in seen:
                records += [(pid, time + when + rng.gauss(0, 2.5), tid) for _ in range(poisson(rng, w * scale))]
        if scene.get("crossing"):
            track = tracks[0]
            for point, when in ((track["start"], 0), (track["stop"], 6900 / PARTICLE)):
                for pid, x, y, z, _ in self.geo["pmts"]:
                    d = math.dist(point, (x, y, z))
                    if pid.startswith("OD") and d < 1300:
                        records += [(pid, when + d / LIGHT + rng.gauss(0, 6), 1)
                                    for _ in range(poisson(rng, 9 * math.exp(-((d / 520) ** 2))))]
        for k, trigger in enumerate(triggers):
            records += [(p[0], trigger + rng.uniform(*WINDOW), -1) for p in self.geo["pmts"] if rng.random() < DARK]
        gates, digits, photons = [], [], []
        for layer in ("ID", "OD"):
            for k, trigger in enumerate(triggers):
                gid, span = f"{layer}:{k}", [trigger + WINDOW[0], trigger + WINDOW[1]]
                gates.append(dict(id=gid, type=both("模式的な枠", "schematic gate"), date=str(trigger), time=trigger, span=span))
                tubes = {}
                for pid, t, tid in records:
                    if pid.startswith(layer) and span[0] <= t < span[1]:
                        photons.append([pid, gid, round(t, 2), None, round(t, 2), tid])
                        tubes.setdefault(pid, []).append((t, tid))
                for pid, found in tubes.items():
                    t = min(found)[0]
                    charge = sum(max(0.1, rng.gauss(1, 0.35)) for _ in found)
                    parents = sorted({tid for _, tid in found})
                    digits.append([pid, gid, round(t - trigger + OFFSET, 2), round(charge, 2), round(t, 2), parents])
        return dict(entry=i, run=1, event=i + 1, origin=True, warnings=[], tracks=tracks, gates=gates,
                    vertices=[dict(id=f"V{j}", pos=t["start"], time=t["time"]) for j, t in enumerate(tracks) if t["time"] == 0],
                    digits=digits, photons=photons)
