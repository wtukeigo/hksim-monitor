"""Narrow adapter for the v1.12.34 layout. No ROOT import on the demo path."""

from pathlib import Path
from collections import defaultdict
import math
from analysis_core import require, finite, track_groups
from messages import Problem, text

BRANCHES = {"ID": "wcsimrootevent", "ID2": "wcsimrootevent2", "OD": "wcsimrootevent_OD"}
TYPES = {0: "NDigits", 1: "NDigitsTest", 2: "TestVertices", 3: "NoTrig", 4: "Failure"}


def vertex_count(n, gid, warnings):
    # jhfNtuple.h (v1.12.34) fixes the storage at MAX_N_VERTICES=900.
    # Some secondary slots have an uninitialized count despite valid digits.
    if not 0 <= n <= 900:
        warnings.append(text("warn_vertices", gid=gid, n=n))
        return 0
    return n


def vec(getter):
    return [float(getter(i)) for i in range(3)]


def emission_point(photon, tube):
    """This build stores Geant4 photon coordinates in mm, despite the header's cm."""
    end = vec(photon.GetPhotonEndPos)
    pos = [x / 10 for x in vec(photon.GetPhotonStartPos)]
    time = float(photon.GetPhotonStartTime())
    # Reject unverified units or missing optical positions. Tube center and
    # photocathode intersection differ (up to 27 cm in our two HK samples).
    residual = math.dist([x / 10 for x in end], tube)
    if not (residual <= 50 and residual < math.dist(end, tube) and all(map(finite, [time, *pos]))):
        return None
    return time, pos


def light_paths(event, points):
    """Diagnostic interpolation samples only. Keep classification inputs unchanged."""
    paths = {}
    groups = track_groups(event)
    rejected = 0
    for tid, samples in points.items():
        if len(groups.get(tid, [])) != 1 or None in samples:
            rejected += 1
            continue
        track = groups[tid][0]
        if abs(track["pdg"]) in (0, 12, 14, 16, 22, 111, 130, 310, 311, 2112):
            rejected += 1
            continue
        samples.sort(key=lambda pt: pt[0])
        # Test for inconsistent parent or position units. Allow ns float rounding.
        if any(math.dist(track["start"], pos) > 30 * (t - track["time"] + 0.01)
               for t, pos in samples):
            rejected += 1
            continue
        n = len(samples)
        if n > 1 and samples[0][0] == samples[-1][0]:
            rejected += 1
            continue
        if n > 128:
            samples = [samples[round(j * (n - 1) / 127)] for j in range(128)]
        paths[str(tid)] = dict(count=n, points=[pos for _, pos in samples])
    if rejected:
        event["warnings"].append(text("warn_light", n=rejected))
    return paths


def slots(arr, expected, label, warnings):
    n = 0
    for i in range(arr.GetEntriesFast() if arr else 0):
        if x := arr.At(i):
            n += 1
            yield i, x
        else:
            warnings.append(text("warn_slot", label=label, i=i))
    require(n == expected, "count_mismatch", label=label, n=n, expected=expected)


def geometry(g, layers):
    pmts = []
    for layer in layers:
        second = layer == "ID2"
        n = g.GetODWCNumPMT() if layer == "OD" else g.GetWCNumPMT(second)
        for i in range(n):
            p = g.GetODPMT(i) if layer == "OD" else g.GetPMT(i, second)
            loc = p.GetCylLoc()
            require(0 <= loc < 9, "bad_location", loc=loc)
            pmts.append(
                [
                    f"{layer}:{p.GetTubeNo()}",
                    *vec(p.GetPosition),
                    loc % 3,
                    p.GetmPMTNo(),
                    p.GetmPMT_PMTNo(),
                    *vec(p.GetOrientation),
                ]
            )
    require(pmts and len(set(p[0] for p in pmts)) == len(pmts), "bad_pmts")
    radius, height = g.GetBoundaryWallRadius(0) / 10, g.GetBoundaryWallFullLength(0) / 10
    boundary = radius > 0 and height > 0
    if not boundary:
        radius, height = g.GetWCCylRadius(), g.GetWCCylLength()
    require(radius > 0 and height > 0, "bad_size")
    return dict(pmts=pmts, radius=radius, height=height, center=vec(g.GetWCOffset), boundary=boundary)


