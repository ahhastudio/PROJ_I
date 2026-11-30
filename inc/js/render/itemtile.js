'use strict';
// 장비 그림 = DCSS 물건 타일 (CC0 — assets/dcss/i/, tools/item_tiles.js가 복사). 물건 → 그림 주소, 장비가 아니면 null (보석 · 물자는 minidoll.itemUrl)
// 기본 장비는 종류마다 [보통, 마법(고급 · 희귀), 마법(매우 희귀 · 전설)]. 이름 있는 마법 물건은 NAMED, 나머지는 영문 이름의 낱말로
const ITEMTILE = (() => {
  const W = {
    battleaxe: ['weapon/battle_axe1', 'weapon/battle_axe2', 'weapon/battle_axe3'], blowgun: ['weapon/ranged/blowgun1', 'weapon/ranged/blowgun2', 'weapon/artefact/urand_blowgun'],
    club: ['weapon/club', 'weapon/club2', 'weapon/artefact/urand_shillelagh'], dagger: ['weapon/dagger', 'weapon/dagger2', 'weapon/dagger3'], dart: ['weapon/ranged/dart1', 'weapon/ranged/dart2', 'weapon/ranged/dart-p'],
    flail: ['weapon/flail1', 'weapon/flail2', 'weapon/flail3'], glaive: ['weapon/glaive1', 'weapon/glaive2', 'weapon/glaive3'], greataxe: ['weapon/executioner_axe1', 'weapon/executioner_axe2', 'weapon/executioner_axe3'],
    greatclub: ['weapon/giant_club', 'weapon/giant_club2', 'weapon/giant_club3'], greatsword: ['weapon/greatsword1', 'weapon/greatsword2', 'weapon/greatsword3'], halberd: ['weapon/halberd1', 'weapon/halberd2', 'weapon/halberd3'],
    'hand-crossbow': ['weapon/ranged/arbalest2', 'weapon/ranged/arbalest3', 'weapon/artefact/urand_sniper'], handaxe: ['weapon/hand_axe1', 'weapon/hand_axe2', 'weapon/hand_axe3'],
    'heavy-crossbow': ['weapon/ranged/triple_crossbow', 'weapon/ranged/triple_crossbow2', 'weapon/artefact/urand_sniper'], javelin: ['weapon/ranged/javelin1', 'weapon/ranged/steel_javelin1', 'weapon/ranged/silver_javelin1'],
    lance: ['weapon/partisan1', 'weapon/partisan2', 'weapon/partisan3'], 'light-crossbow': ['weapon/ranged/arbalest1', 'weapon/ranged/arbalest2', 'weapon/ranged/arbalest3'], 'light-hammer': ['weapon/hammer1', 'weapon/hammer2', 'weapon/hammer3'],
    longbow: ['weapon/ranged/longbow1', 'weapon/ranged/longbow2', 'weapon/ranged/longbow3'], longsword: ['weapon/long_sword1', 'weapon/long_sword2', 'weapon/long_sword3'], mace: ['weapon/mace1', 'weapon/mace2', 'weapon/mace3'],
    maul: ['weapon/mace_large1', 'weapon/mace_large2', 'weapon/mace_large3'], morningstar: ['weapon/morningstar1', 'weapon/morningstar2', 'weapon/morningstar3'], musket: ['weapon/ranged/hand_cannon2', 'weapon/ranged/hand_cannon3', 'weapon/ranged/hand_cannon3'],
    pike: ['weapon/spear2', 'weapon/spear3', 'weapon/artefact/urand_crystal_spear'], pistol: ['weapon/ranged/hand_cannon', 'weapon/ranged/hand_cannon2', 'weapon/ranged/hand_cannon3'], quarterstaff: ['weapon/quarterstaff', 'weapon/quarterstaff2', 'weapon/quarterstaff3'],
    rapier: ['weapon/rapier1', 'weapon/rapier2', 'weapon/rapier3'], scimitar: ['weapon/scimitar1', 'weapon/scimitar2', 'weapon/scimitar3'], shortbow: ['weapon/ranged/shortbow1', 'weapon/ranged/shortbow2', 'weapon/ranged/shortbow3'],
    shortsword: ['weapon/short_sword1', 'weapon/short_sword2', 'weapon/short_sword3'], sickle: ['weapon/quickblade1', 'weapon/quickblade2', 'weapon/quickblade3'], sling: ['weapon/ranged/sling1', 'weapon/ranged/sling2', 'weapon/ranged/sling3'],
    spear: ['weapon/spear1', 'weapon/spear2', 'weapon/spear3'], trident: ['weapon/trident1', 'weapon/trident2', 'weapon/trident3'], warhammer: ['weapon/hammer2', 'weapon/hammer3', 'weapon/artefact/urand_skullcrusher'],
    'war-pick': ['weapon/war_axe1', 'weapon/war_axe2', 'weapon/war_axe3'], whip: ['weapon/bullwhip', 'weapon/bullwhip2', 'weapon/bullwhip3'],
  };
  const A = {
    'padded-armor': ['armour/robe1', 'armour/robe2', 'armour/robe_art2'], 'leather-armor': ['armour/leather_armour1', 'armour/leather_armour2', 'armour/leather_armour3'],
    'studded-leather-armor': ['armour/iron_troll_leather', 'armour/iron_troll_leather2', 'armour/deep_troll_leather2'], 'hide-armor': ['armour/animal_skin1', 'armour/animal_skin2', 'armour/animal_skin3'],
    'chain-shirt': ['armour/chain_mail1', 'armour/chain_mail3', 'armour/artefact/urand_kryias'], 'scale-mail': ['armour/scale_mail1', 'armour/scale_mail2', 'armour/scale_mail3'],
    breastplate: ['armour/plate3', 'armour/crystal_plate3', 'armour/golden_dragon_armour'], 'half-plate-armor': ['armour/plate2', 'armour/crystal_plate2', 'armour/pearl_dragon_armour'],
    'ring-mail': ['armour/ring_mail1', 'armour/ring_mail2', 'armour/ring_mail3'], 'chain-mail': ['armour/chain_mail2', 'armour/chain_mail3', 'armour/artefact/urand_kryias'],
    'splint-armor': ['armour/iron_troll_leather2', 'armour/shadow_dragon_armour', 'armour/shadow_dragon_armour_art'], 'plate-armor': ['armour/plate1', 'armour/crystal_plate', 'armour/crystal_plate3'],
  };
  const SH = ['armour/shields/kite_shield1', 'armour/shields/kite_shield1_ench', 'armour/shields/kite_shield2', 'armour/shields/kite_shield3'];
  const NAMED = {
    // 무기
    flame_tongue: 'weapon/artefact/urand_firestarter', frost_brand: 'weapon/artefact/urand_fimbulwinter', vorpal: 'weapon/artefact/spwpn_sword_of_power', holy_avenger: 'weapon/blessed_blade', sun_blade: 'weapon/artefact/urand_flaming_death',
    mace_disrupt: 'weapon/artefact/urand_undeadhunter', giant_slayer: 'weapon/artefact/urand_arga', dragon_slayer: 'weapon/artefact/urand_wyrmbane', dwarven_thrower: 'weapon/hammer3', oathbow: 'weapon/artefact/urand_zephyr',
    defender: 'weapon/artefact/urand_guard', luck_blade: 'weapon/artefact/urand_plutonium', nine_lives: 'weapon/artefact/urand_leech', dagger_venom: 'weapon/athame3', berserker_axe: 'weapon/artefact/urand_axe_of_woe',
    sharpness: 'weapon/artefact/urand_katana', life_steal: 'weapon/artefact/urand_bloodbane', hammer_thunder: 'weapon/artefact/urand_dark_maul', staff_power: 'staff/staff-artefact2', staff_magi: 'staff/staff-artefact1',
    dancing: 'weapon/artefact/spwpn_singing_sword', lordly: 'rod/rod05', it_energy_bow: 'weapon/artefact/urand_storm_bow', it_mace_of_smiting: 'weapon/mace3', it_scimitar_of_speed: 'weapon/artefact/urand_hana_scimitar',
    it_quarterstaff_of_the_acrobat: 'weapon/artefact/urand_staff_of_battle', it_sword_of_wounding: 'weapon/artefact/urand_throatcutter', it_thunderous_greatclub: 'weapon/giant_spiked_club3', it_javelin_of_lightning: 'weapon/ranged/silver_javelin2',
    it_mace_of_terror: 'weapon/artefact/spwpn_sceptre_of_torment',
    // 갑옷 · 방패
    bracers_def: 'armour/glove5', robe_arch: 'armour/robe_ego2', dwarven_plate: 'armour/artefact/urand_talos', elven_chain: 'armour/chain_mail3', adamantine: 'armour/crystal_plate', demon_armor: 'armour/fire_dragon_armour',
    dragon_scale: 'armour/storm_dragon_armour', invulnerability: 'armour/crystal_plate3', glamoured: 'armour/artefact/urand_night', it_mithral_armor: 'armour/crystal_plate2',
    spellguard: 'armour/shields/tower_shield_louise', sentinel: 'armour/shields/tower_shield1_ench', arrow_catching: 'armour/shields/tower_shield1', it_animated_shield: 'armour/shields/tower_shield_dd_dk',
    it_shield_of_the_cavalier: 'armour/shields/tower_shield3', it_shield_of_missile_attraction: 'armour/shields/kite_shield_donald',
    // 장신구
    cloak_prot: 'armour/cloak3', ring_prot: 'ring/gold_blue', gauntlets: 'armour/glove3', belt_giant: 'armour/glove1', amulet_health: 'amulet/ruby', headband: 'armour/headgear/elven_leather_helm', boots_speed: 'armour/boots_ego2',
    bracers_arch: 'armour/glove2', periapt_wound: 'amulet/garnet', ring_regen: 'ring/emerald', cloak_disp: 'armour/cloak4', ring_evasion: 'ring/moonstone', luckstone: 'misc/misc_stone', free_action: 'ring/silver',
    periapt_poison: 'amulet/emerald', scarab: 'amulet/randarts/scarab', brooch: 'amulet/artefact/urand_brooch_of_shielding', ring_resist: 'ring/gold_red', ioun: 'misc/misc_crystal', wand_war: 'wand/gem_silver',
    missile_snare: 'armour/glove4', fireballs: 'amulet/randarts/sun', it_stone_of_good_luck_luckstone_: 'misc/misc_stone', it_mantle_of_spell_resistance: 'armour/cloak2', it_robe_of_stars: 'armour/robe_art2',
    it_belt_of_dwarvenkind: 'armour/glove1', it_boots_of_the_winterlands: 'armour/artefact/urand_seven_league_boots', it_cloak_of_arachnida: 'armour/artefact/urand_thief', it_cloak_of_invisibility: 'armour/artefact/urand_scarf_invisibility',
    it_ring_of_invisibility: 'ring/glass', it_periapt_of_health: 'amulet/cabochon', it_ring_of_spell_turning: 'ring/diamond', it_necklace_of_adaptation: 'amulet/platinum', it_ring_of_warmth: 'ring/ruby',
    it_boots_of_striding_and_springing: 'armour/boots_art1', it_rope_of_entanglement: 'amulet/randarts/knot', it_ammunition_1: 'weapon/ranged/arrow1', it_ammunition_2: 'weapon/ranged/steel_arrow1', it_ammunition_3: 'weapon/ranged/silver_arrow1',
    it_wand_of_the_war_mage_1: 'wand/gem_bronze', it_wand_of_the_war_mage_2: 'wand/gem_silver', it_wand_of_the_war_mage_3: 'wand/gem_gold',
    it_rod_of_alertness: 'rod/rod04', it_staff_of_thunder_and_lightning: 'staff/staff-artefact3', it_staff_of_striking: 'staff/staff07', it_staff_of_the_woodlands: 'staff/staff05', it_staff_of_fire: 'staff/staff03',
    it_staff_of_frost: 'staff/staff-artefact7', it_staff_of_healing: 'staff/staff01', it_staff_of_charming: 'staff/staff06', it_staff_of_swarming_insects: 'staff/staff02', it_staff_of_withering: 'staff/staff-artefact4',
    it_staff_of_the_python: 'staff/staff-artefact6', it_rod_of_rulership: 'rod/rod02', it_rod_of_resurrection: 'rod/rod01',
  };
  // 이름 없는 물건 (랜다트 · 표에 없는 것): 영문 이름의 낱말
  const BY = [[/Ring/, 'ring/gold'], [/Cloak|Cape|Mantle/, 'armour/cloak1_leather'], [/Boots/, 'armour/boots1'], [/Gloves|Gauntlets|Bracers/, 'armour/glove1'], [/Robe/, 'armour/robe1'],
    [/Helm|Headband|Circlet|Hat|Goggles|Eyes/, 'armour/headgear/hat1'], [/Amulet|Necklace|Periapt|Brooch|Scarab|Talisman/, 'amulet/bronze'], [/Stone|Ioun|Gem|Pearl/, 'misc/misc_crystal'],
    [/Wand/, 'wand/gem_wood'], [/Staff/, 'staff/staff00'], [/Rod/, 'rod/rod00'], [/Ammunition/, 'weapon/ranged/arrow1']];
  const at = p => 'assets/dcss/i/' + p.replace(/\//g, '_') + '.png';
  const ALL = () => [...new Set([...Object.values(W).flat(), ...Object.values(A).flat(), ...SH, ...Object.values(NAMED), ...BY.map(b => b[1]), 'misc/misc_box_of_beasts_inert'])];
  // x: { kind: 'base', e: { slot, k } } · { kind: 'magic', t } · { kind: 'art', k, base } · { kind: 'rand', rand, base } · 마법 물건 t 그대로
  function url(x) {
    try {
      if (!x || x.gem || x.sup) return null;
      if (x.kind === 'base') { const { slot, k } = x.e; return at(slot === 'w' ? W[k]?.[0] : slot === 'a' ? A[k]?.[0] : SH[0]); }
      const t = x.kind === 'magic' ? x.t : x.kind === 'art' ? { k: x.k, id: 0, base: x.base } : x.kind === 'rand' ? { rand: x.rand, id: 0, base: x.base } : x, d = G.Trinket.def(t); if (!d) return null;
      if (t.k && NAMED[t.k]) return at(NAMED[t.k]);
      const kd = G.Gear.kindOf(t), r = d.r || 1, v = r >= 3 ? 2 : 1;
      if (kd === 'weapon' && W[t.base]) return at(W[t.base][v]);
      if (kd === 'armor' && A[t.base]) return at(A[t.base][v]);
      if (kd === 'shield') return at(SH[Math.min(3, r)]);
      const b = BY.find(q => q[0].test(d.en || '')); return at(b ? b[1] : 'misc/misc_box_of_beasts_inert');
    } catch (err) { return null; }
  }
  return { url, ALL, W, A, SH, NAMED };
})();
if (typeof module !== 'undefined') module.exports = ITEMTILE;
