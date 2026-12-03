# 길드 홀 소품: Quaternius Fantasy Props MegaKit(CC0, git 제외 assets/quaternius)에서 쓰는 것만 assets/q3d/props로.
# 툰 재질은 바탕색만 쓰므로 노멀 · ORM 텍스처 참조를 지우고, 바탕색 트림 텍스처는 1024 JPG로 줄인다.
# 실행: python3 -I inc/pix3d/build_props.py
import json, os, shutil, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'assets/quaternius/fantasy-props-megakit')
OUT = os.path.join(ROOT, 'assets/q3d/props')
NAMES = ['Table_Large', 'Chair_1', 'Stool', 'Bench', 'Bookcase_2', 'Shelf_Simple', 'Shelf_Small_Bottles', 'Chest_Wood', 'Crate_Wooden', 'Barrel', 'Barrel_Apples', 'Mug',
         'CandleStick_Triple', 'Candle_1', 'Chandelier', 'Lantern_Wall', 'Scroll_1', 'Scroll_2', 'Book_Stack_1', 'BookStand', 'Banner_1', 'Banner_2', 'WeaponStand', 'Dummy',
         'Coin_Pile', 'Potion_1', 'Vase_2', 'Table_Plate', 'Bottle_1', 'Peg_Rack', 'Shield_Wooden', 'Sword_Bronze', 'Workbench', 'Pouch_Large', 'Cauldron']
os.makedirs(OUT, exist_ok=True)
tex = set()
for n in NAMES:
    g = os.path.join(SRC, 'Exports/glTF', n + '.gltf')
    j = json.load(open(g))
    for m in j.get('materials', []):
        m.pop('normalTexture', None); m.pop('occlusionTexture', None)
        p = m.get('pbrMetallicRoughness', {}); p.pop('metallicRoughnessTexture', None)
    for im in j.get('images', []):
        u = im.get('uri', '')
        if u.endswith('_BaseColor.png'): im['uri'] = u.replace('.png', '.jpg'); tex.add(u)
    json.dump(j, open(os.path.join(OUT, n + '.gltf'), 'w'))
    for b in j.get('buffers', []): shutil.copy(os.path.join(SRC, 'Exports/glTF', b['uri']), OUT)
for u in tex:
    Image.open(os.path.join(SRC, 'Textures', u)).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, u.replace('.png', '.jpg')), quality=88)
shutil.copy(os.path.join(SRC, 'License_Standard.txt'), os.path.join(OUT, 'License_Standard.txt'))
print(len(NAMES), 'props', sorted(tex))