class RootSource:
    labels = []
    kind = "simulation"

    def __init__(self, path, lib, source, offset=None, verify_links=False, vertex_unit=None):
        try:
            import ROOT
        except ImportError as err:
            raise Problem("no_pyroot", detail=err) from None

        self.source, self.offset, self.verify_links = source, offset, verify_links
        self.vertex_scale = {None: None, "ns": 1, "us": 1000, "ms": 1000000, "s": 1000000000}[
            vertex_unit
        ]
        require(offset is None or finite(offset), "bad_offset")
        require(ROOT.gSystem.Load(str(Path(lib).resolve(strict=True))) >= 0, "dictionary_load")
        self.file = ROOT.TFile.Open(str(Path(path).resolve(strict=True)), "READ")
        require(self.file and not self.file.IsZombie(), "root_open")
        for info in self.file.GetStreamerInfoList():
            name = info.GetName()
            if name.startswith("WCSimRoot") and name != "WCSimRootOptions":
                cls = ROOT.TClass.GetClass(name)
                require(
                    cls
                    and cls.IsLoaded()
                    and cls.GetClassVersion() == info.GetClassVersion()
                    and cls.GetCheckSum() == info.GetCheckSum(),
                    "dictionary_mismatch",
                    name=name,
                )
        self.tree = self.file.Get("wcsimT")
        gt = self.file.Get("wcsimGeoT")
        require(
            self.tree and gt and gt.GetEntries() == 1 and gt.GetEntry(0) > 0,
            "not_wcsim",
        )
        self.layers = {k: b for k, b in BRANCHES.items() if self.tree.GetBranch(b)}
        require("ID" in self.layers, "no_id")
        self.geo = geometry(gt.wcsimrootgeom, self.layers)
        self.tubes = {p[0]: p[1:4] for p in self.geo["pmts"]}
        self.keys = self.tubes.keys()
        self.active_layers = {k.split(":")[0] for k in self.keys}
        opts = self.file.Get("wcsimRootOptionsT")
        if offset is not None and opts and opts.GetEntry(0) > 0:
            saved = opts.wcsimrootoptions.GetTriggerOffset()
            require(math.isclose(saved, offset), "offset_mismatch", saved=saved)
        self.count = int(self.tree.GetEntries())
        require(self.count > 0, "empty_input")
        self.profile = text(
            "root_profile", root=ROOT.gROOT.GetVersion(), branches=", ".join(self.layers.values()), unit=vertex_unit or "?")

    def read(self, i):
        require(self.tree.GetEntry(i) > 0, "read_failed")
        e = dict(
            entry=i,
            origin=self.offset is not None,
            vertices=[],
            tracks=[],
            gates=[],
            digits=[],
            photons=[],
            warnings=[],
        )
        warn = e["warnings"]
        emission = defaultdict(list)
        if not self.geo["boundary"]:
            warn.append(text("warn_boundary"))
        if self.offset is None:
            warn.append(text("warn_origin"))
        for layer, branch in self.layers.items():
            obj = getattr(self.tree, branch)
            if not obj.GetNumberOfEvents():
                warn.append(text("warn_no_gate", layer=layer))
                continue
            ancestors = {}
            for k in range(obj.GetNumberOfEvents()):
                g = obj.GetTrigger(k)
                gid = f"{layer}:{k}"
                # WCSim may write a dummy first slot even for a nonexistent detector.
                if layer not in self.active_layers:
                    require(
                        not (
                            g.GetNcherenkovdigihits()
                            or g.GetNcherenkovhittimes()
                            or g.GetNtrack()
                            or 0 < g.GetNvtxs() <= 900
                        ),
                        "no_geometry",
                        gid=gid,
                    )
                    warn.append(text("warn_empty_gate", gid=gid))
                    continue
                h = g.GetHeader()
                if not e["gates"]:
                    e.update(run=h.GetRun(), event=h.GetEvtNum())
                require((h.GetRun(), h.GetEvtNum()) == (e["run"], e["event"]), "run_mismatch", gid=gid)
                info = list(g.GetTriggerInfo())
                typ = TYPES.get(int(g.GetTriggerType()), "Unknown")
                time = info[-1] if len(info) >= 2 and typ in ("NDigits", "NDigitsTest") else None
                if time is None and g.GetNcherenkovdigihits():
                    e["origin"] = False
                    warn.append(text("warn_basis", gid=gid, type=typ))
                elif time is None and typ == "Unknown":
                    typ = text("no_digit")
                e["gates"].append(
                    dict(
                        id=gid,
                        type=typ,
                        time=time,
                        date=str(h.GetDate()),
                        info=info,
                        sub=h.GetSubEvtNumber(),
                        span=None,
                    )
                )
                for j in range(vertex_count(g.GetNvtxs(), gid, warn)):
                    v = g.Get4Vertex(j)
                    vt = v.T() * self.vertex_scale if self.vertex_scale else None
                    e["vertices"].append(
                        dict(id=f"{gid}/V{j}", pos=[v.X(), v.Y(), v.Z()], raw_time=v.T(), time=vt)
                    )
                for _, t in slots(g.GetTracks(), g.GetNtrack(), gid + "/track", warn):
                    e["tracks"].append(
                        dict(
                            id=t.GetId(),
                            gate=gid,
                            parent=t.GetParentId(),
                            flag=t.GetFlag(),
                            pdg=t.GetIpnu(),
                            E=t.GetE(),
                            m=t.GetM(),
                            p=t.GetP(),
                            time=t.GetTime(),
                            start=vec(t.GetStart),
                            stop=vec(t.GetStop),
                            direction=vec(t.GetDir),
                            process=str(t.GetCreatorProcessName()),
                        )
                    )
                times = g.GetCherenkovHitTimes()
                indices = set()
                for _, p in slots(g.GetCherenkovHits(), g.GetNcherenkovhits(), gid + "/raw", warn):
                    pid = f"{layer}:{p.GetTubeID()}"
                    start, n = p.GetTotalPe(0), p.GetTotalPe(1)
                    for ix in range(start, start + n):
                        require(
                            0 <= ix < times.GetEntriesFast() and ix not in indices and times.At(ix),
                            "photon_index",
                        )
                        indices.add(ix)
                        ph = times.At(ix)
                        raw, parent = ph.GetTruetime(), ph.GetParentSavedTrackID()
                        e["photons"].append([pid, gid, raw, None, raw, parent, ix])
                        if parent > 0 and ph.GetPhotonCreatorProcessName() == "Cerenkov":
                            emission[parent].append(emission_point(ph, self.tubes[pid]))
                        if k == 0:
                            ancestors[ix] = (pid, parent)
                require(len(indices) == g.GetNcherenkovhittimes(), "photon_count")
                qs = []
                for slot, d in slots(
                    g.GetCherenkovDigiHits(), g.GetNcherenkovdigihits(), gid + "/digit", warn
                ):
                    raw, q = d.GetT(), d.GetQ()
                    pid = f"{layer}:{d.GetTubeId()}"
                    common = raw - self.offset + time if e["origin"] else None
                    parent = None
                    if self.verify_links:
                        ids = list(d.GetPhotonIds())
                        require(
                            all(ix in ancestors and ancestors[ix][0] == pid for ix in ids),
                            "photon_pmt",
                        )
                        parent = sorted({ancestors[ix][1] for ix in ids})
                    qs.append(q)
                    e["digits"].append([pid, gid, raw, q, common, parent, slot])
                if not math.isclose(sum(qs), g.GetSumQ(), rel_tol=1e-4, abs_tol=1e-4):
                    warn.append(text("warn_charge", gid=gid))
        require(e["gates"], "no_gate")
        e["light"] = light_paths(e, emission)
        if e["vertices"] and self.vertex_scale is None:
            warn.append(text("warn_vertex_unit"))
        for series in ("digits", "photons"):
            for hit in e[series]:
                require(hit[0] in self.keys, "unknown_pmt", pid=hit[0])
                if not e["origin"]:
                    hit[4] = None
        return e
