"""Offline triangle rasterizer, not a browser capture or a WebGL appearance test."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).parent
FONT = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 17)
SMALL = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 13)

def render(item, size=240, angle=0.6):
    faces = item['faces']
    v = np.array([f[:3] for f in faces], dtype=float)
    colors = np.array([f[3] for f in faces], dtype=float)
    ca, sa, ct, st = np.cos(angle), np.sin(angle), np.cos(0.3), np.sin(0.3)
    rotation = np.array([[ca,0,sa],[st*sa,ct,-st*ca],[-ct*sa,st,ct*ca]])
    v = v @ rotation.T
    normal = np.cross(v[:,1]-v[:,0], v[:,2]-v[:,0])
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-12)
    light = np.array([0.4,0.75,0.6]); light /= np.linalg.norm(light)
    shade = 0.65 + np.maximum(normal @ light,0) * 0.35
    colors = np.clip(colors * shade[:,None],0,255).astype(np.uint8)
    lo, hi = v.min(axis=(0,1)), v.max(axis=(0,1))
    scale = size * 0.76 / max(hi[0]-lo[0], hi[1]-lo[1])
    v[:,:,0] = (v[:,:,0] - (lo[0]+hi[0])/2) * scale + size/2
    v[:,:,1] = -(v[:,:,1] - (lo[1]+hi[1])/2) * scale + size/2
    img = np.full((size,size,3), 250, dtype=np.uint8)
    depth = np.full((size,size), -np.inf)
    for tri, color in zip(v,colors):
        x0,y0,z0 = tri[0]; x1,y1,z1 = tri[1]; x2,y2,z2 = tri[2]
        den = (y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(den)<1e-8: continue
        xmin=max(0,int(np.floor(tri[:,0].min()))); xmax=min(size-1,int(np.ceil(tri[:,0].max())))
        ymin=max(0,int(np.floor(tri[:,1].min()))); ymax=min(size-1,int(np.ceil(tri[:,1].max())))
        yy,xx = np.mgrid[ymin:ymax+1,xmin:xmax+1]
        a=((y1-y2)*(xx-x2)+(x2-x1)*(yy-y2))/den
        b=((y2-y0)*(xx-x2)+(x0-x2)*(yy-y2))/den
        c=1-a-b
        z=a*z0+b*z1+c*z2
        region=depth[ymin:ymax+1,xmin:xmax+1]
        mask=(a>=-1e-6)&(b>=-1e-6)&(c>=-1e-6)&(z>region)
        region[mask]=z[mask]
        img[ymin:ymax+1,xmin:xmax+1][mask]=color
    return Image.fromarray(img)

def sheet(items, filename, columns, title):
    cell, height = 240, 280
    rows=(len(items)+columns-1)//columns
    image=Image.new('RGB',(columns*cell,rows*height+64),'#fafafa')
    d=ImageDraw.Draw(image)
    d.text((20,18),title,font=FONT,fill='#303c40')
    for i,(item,label,angle) in enumerate(items):
        x=(i%columns)*cell; y=(i//columns)*height+64
        image.paste(render(item,cell,angle),(x,y))
        d.text((x+15,y+240),label,font=SMALL,fill='#515d61')
    image.save(ROOT/filename)

before=json.loads((ROOT/'before.json').read_text(encoding='utf-8'))
after=json.loads((ROOT/'after.json').read_text(encoding='utf-8'))
first={}
for a in after: first.setdefault(a['id'],a)
sheet([(a,a['name'],-0.65 if a['id'] in ['cat','dog','bird','fish'] else 0.6) for a in first.values()],'catalog-after.png',6,'LOW POLY / 38 個素材 · 離線幾何預覽')
selected=['cat','dog','person','kid','fish','bird','broccoli','toast','apple','banana','sofa','chair']
pairs=[]
for name in selected:
    for source,label in [(before,'修改前'),(after,'修改後')]:
        a=next(a for a in source if a['id']==name)
        pairs.append((a,a['name']+' / '+label,-0.65 if name in ['cat','dog','bird','fish'] else 0.6))
sheet(pairs,'before-after.png',4,'造型比較 / 相同離線光線 · 每組左為原版、右為新版')
poses=[a for a in after if a['pose']]
sheet([(a,a['name']+' / '+a['pose'],angle) for a in poses for angle in [0.6,-0.8]],'poses-after.png',4,'人物與動物 / 姿勢與兩側視角')
print('Rendered catalog-after.png, before-after.png, poses-after.png')
