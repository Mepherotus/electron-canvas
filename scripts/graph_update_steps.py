#!/usr/bin/env python3
"""
@module scripts/graph_update_steps.py — Deterministic Python steps of the keyless semantic Graphify refresh, run by `scripts/graph-semantic.mjs` with Graphify's own interpreter.
@scope Owns the `prepare`, `merge` and `finalize` subcommands: incremental detection, semantic cache lookup and save, chunk merging, clustering, manifest stamping, the list of unlabeled communities and the label file.
@anti-scope Must never call an LLM, never read or write outside the working directory and `graphify-out/`, never pass `force=True` to `to_json`, and never accept a semantic node for a `docs/generated/` file.
@invariants
- WHEN `prepare` runs, THE steps module SHALL list only changed, uncached, non-generated documents in `graphify-out/.graphify_uncached.txt`.
- WHEN `merge` reads a chunk, THE steps module SHALL drop nodes and edges of `docs/generated/` files, so those indexes stay on the AST tier.
- WHEN a chunk reports fewer lines read than a file has, THE steps module SHALL cache it as partial and leave it unstamped, so the next run retries it.
- WHEN more than half of the expected chunks are missing or invalid, or the chunks hold no nodes at all for a non-empty uncached list, THE steps module SHALL exit 1 without changing `graph.json`.
- WHEN some uncached files got no nodes, THE steps module SHALL print a warning and continue, because a file can legitimately yield nothing.
- WHEN `to_json` refuses to shrink the graph, THE steps module SHALL restore `graph.json` and exit 1.
- WHEN a changed document is re-extracted, THE steps module SHALL retire only that document's saved semantic nodes before `to_json`, so its guard still protects every unchanged file.
- WHEN a file listed in `deleted_files` is absent from disk under `ROOT`, THE steps module SHALL retire all its saved nodes of any origin before `to_json`, so a real deletion passes the armed guard.
- WHEN `finalize` runs, THE steps module SHALL keep existing labels, add only non-empty new labels, and record node-to-label assignments for curated names, never for hub fallback names.
- WHEN `finalize` leaves any community unlabeled, THE steps module SHALL keep the labels it applied, record the remaining count in the status file and exit 1, so `finalized` is never reported.
- WHEN `prepare` finds an unlabeled community with at least `CARRY_SHARE` of its nodes under one recorded label, THE steps module SHALL reuse that label unless another community already holds it, so each name stays on one community.
@see ./graph-semantic.mjs
@see ./graphify-daemon.mjs
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = Path('graphify-out')
GRAPH = OUT / 'graph.json'
STATUS = OUT / '.graphify_update_status.json'
INCREMENTAL = OUT / '.graphify_incremental.json'
CACHED = OUT / '.graphify_cached.json'
UNCACHED = OUT / '.graphify_uncached.txt'
PARTIAL = OUT / '.graphify_partial.txt'
UNLABELED = OUT / '.graphify_unlabeled.json'
LABELS = OUT / '.graphify_labels.json'
LABELS_NEW = OUT / '.graphify_labels_new.json'
NODE_LABELS = OUT / '.graphify_node_labels.json'
SPEC = '.agent/skills/graphify-update/references/extraction-spec.md'
SEMANTIC_TYPES = ('document', 'paper', 'image')
MIN_COMMUNITY_SIZE = 3
SAMPLE_LABELS = 12
CARRY_SHARE = 0.6


def read_json(path, fallback):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else fallback


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')


def lines_of(path):
    return [line.strip() for line in path.read_text(encoding='utf-8').splitlines() if line.strip()] if path.exists() else []


def chunk_paths():
    return sorted(OUT.glob('.graphify_chunk_*.json'))


def is_generated(source):
    return 'docs/generated/' in str(source or '').replace('\\', '/')


def spec_path():
    return str(Path(SPEC).resolve())


def set_status(state, uncached=0, unlabeled=0):
    write_json(STATUS, {'state': state, 'uncached': uncached, 'unlabeled': unlabeled})
    print(f'[graph:update] state={state} uncached={uncached} unlabeled={unlabeled}')


def is_placeholder(name):
    return not name or bool(re.fullmatch(r'Community \d+', name))


def community_nodes():
    members = {}
    for node in read_json(GRAPH, {'nodes': []}).get('nodes', []):
        if node.get('community') is not None:
            members.setdefault(node['community'], []).append(node)
    return members


def is_hub_name(name, nodes):
    """Graphify's fallback names a community after a member node or its file, so such a name was never curated."""
    return any(
        name in (str(n.get('label') or n.get('id')).removesuffix('()'), Path(str(n.get('source_file') or '')).name)
        for n in nodes
    )


