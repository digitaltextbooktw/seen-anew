from pathlib import Path
import json
root=Path('artifacts/model-review')
scope={'__file__':str(root/'render-models.py')}
exec((root/'render-models.py').read_text(encoding='utf-8').split('\nbefore=json.loads')[0],scope)
item=next(a for a in json.loads((root/'pigeon-after.json').read_text(encoding='utf-8')) if a['id']=='bird')
scope['sheet']([(item, item['name'], angle) for angle in [-0.65,0.9,2.5]], 'pigeon-preview.png', 3, '鴿子 / 三個角度')
