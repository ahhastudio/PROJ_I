# pix3d 영웅: Universal Base 몸(머리만) + 판타지 옷 부위(농부 · 레인저) + 머리 모양 + 칼 · 지팡이 + UAL 동작 → hero_m.glb / hero_f.glb
# blender -b --python build.py -- OUT.glb Male|Female
import bpy, bmesh, sys, math, re
from mathutils import Vector, Matrix
Q = '/mnt/d/PROJ_I/inc/assets/quaternius/'
BASE = Q + 'universal-base-characters/Universal Base Characters[Standard]/'
OUTF = Q + 'modular-character-outfits-fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/'
HAIR = BASE + 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/'
WPN = Q + 'lowpoly-medieval-weapons/FBX/'
args = sys.argv[sys.argv.index('--') + 1:]; OUT, SEX = args[0], args[1]
KEEP = {'Idle_Loop': 'Idle', 'Sword_Idle': 'Idle_Weapon', 'Walk_Loop': 'Walk', 'Jog_Fwd_Loop': 'Run', 'Sword_Attack': 'Sword_Attack',
        'Spell_Simple_Shoot': 'Spell', 'Spell_Simple_Idle_Loop': 'Spell_Idle', 'Hit_Chest': 'Hit', 'Death01': 'Death',
        'Pistol_Shoot': 'Bow_Shoot', 'Pistol_Aim_Neutral': 'Bow_Idle', 'Punch_Jab': 'Punch'}  # 활: UAL에 활 동작이 없어 팔을 뻗는 사격 동작으로
HAIRS = ['Hair_Buns', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_SimpleParted'] + (['Hair_Beard'] if SEX == 'Male' else [])
TEX = 512

bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(f):
    before = set(bpy.data.objects)
    (bpy.ops.import_scene.fbx if f.endswith('.fbx') else bpy.ops.import_scene.gltf)(filepath=f)
    return [o for o in bpy.data.objects if o not in before]
body = imp(BASE + f'Base Characters/Godot - UE/Superhero_{SEX}_FullBody.gltf'); arm = next(o for o in body if o.type == 'ARMATURE'); arm.name = 'Hero'
parts = {}
for kind in ('Peasant', 'Ranger'):
    for o in imp(OUTF + f'{SEX}_{kind}.gltf'):
        if o.type == 'MESH' and not o.name.startswith('Icosphere'): parts[re.sub(r'^(Male|Female)_', '', o.name).replace('Feet_Boots', 'Feet').replace('Pauldrons', 'Pauldron')] = o
for h in HAIRS:
    for o in imp(HAIR + h + '.gltf'):
        if o.type == 'MESH' and not o.name.startswith('Icosphere'): parts[h] = o
for o in body:
    if o.type == 'MESH' and not o.name.startswith('Icosphere'): parts['Skin_Head' if o.name.lower().startswith('superhero') else o.name.split('.')[0]] = o
imp(Q + 'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb')
for n, o in parts.items():
    for m in o.modifiers:
        if m.type == 'ARMATURE': m.object = arm
    mw = o.matrix_world.copy(); o.parent = arm; o.matrix_world = mw; o.name = n
keep = set(parts.values()) | {arm}
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
# 맨몸은 목 위만 (옷과 겹치지 않게 — 옷 Readme)
hz = (arm.matrix_world @ arm.data.bones['Head'].head_local).z
bo = parts['Skin_Head']; b = bmesh.new(); b.from_mesh(bo.data); mw = bo.matrix_world
bmesh.ops.delete(b, geom=[f for f in b.faces if min((mw @ v.co).z for v in f.verts) < hz - .1], context='FACES'); b.to_mesh(bo.data); b.free()

# ── 손에 드는 것 (기본 자세 월드 좌표에서 손 앞쪽으로 세워 hand_r에 붙임)
def mat(name, col):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*[c ** 2.2 for c in col], 1); return m
def prim(kind, m, M, **k):
    bm = bmesh.new()
    if kind == 'cyl': bmesh.ops.create_cone(bm, cap_ends=True, segments=k.get('n', 8), radius1=k['r0'], radius2=k['r1'], depth=k['h'], matrix=Matrix.Translation((0, 0, k['h'] / 2)))
    else: bmesh.ops.create_uvsphere(bm, u_segments=k.get('n', 8), v_segments=k.get('v', 5), radius=1); bmesh.ops.scale(bm, vec=k['s'], verts=bm.verts)
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts); me = bpy.data.meshes.new(kind); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(kind, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); return o
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; return obs[0]
sw = [o for o in imp(WPN + 'Sword.fbx') if o.type == 'MESH']
for o in sw: o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.data.transform(Matrix.Scale(.19, 4) @ Matrix.Translation((0, 0, .4)))
for o in list(bpy.data.objects):
    if o.type != 'MESH' and o is not arm: bpy.data.objects.remove(o)
