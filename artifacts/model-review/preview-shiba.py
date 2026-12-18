from pathlib import Path
import json
root=Path('artifacts/model-review')
scope={'__file__':str(root/'render-models.py')}
exec((root/'render-models.py').read_text(encoding='utf-8').split('\nbefore=json.loads')[0],scope)
items=json.loads((root/'shiba-after.json').read_text(encoding='utf-8'))
scope['sheet']([(a, '柴犬 / '+a['pose'], angle) for a in items if a['id']=='dog' for angle in [-0.65, 0.9, 2.5]], 'shiba-preview.png', 3, '柴犬 / 行走與坐姿 · 三個角度')
