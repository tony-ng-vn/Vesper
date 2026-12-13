"""Summarize disposable two-worker profiles without reading any guest data."""
import json
import math
import sys
from pathlib import Path
from statistics import median

# A transaction encloses other operations, so exclude it from SQL call totals.
CATEGORIES = ('begin', 'lock', 'archive', 'commit', 'exchange', 'receive', 'other')


def quantile(values, p):
    return sorted(values)[math.ceil(len(values) * p) - 1]


def worker(root):
    workers = [json.loads((root / f'probe-{i}.json').read_text()) for i in (0, 1)]

    def combine(key):
        if any(w.get(key) is None for w in workers):
            return None
        return sum(w[key] for w in workers)

    def total(field):
        return sum(w.get(k, {}).get(field, 0) for w in workers for k in CATEGORIES)

    return {
        'cpuMs': combine('cpu'),
        'pgCpuMs': combine('backendMs'),
        'wallMs': max(w['wall'] for w in workers),
        'peakWorkerKiB': max(w['peakKiB'] for w in workers),
        'tx': sum(w.get('transaction', {}).get('calls', 0) for w in workers),
        'sql': total('calls'),
        'over20sql': total('over20'),
        'writes': sum(w.get('exchange', {}).get('calls', 0) for w in workers),
        'bytes': total('sent') + total('received'),
        'sent': total('sent'),
        'received': total('received'),
        'exchangeBytes': sum(w.get('exchange', {}).get('sent', 0) for w in workers),
        **{k + 'P95': [w.get(k, {}).get('p95') for w in workers]
           for k in ('exchange', 'lock', 'transaction')},
    }


def parse(name):
    root = Path(name)
    logs = (root / 'events.log').read_text().splitlines()
    for line in logs:
        if any(msg in line for msg in (
            'periodic PostgreSQL delivery', 'transaction failed', 'Database connection lost'
        )):
            raise ValueError(f'Check the worker log at {root}/events.log')
    files = list(root.glob('season-party-*.json'))
    if not files:
        events = [json.loads(s) for s in logs if s.startswith('{"name"')]
        if len(events) != 1:
            raise ValueError(f'Missing or ambiguous visit at {root}')
        return {'run': root.name, **events[0]}
    if len(files) != 1:
        raise ValueError(f'Expected one season at {root}')
    raw = json.loads(files[0].read_text())
    assert raw['errors'] == [] and raw['idleUpdates'] == 0
    assert raw['denied'] == raw['tables'] and raw['reviews'] == 12 * raw['tables']
    timing = raw['response']
    values = raw['responseMs']
    assert len(values) == timing['n'] == raw['acts']
    for label, p in [('p50', .5), ('p95', .95), ('p99', .99), ('max', 1)]:
        assert quantile(values, p) == timing[label], label
    audit = raw['audit']
    assert audit['checkedOwners'] == raw['reviews']
    assert audit['uniqueMatches'] == raw['matches']
    assert audit['ownerLinks'] >= 2 * raw['matches']
    assert audit['publicGalleries'] >= 2 * raw['reviews']
    phases = raw['phases']
    assert sum(r['total'] for r in phases.values()) == raw['total']['total']
    out = {
        'run': root.name,
        **{key: raw[key] for key in (
            'size', 'tables', 'matches', 'acts', 'duplicates', 'reviews',
            'denied', 'idleUpdates', 'audit'
        )},
        **{key: timing[key] for key in ('p50', 'p95', 'p99', 'max')},
        'admissionMs': phases['admission']['ms'],
        'competitionMs': phases['competition']['ms'],
        'socketBytes': raw['total']['total'],
        'competitionBytes': phases['competition']['total'],
        'admissionBytes': phases['admission']['total'],
        'postgameMs': phases['archives']['ms'],
        'over20': sum(x > 20 for x in values),
        'over500': sum(x > 500 for x in values),
        **worker(root),
    }
    for line in logs:
        if line.startswith('{"prior":'):
            prior = json.loads(line)
            out['packedInput'] = prior['stored']
            out['priorInput'] = prior['unpacked']
    out['decisionsPerSecond'] = round(1000 * out['acts'] / out['competitionMs'], 3)
    for metric in ('cpuMs', 'pgCpuMs', 'bytes', 'socketBytes', 'competitionBytes', 'competitionMs', 'sql'):
        out[metric + 'PerAction'] = (
            round(out[metric] / out['acts'], 3) if out.get(metric) is not None else None
        )
    return out


def compare(names):
    rows = [parse(n) for n in names]
    summary = {}
    for key in (
        'p50', 'p95', 'p99', 'cpuMsPerAction', 'pgCpuMsPerAction', 'bytesPerAction',
        'sqlPerAction', 'socketBytesPerAction', 'competitionBytesPerAction',
        'competitionMsPerAction', 'decisionsPerSecond',
        'admissionMs', 'peakWorkerKiB'
    ):
        values = [r[key] for r in rows if r.get(key) is not None]
        if values:
            summary[key] = round(median(values), 3)
    return {'rows': rows, 'median': summary}


if __name__ == '__main__':
    if len(sys.argv) < 2 or not __debug__:
        sys.exit('Use python3 storage-summary.py VISIT_DIR [VISIT_DIR ...] with assertions enabled.')
    print(json.dumps(compare(sys.argv[1:]), separators=(',', ':')))
