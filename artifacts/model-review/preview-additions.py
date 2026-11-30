"""Generate this update's geometry previews without opening a browser."""
from pathlib import Path
import json
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent
renderer = root / 'render-models.py'
scope = {'__file__': str(renderer)}
exec(renderer.read_text(encoding='utf-8').split('\nbefore=json.loads')[0], scope)
items = json.loads((root / 'additions-update.json').read_text(encoding='utf-8'))
choices = [
    ('book', 'closed', '書 / 闔上', 0.6),
    ('book', 'open', '書 / 打開', 0.35),
    ('bowl', None, '鐵碗', 0.6),
    ('bus', None, '公車', -0.65),
    ('car', None, '汽車', -0.65),
    ('motorcycle', None, '摩托車', -0.65),
]
for reverse in [False, True]:
    sheet = Image.new('RGB', (1260, 960), '#fafafa')
    draw = ImageDraw.Draw(sheet)
    title = '新增素材與狀態 / 離線幾何預覽' + (' / 背面檢查' if reverse else '')
    draw.text((24, 18), title, font=scope['FONT'], fill='#39464b')
    for i, (asset_id, pose, label, angle) in enumerate(choices):
        item = next(a for a in items if a['id'] == asset_id and a['pose'] == pose)
        x = (i % 3) * 420
        y = (i // 3) * 450 + 55
        sheet.paste(scope['render'](item, 420, angle + 3.14159 if reverse else angle), (x, y))
        draw.text((x + 24, y + 412), label, font=scope['FONT'], fill='#39464b')
    sheet.save(root / ('additions-back.png' if reverse else 'additions-preview.png'))
print('Front and reverse model sheets generated')