def record_node_labels():
    """Maps nodes to curated labels, so `carry_labels` can find a name after re-clustering renumbers communities."""
    members = community_nodes()
    labels = read_json(LABELS, {})
    current = {n['id'] for nodes in members.values() for n in nodes}
    recorded = {k: v for k, v in read_json(NODE_LABELS, {}).items() if k in current}
    for cid, nodes in members.items():
        name = labels.get(str(cid))
        if not is_placeholder(name) and not is_hub_name(name, nodes):
            recorded.update({n['id']: name for n in nodes})
    write_json(NODE_LABELS, recorded)


def carry_labels():
    """Restores recorded labels on unlabeled communities that kept a clear majority of their nodes; spends no tokens."""
    recorded = read_json(NODE_LABELS, {})
    labels = read_json(LABELS, {})
    members = community_nodes()
    used = {name for cid, name in labels.items() if int(cid) in members}
    carried = 0
    for cid, nodes in sorted(members.items(), key=lambda item: -len(item[1])):
        if len(nodes) < MIN_COMMUNITY_SIZE or not is_placeholder(labels.get(str(cid))):
            continue
        counts = {}
        for node in nodes:
            name = recorded.get(node['id'])
            if name:
                counts[name] = counts.get(name, 0) + 1
        if not counts:
            continue
        name = max(sorted(counts), key=counts.get)
        if counts[name] / len(nodes) >= CARRY_SHARE and name not in used:
            labels[str(cid)] = name
            used.add(name)
            carried += 1
    if carried:
        write_json(LABELS, labels)
    print(f'[graph:update] carried {carried} label(s) over re-clustering')
    return carried


def unlabeled_communities():
    """Communities of at least MIN_COMMUNITY_SIZE nodes with no label, or only a placeholder."""
    labels = read_json(LABELS, {})
    result = []
    for cid, nodes in sorted(community_nodes().items()):
        if len(nodes) >= MIN_COMMUNITY_SIZE and is_placeholder(labels.get(str(cid))):
            names = sorted(str(n.get('label') or n.get('id')) for n in nodes)
            result.append({'id': cid, 'size': len(nodes), 'sample': names[:SAMPLE_LABELS]})
    return result


def prepare():
    from graphify.cache import check_semantic_cache
    from graphify.detect import detect_incremental
    from graphify.paths import out_path
    from graphify.watch import _read_build_excludes, _read_build_gitignore

    result = detect_incremental(
        Path('.'),
        extra_excludes=_read_build_excludes(out_path()),
        gitignore=_read_build_gitignore(out_path()),
    )
    write_json(INCREMENTAL, result)
    new_files = result.get('new_files', {})
    changed = [f for kind in SEMANTIC_TYPES for f in new_files.get(kind, []) if not is_generated(f)]
    nodes, edges, hyperedges, uncached = check_semantic_cache(changed, root='.', prompt_file=spec_path())
    if nodes or edges or hyperedges:
        write_json(CACHED, {'nodes': nodes, 'edges': edges, 'hyperedges': hyperedges})
    else:
        CACHED.unlink(missing_ok=True)
    UNCACHED.write_text('\n'.join(uncached), encoding='utf-8')
    for stale in [*chunk_paths(), PARTIAL, LABELS_NEW]:
        stale.unlink(missing_ok=True)
    carry_labels()
    set_status('prepared', uncached=len(uncached), unlabeled=len(unlabeled_communities()))


