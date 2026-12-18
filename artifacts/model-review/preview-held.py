from pathlib import Path
import json
root=Path('artifacts/model-review')
scope={'__file__':str(root/'render-models.py')}
exec((root/'render-models.py').read_text(encoding='utf-8').split('\nbefore=json.loads')[0],scope)
items=json.loads((root/'held-audit.json').read_text(encoding='utf-8'))
scope['sheet']([(a,a['name'],0.3) for a in items],'held-audit.png',3,'新增素材手持檢查 / 大人右手、小孩左手')
