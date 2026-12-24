"""Independent of ROOT. One source, one evaluation run, one prediction per candidate."""

import math
from copy import deepcopy
from collections import Counter, defaultdict

from messages import Problem, text


def require(ok, reason, **values):
    if not ok:
        raise Problem(reason, **values)


def finite(x):
    return type(x) in (int, float) and math.isfinite(x)




def track_groups(event):
    by_id = defaultdict(list)
    for t in event["tracks"]:
        if t["id"] > 0 and t.get("flag", 0) == 0:
            group = by_id[t["id"]]
            if group and all(group[0].get(k) == v for k, v in t.items() if k != "gate"):
                continue  # identical truth copied to another layer
            group.append(t)
    return by_id


DECAYS = {"Decay", "DecayWithSpin", "RadioactiveDecay", "MuonicAtomDecay"}


def decay_vertices(event):
    """Only direct decay products with unambiguous IDs at the same saved vertex."""
    unique = {k: g[0] for k, g in track_groups(event).items() if len(g) == 1}
    groups = defaultdict(list)
    for t in unique.values():
        if t["process"] in DECAYS and t["parent"] in unique and t["parent"] != t["id"]:
            groups[t["parent"]].append(t)
    result = []
    for tid, daughters in groups.items():
        parent = unique[tid]
        vertex = daughters[0]["start"]
        if not parent.get("stop") or any(
            math.dist(vertex, point) > 0.01
            for point in [parent["stop"], *(t["start"] for t in daughters)]
        ):
            event["warnings"].append(text("warn_family", tid=tid))
            continue
        result.append(dict(parent=tid, children=[t["id"] for t in daughters], center=vertex,
                           time=daughters[0]["time"], pdg=parent["pdg"]))
    return sorted(result, key=lambda row: row["time"])


def particle_summary(event):
    """Summarize saved daughters only. A generated final state is not a decay tag."""
    tracks = [g[0] for g in track_groups(event).values() if len(g) == 1]
    by_id = {t["id"]: t for t in tracks}
    incoming = [t["pdg"] for t in event["tracks"] if t.get("flag") == -1]
    primary = [t["pdg"] for t in tracks if t["parent"] == 0 and t["process"] not in DECAYS]
    decays = defaultdict(list)
    for t in tracks:
        if t["process"] in DECAYS:
            parent = t["parent"]
            if parent in by_id and parent != t["id"]:
                decays[parent].append(t["pdg"])
            else:
                # Missing parents cannot be combined into a single decay.
                decays[-t["id"]].append(t["pdg"])
    return dict(
        incoming=incoming,
        primary=primary,
        saved=list(dict.fromkeys(t["pdg"] for t in tracks)),
        decays=[
            dict(parent=by_id[tid]["pdg"] if tid > 0 else None, children=sorted(pdgs, key=abs))
            for tid, pdgs in decays.items()
        ],
    )


def michel(event):
    """Only a signed mu -> e decay with uniquely identified saved tracks."""
    by_id = track_groups(event)
    found = []
    for tid, tracks in by_id.items():
        t = tracks[0]
        if len(tracks) != 1:
            event["warnings"].append(text("warn_duplicate", tid=tid))
            continue
        parents = by_id.get(t["parent"], [])
        if (
            abs(t["pdg"]) == 11
            and t["process"] in ("Decay", "DecayWithSpin")
            and len(parents) == 1
            and parents[0]["pdg"] == (13 if t["pdg"] > 0 else -13)
        ):
            found.append(tid)
        elif abs(t["pdg"]) == 11 and t["process"] in ("Decay", "DecayWithSpin") and len(parents) != 1:
            event["warnings"].append(text("warn_orphan", tid=tid))
    return found




def true_signals(e, truth_complete=False):
    """Truth of delayed electrons only. No classification results."""
    e["signals"] = michel(e)
    e["truthComplete"] = truth_complete
    e["candidates"] = []
    e["diagnosis"] = [
        dict(tid=tid, contributions=dict(Counter(
            h[1] for h in e["digits"] if isinstance(h[5], list) and tid in h[5])))
        for tid in e["signals"]]
    return e


