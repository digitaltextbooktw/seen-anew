from pathlib import Path
import json
root=Path('artifacts/model-review')
scope={'__file__':str(root/'render-models.py')}
exec((root/'render-models.py').read_text(encoding='utf-8').split('\nbefore=json.loads')[0],scope)
item=next(a for a in json.loads((root/'icecream-after.json').read_text(encoding='utf-8')) if a['id']=='softserve')
scope['sheet']([(item,item['name'],angle) for angle in [0.6,2.5,4.3]],'icecream-preview.png',3,'霜淇淋 / 三個角度')