sword = join(sw, 'W_Sword')
# 다른 무기 (같은 팩 · 같은 배율): 손잡이 쪽(아래 grip 비율)을 손에. 활은 가운데를 쥔다
def weapon(fbx, name, grip=0.12, k=.19):
    obs = [o for o in imp(WPN + fbx) if o.type == 'MESH']
    for o in obs: o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.data.transform(Matrix.Scale(k, 4))
    for o in list(bpy.data.objects):
        if o.type != 'MESH' and o is not arm: bpy.data.objects.remove(o)
    w = join(obs, name); zs = [v.co.z for v in w.data.vertices]; z0, z1 = min(zs), max(zs)
    w.data.transform(Matrix.Translation((0, 0, -(z0 + (z1 - z0) * grip)))); return w
extra = [weapon('Bow_Wooden.fbx', 'W_Bow', 0.5), weapon('Dagger.fbx', 'W_Dagger'), weapon('Spear.fbx', 'W_Spear', 0.3), weapon('Axe.fbx', 'W_Axe'), weapon('Hammer_Small.fbx', 'W_Hammer')]
T = Matrix.Translation; wood = mat('staff_wood', (.42, .27, .14))
st = [prim('cyl', wood, T((0, 0, -.75)), r0=.024, r1=.02, h=1.8), prim('sph', mat('staff_gem', (.55, .85, 1.0)), T((0, 0, 1.13)), s=(.055, .055, .085), n=6, v=4)]
for i in range(3):
    a = i / 3 * math.tau; d = Vector((math.cos(a) * .05, math.sin(a) * .05, .14))
    st.append(prim('cyl', wood, T((0, 0, .98)) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4(), r0=.013, r1=.006, h=.16, n=4))
staff = join(st, 'W_Staff')
arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
HM = arm.matrix_world @ arm.pose.bones['hand_r'].matrix
F = (HM.to_3x3() @ Vector((0, 1, 0))).normalized(); grip = HM.translation + F * .08 + Vector((0, 0, -.02))
D = Vector((0, -1, 0)); D = (D - F * D.dot(F)).normalized(); X = F.cross(D).normalized()
GW = Matrix(((X.x, F.x, D.x, grip.x), (X.y, F.y, D.y, grip.y), (X.z, F.z, D.z, grip.z), (0, 0, 0, 1)))
for o in (sword, staff, *extra):
    o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = 'hand_r'; o.matrix_parent_inverse.identity(); bpy.context.view_layer.update(); o.matrix_world = GW
arm.data.pose_position = 'POSE'

# ── 재질: 바탕색 그림 하나만 (512) — 노멀 · 거칠기 버림. 이름으로 역할 (skin · hair · eyes · cloth_p · cloth_r)
def base_img(m):
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
            src = n.inputs['Base Color'].links[0].from_node
            while src.type != 'TEX_IMAGE':
                ins = [i for i in src.inputs if i.is_linked]
                if not ins: return None
                src = ins[0].links[0].from_node
            return src.image
    return None
small = {}
for m in list(bpy.data.materials):
    if not m.use_nodes or m.name.startswith('staff') or m.users == 0: continue
    im = base_img(m)
    nm = m.name
    role = 'skin' if re.search(r'Superhero|Regular', nm) else 'hair' if 'Hair' in nm else 'eyes' if 'Eye' in nm else 'cloth_p' if 'Peasant' in nm else 'cloth_r' if 'Ranger' in nm else 'metal'
    nt = m.node_tree; [nt.nodes.remove(n) for n in list(nt.nodes)]
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bs.outputs[0], out.inputs[0])
    bs.inputs['Roughness'].default_value = 1
    if im is not None:
        if im.name not in small:
            c = im.copy(); c.scale(min(TEX, im.size[0]), min(TEX, im.size[1])); c.name = role + '_' + str(len(small)); small[im.name] = c
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = small[im.name]; nt.links.new(tx.outputs[0], bs.inputs['Base Color'])
    m.name = role + '.' + nm
for a in list(bpy.data.actions):
    k = re.sub(r'_Armature(\.\d+)?$', '', a.name)
    if k in KEEP: a.name = KEEP[k]
    else: bpy.data.actions.remove(a)
arm.animation_data_create(); arm.animation_data.action = None
for o in bpy.data.objects: o.hide_set(False); o.hide_render = False
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_animation_mode='ACTIONS',
                          export_animations=True, export_skins=True, export_morph=False, export_tangents=False, export_normals=True, export_yup=True, export_apply=False)
print('BUILT', OUT, sorted(parts), [a.name for a in bpy.data.actions])
