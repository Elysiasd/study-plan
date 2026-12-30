# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["pymilvus==3.0.2", "milvus-lite==3.2.2"]
# ///
"""Run: uv run --python 3.12 filtered_search.py. Synthetic data, temporary DB only."""
from pathlib import Path
from tempfile import TemporaryDirectory

from pymilvus import MilvusClient

# D47: each vector holds two hand-made scores. No images or model required.
photos = [
    {"id": 1, "place": "valley", "vector": [9.0, 1.0]},
    {"id": 2, "place": "bay", "vector": [8.0, 2.0]},
    {"id": 3, "place": "valley", "vector": [7.0, 8.0]},
    {"id": 4, "place": "bay", "vector": [6.0, 3.0]},
    {"id": 5, "place": "valley", "vector": [1.0, 9.0]},
]

def exact(query, place):
    def score(row):
        return sum(x*y for x, y in zip(row['vector'], query))
    eligible = [p for p in photos if p['place'] == place]
    return [p['id'] for p in sorted(eligible, key=score, reverse=True)[:2]]


def run(client):
    client.create_collection(collection_name='photos', dimension=2, metric_type='IP')
    client.insert(collection_name='photos', data=photos)
    client.flush(collection_name='photos')
    for place, query in [('bay', [1., 0.]), ('valley', [0., 1.]), ('snow', [1., 0.])]:
        # Only fixed example literals below, not user-provided expressions.
        hits = client.search(collection_name='photos', data=[query], limit=2,
                             filter=f'place == "{place}"', output_fields=['place'])[0]
        got = [item['id'] for item in hits]
        gold = exact(query, place)
        print(place, '精确参照', gold, '数据库返回', got)
        assert got == gold and all(h['entity']['place'] == place for h in hits)
    unfiltered = client.search(collection_name='photos', data=[[1., 0.]], limit=2,
                               output_fields=['place'])[0]
    late = [h['id'] for h in unfiltered if h['entity']['place'] == 'bay']
    print('先截断后过滤', late, '漏掉', sorted(set(exact([1., 0.], 'bay')) - set(late)))
    assert late == [2]


if __name__ == '__main__':
    with TemporaryDirectory(prefix='infra-lab-') as folder:
        db = MilvusClient(str(Path(folder) / 'photos.db'))
        try:
            run(db)
        finally:
            db.close()
