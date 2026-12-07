from pathlib import Path
import json
root = Path(__file__).resolve().parent
scope = {'__file__': str(root / 'render-models.py')}
exec((root / 'render-models.py').read_text(encoding='utf-8').split('\nbefore=json.loads')[0], scope)
ids = ['cake', 'spoon', 'fork', 'chopsticks', 'rice', 'hospital', 'schoolbag']
for version in ['before', 'after']:
    source = root / f'meal-{version}.json'
    if not source.exists(): continue
    items = json.loads(source.read_text(encoding='utf-8'))
    selected = [next(a for a in items if a['id'] == key) for key in ids]
    scope['sheet']([(a, a['name'], angle) for a in selected for angle in [0.6, 3.74]], f'meal-{version}.png', 4, '造型檢查 / 正面與背面')