def load_chunks(expected):
    """Returns the merged valid chunks and the chunk count that failed to parse."""
    merged = {'nodes': [], 'edges': [], 'hyperedges': [], 'coverage': {}}
    paths = chunk_paths()
    invalid = 0
    for path in paths:
        try:
            chunk = json.loads(path.read_text(encoding='utf-8'))
            if not isinstance(chunk.get('nodes'), list) or not isinstance(chunk.get('edges'), list):
                raise ValueError('nodes or edges missing')
        except (ValueError, AttributeError) as err:
            print(f'[graph:update] WARNING: {path.name} is invalid: {err}')
            invalid += 1
            continue
        merged['nodes'] += [n for n in chunk['nodes'] if not is_generated(n.get('source_file'))]
        merged['edges'] += [e for e in chunk['edges'] if not is_generated(e.get('source_file'))]
        merged['hyperedges'] += chunk.get('hyperedges', [])
        for source, count in (chunk.get('coverage') or {}).items():
            merged['coverage'][source] = max(merged['coverage'].get(source, 0), int(count))
    if expected and (not paths or invalid * 2 > len(paths)):
        print(f'[graph:update] ERROR: {len(paths)} chunk(s) found, {invalid} invalid, for {expected} file(s).')
        sys.exit(1)
    return merged


def partly_read(coverage):
    partial = []
    for source, count in sorted(coverage.items()):
        path = Path(source)
        if not path.is_file():
            continue
        with path.open(encoding='utf-8', errors='replace') as handle:
            total = sum(1 for _ in handle)
        if total and count < total:
            print(f'[graph:update] WARNING: {source}: read {count} of {total} lines')
            partial.append(source)
    return partial


def relative(source):
    path = Path(str(source or ''))
    try:
        return (ROOT / path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return path.as_posix()


def write_graph(graph, communities, labels, replaced, deleted):
    """Writes through `to_json` with its guard armed, after retiring saved semantic nodes of `replaced` files and all saved nodes of files gone from disk."""
    from graphify.export import to_json

    original = GRAPH.read_bytes()
    saved = json.loads(original)
    gone = {relative(f) for f in deleted if not (ROOT / relative(f)).exists()}

    def survives(node):
        source = relative(node.get('source_file'))
        return source not in gone and (node.get('_origin') == 'ast' or source not in replaced)

    kept = [n for n in saved['nodes'] if survives(n)]
    if len(kept) < len(saved['nodes']):
        print(f'[graph:update] retired {len(saved["nodes"]) - len(kept)} saved node(s) of {len(replaced)} replaced file(s)')
        write_json(GRAPH, {**saved, 'nodes': kept})
    wrote = False
    try:
        wrote = to_json(graph, communities, str(GRAPH), community_labels=labels)
    finally:
        if not wrote:
            GRAPH.write_bytes(original)
    return wrote


def merge():
    from graphify.build import build_merge
    from graphify.cache import save_semantic_cache
    from graphify.cli import _stamped_manifest_files
    from graphify.cluster import cluster, remap_communities_to_previous
    from graphify.detect import save_manifest

    uncached = lines_of(UNCACHED)
    fresh = load_chunks(len(uncached))
    if uncached and not fresh['nodes']:
        print(f'[graph:update] ERROR: extraction produced no nodes for {len(uncached)} file(s)')
        sys.exit(1)
    extracted_files = {relative(n.get('source_file')) for n in fresh['nodes']}
    missed = [f for f in uncached if relative(f) not in extracted_files]
    if missed:
        print(f'[graph:update] WARNING: no nodes for {len(missed)} of {len(uncached)} file(s): {", ".join(missed[:5])}')
    partial = partly_read(fresh['coverage'])
    PARTIAL.write_text('\n'.join(partial), encoding='utf-8')
    saved = save_semantic_cache(
        fresh['nodes'], fresh['edges'], fresh['hyperedges'], root='.',
        allowed_source_files=uncached, prompt_file=spec_path(), partial_source_files=partial,
    )
    print(f'[graph:update] cached {saved} file(s)')

    cached = read_json(CACHED, {'nodes': [], 'edges': [], 'hyperedges': []})
    seen = set()
    nodes = []
    for node in [*cached['nodes'], *fresh['nodes']]:
        if node['id'] not in seen:
            seen.add(node['id'])
            node.setdefault('_origin', 'semantic')
            nodes.append(node)
    edges = [*cached['edges'], *fresh['edges']]
    for edge in edges:
        edge.setdefault('_origin', 'semantic')
    extraction = {'nodes': nodes, 'edges': edges, 'hyperedges': [*cached.get('hyperedges', []), *fresh['hyperedges']]}

    incremental = read_json(INCREMENTAL, {'files': {}, 'new_files': {}, 'deleted_files': []})
    deleted = list(incremental.get('deleted_files', []))
    if nodes or edges or deleted:
        previous = json.loads(GRAPH.read_text(encoding='utf-8'))
        graph = build_merge(
            [extraction], graph_path=str(GRAPH), prune_sources=deleted or None, root='.',
            directed=bool(previous.get('directed', False)),
        )
        communities = remap_communities_to_previous(
            cluster(graph),
            {n['id']: n['community'] for n in previous['nodes'] if n.get('community') is not None},
        )
        labels = {int(k): v for k, v in read_json(LABELS, {}).items()}
        dispatched = {f for kind in SEMANTIC_TYPES for f in incremental.get('new_files', {}).get(kind, []) if not is_generated(f)}
        extracted = {relative(n.get('source_file')) for n in nodes}
        replaced = {relative(f) for f in deleted} | ({relative(f) for f in dispatched} & extracted)
        if not write_graph(graph, communities, labels, replaced, deleted):
            print('[graph:update] ERROR: refused to shrink graph.json.')
            sys.exit(1)
        print(f'[graph:update] merged: {graph.number_of_nodes()} nodes, {graph.number_of_edges()} edges')

        manifest = _stamped_manifest_files(incremental['files'], extraction, Path('.'), partial_source_files=set(partial))
        stamped = {f for files in manifest.values() for f in files}
        scan = {f for files in incremental['files'].values() for f in files}
        save_manifest(manifest, root='.', scan_corpus=scan, clear_semantic=(dispatched - stamped) or None)

    pending = unlabeled_communities()
    write_json(UNLABELED, pending)
    set_status('labels' if pending else 'merged', unlabeled=len(pending))


def finalize():
    from graphify.cluster import community_member_sigs

    labels = read_json(LABELS, {})
    fresh = read_json(LABELS_NEW, {})
    added = 0
    for cid, name in fresh.items():
        if isinstance(name, str) and name.strip():
            labels[str(cid)] = name.strip()
            added += 1
    write_json(LABELS, labels)
    record_node_labels()
    communities = {int(cid): [n['id'] for n in nodes] for cid, nodes in community_nodes().items()}
    signatures = community_member_sigs(communities)
    write_json(LABELS.with_name(LABELS.name + '.sig'), {str(k): v for k, v in signatures.items()})
    for temp in [*chunk_paths(), INCREMENTAL, CACHED, UNCACHED, PARTIAL, UNLABELED, LABELS_NEW]:
        temp.unlink(missing_ok=True)
    remaining = unlabeled_communities()
    print(f'[graph:update] applied {added} new label(s)')
    if remaining:
        set_status('labels', unlabeled=len(remaining))
        print(f'[graph:update] ERROR: {len(remaining)} communit(ies) still have no label')
        sys.exit(1)
    set_status('labelled', unlabeled=0)


STEPS = {'prepare': prepare, 'merge': merge, 'finalize': finalize}

if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] not in STEPS:
        print(f'Usage: graph_update_steps.py {"|".join(STEPS)}', file=sys.stderr)
        sys.exit(2)
    STEPS[sys.argv[1]]()
