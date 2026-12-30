// Game data: loot, tools, upgrades, furniture, monsters and the three building themes.
// Names are "Turkish|Deutsch|English".

// m model, s scale, kg weight, v value range, f fragility (0 tough .. 1 glass), snd impact sound, t themes (k/s/d), w spawn weight
const V = (n, m, s, kg, v, f, snd, t, o) => ({ n, m, s, kg, v, f, snd, t, w: 1, kind: 'val', shape: 'box', ...o });
export const ITEMS = {
  vase1: V('Mavi porselen vazo|Blaue Porzellanvase|Blue porcelain vase', 'antique_ceramic_vase_01', 1.1, 3, [1800, 3600], .95, 'ceramic', 'ks', { shape: 'cyl' }),
  vase2: V('Beyaz vazo|Weiße Vase|White vase', 'ceramic_vase_01', 1.1, 2, [900, 2000], 1, 'ceramic', 'ks', { shape: 'cyl' }),
  vase3: V('İnce vazo|Schmale Vase|Slim vase', 'ceramic_vase_03', 1.1, 2, [700, 1600], 1, 'ceramic', 's', { shape: 'box' }),
  brass1: V('Pirinç vazo|Messingvase|Brass vase', 'brass_vase_01', 1, 5, [1200, 2400], .35, 'metal', 'k', { shape: 'cyl' }),
  brass3: V('Bakır vazo|Kupfervase|Copper vase', 'brass_vase_03', 2, 3, [800, 1500], .35, 'metal', 'kd', { shape: 'cyl' }),
  bust: V('Mermer büst|Marmorbüste|Marble bust', 'marble_bust_01', 1.15, 19, [4200, 7500], .55, 'stone', 'k'),
  horse: V('Şahlanan at|Steigendes Pferd|Rearing horse', 'horse_statue_01', 2.1, 9, [2800, 5200], .8, 'ceramic', 'k'),
  elephant: V('Ahşap fil|Holzelefant|Wooden elephant', 'carved_wooden_elephant', 2.6, 5, [900, 1900], .3, 'wood', 'ks'),
  lion: V('Aslan başı|Löwenkopf|Lion head', 'lion_head', 1.1, 21, [3800, 6200], .3, 'metal', 'k'),
  bull: V('Boğa başı|Stierkopf|Bull head', 'bull_head', 1.1, 20, [3600, 6000], .3, 'metal', 'k'),
  mantel: V('Şömine saati|Kaminuhr|Mantel clock', 'mantel_clock_01', 1.25, 6, [1900, 3400], .7, 'wood', 'ks'),
  gclock: V('Sarkaçlı saat|Standuhr|Grandfather clock', 'vintage_grandfather_clock_01', 1, 58, [11000, 17000], .6, 'wood', 'k', { w: .45 }),
  mirror: V('Süslü ayna|Prunkspiegel|Ornate mirror', 'ornate_mirror_01', 1.5, 9, [2600, 4800], 1, 'glass', 'k'),
  paint1: V('Manzara tablosu|Landschaftsgemälde|Landscape painting', 'fancy_picture_frame_01', 1.5, 6, [3200, 6800], .6, 'wood', 'k'),
  paint2: V('Altın çerçeveli tablo|Gemälde im Goldrahmen|Gold framed painting', 'fancy_picture_frame_02', 1.25, 8, [4200, 8200], .6, 'wood', 'k'),
  goblets: V('Kadeh takımı|Kelchset|Goblet set', 'brass_goblets', 1, 4, [1300, 2600], .3, 'metal', 'k'),
  tea: V('Çay takımı|Teeservice|Tea set', 'tea_set_01', .75, 4, [1600, 3600], 1, 'ceramic', 'k'),
  chest: V('Hazine sandığı|Schatztruhe|Treasure chest', 'treasure_chest', 1, 46, [9000, 15000], .2, 'wood', 'kd', { w: .5 }),
  chess: V('Satranç takımı|Schachspiel|Chess set', 'chess_set', 1, 5, [1500, 2900], .5, 'wood', 'ks'),
  candle: V('Şamdan|Kerzenständer|Candlestick', 'brass_candleholders', 1.3, 3, [700, 1500], .3, 'metal', 'k', { shape: 'cyl' }),
  watch: V('Dev köstekli saat|Große Taschenuhr|Oversized pocket watch', 'vintage_pocket_watch', 3.6, 2, [2200, 4600], .8, 'metal', 'ks'),
  uke: V('Ukulele|Ukulele|Ukulele', 'Ukulele_01', 1.3, 2, [800, 1900], .7, 'wood', 'ks'),
  shell: V('Deniz kabuğu|Seemuschel|Sea shell', 'lambis_shell', 2.2, 2, [900, 2200], .85, 'ceramic', 'ks'),
  dagger: V('Süslü hançer|Zierdolch|Ornate dagger', 'ornate_medieval_dagger', 1.4, 2, [1400, 2800], .1, 'metal', 'k'),
  shield: V('Şövalye kalkanı|Ritterschild|Knight shield', 'kite_shield', .85, 12, [2400, 4300], .1, 'metal', 'k'),
  jug: V('Çiçekli sürahi|Blumenkrug|Floral jug', 'jug_01', 1.25, 2, [600, 1500], 1, 'ceramic', 'ks'),
  oil: V('Gaz lambası|Öllampe|Oil lamp', 'vintage_oil_lamp', .8, 3, [1100, 2300], .95, 'glass', 'ks', { shape: 'cyl' }),
  micro1: V('Pirinç mikroskop|Messingmikroskop|Brass microscope', 'vintage_microscope', 1.2, 5, [2400, 4400], .6, 'metal', 's'),
  micro2: V('Laboratuvar mikroskobu|Labormikroskop|Lab microscope', 'industrial_microscope', 1, 9, [3000, 5600], .6, 'metal', 's'),
  chem: V('Kimya seti|Chemieset|Chemistry set', 'chemistry_set', .75, 7, [3400, 6200], 1, 'glass', 's'),
  tv: V('Tüplü televizyon|Röhrenfernseher|CRT television', 'Television_01', 1.1, 21, [2600, 4700], .75, 'plastic', 'sd'),
  laptop: V('Eski dizüstü|Alter Laptop|Old laptop', 'classic_laptop', .8, 5, [1900, 3800], .75, 'plastic', 'sd'),
  wheelchair: V('Tekerlekli sandalye|Rollstuhl|Wheelchair', 'wheelchair_01', .95, 27, [5200, 8800], .25, 'metal', 's', { w: .6 }),
  medbox: V('İlk yardım kutusu|Sanitätskasten|Medical box', 'medical_box', 1, 4, [700, 1500], .2, 'metal', 's'),
  boombox: V('Kasetçalar|Ghettoblaster|Boombox', 'boombox', 1, 7, [1500, 2900], .6, 'plastic', 'sd'),
  vcam: V('Film kamerası|Filmkamera|Film camera', 'vintage_video_camera', 2, 5, [2300, 4300], .75, 'metal', 'sk'),
  radio: V('Askerî telsiz|Militärfunkgerät|Military radio', 'vintage_radio_transceiver', 1, 14, [3200, 5400], .5, 'metal', 'sd'),
  alarm: V('Çalar saat|Wecker|Alarm clock', 'alarm_clock_01', 1.8, 2, [600, 1400], .6, 'metal', 'sk', { quirk: 'alarm' }),
  projector: V('Film projektörü|Filmprojektor|Film projector', 'filmstrip_projector_8mm', 1, 10, [3300, 5900], .7, 'metal', 's'),
  meter: V('Ölçü aleti|Messgerät|Multimeter', 'retro_multimeter', 1.4, 4, [800, 1700], .5, 'plastic', 'sd'),
  register: V('Yazar kasa|Registrierkasse|Cash register', 'CashRegister_01', .95, 31, [6500, 10500], .4, 'metal', 'sd', { w: .55 }),
  books: V('Ansiklopedi seti|Lexikonreihe|Encyclopedia set', 'book_encyclopedia_set_01', 1, 13, [1500, 2800], .05, 'book', 'ks'),
  drill: V('Matkap|Bohrmaschine|Drill', 'Drill_01', 1.6, 3, [700, 1500], .4, 'plastic', 'd'),
  generator: V('Jeneratör|Generator|Generator', 'portable_generator', 1, 55, [9500, 15500], .2, 'metal', 'd', { w: .55 }),
  toolbox: V('Takım kutusu|Werkzeugkiste|Toolbox', 'metal_toolbox', 1, 14, [1400, 2700], .05, 'metal', 'd'),
  megaphone: V('Megafon|Megafon|Megaphone', 'Megaphone_01', 1, 3, [700, 1500], .5, 'plastic', 'd'),
  console: V('Oyun konsolu|Spielkonsole|Game console', 'gaming_console', 1.1, 3, [2400, 4600], .7, 'plastic', 'ds'),
  space: V('Uzay aracı paneli|Raumfahrtinstrument|Spacecraft instrument', 'vintage_spacecraft_instrument', 1.3, 11, [5200, 9200], .7, 'metal', 'd', { w: .7 }),
  whale: V('Bronz balina|Bronzewal|Bronze whale', 'bronze_whale_statue', .8, 62, [12000, 18500], .1, 'metal', 'dk', { w: .4 }),
  cat: V('Beton kedi|Betonkatze|Concrete cat', 'concrete_cat_statue', 1.7, 16, [1500, 3000], .4, 'stone', 'dk'),
  detector: V('Metal dedektörü|Metalldetektor|Metal detector', 'metal_detector', 1, 5, [1900, 3500], .4, 'plastic', 'd'),
  propane: V('Gaz tüpü|Gasflasche|Propane tank', 'propane_tank', 1, 17, [2200, 3900], .5, 'metal', 'd', { quirk: 'boom', shape: 'cyl' }),
  microwave: V('Mikrodalga|Mikrowelle|Microwave', 'vintage_microwave', .62, 15, [1500, 2900], .5, 'metal', 'ds'),
  duck: V('Lanetli ördek|Verfluchte Ente|Cursed duck', 'rubber_duck_toy', 1, 1, [2600, 5200], 0, 'boing', 'ksd', { quirk: 'duck', w: .35 }),
  cannon: V('Gemi topu|Schiffskanone|Ship cannon', 'cannon_01', .8, 105, [19000, 29000], .05, 'metal', 'dk', { w: .22 }),
  spin: V('Çıkrık|Spinnrad|Spinning wheel', 'spinning_wheel_01', .9, 13, [3300, 5600], .6, 'wood', 'k'),
  vice: V('Mengene|Schraubstock|Bench vice', 'bench_vice_01', 1.3, 24, [1900, 3300], .02, 'metal', 'd'),
  suitcase: V('Eski bavullar|Alte Koffer|Old suitcases', 'vintage_suitcase', .6, 10, [1500, 2900], .1, 'wood', 'ks'),
  soul: { n: 'Canavar kristali|Monsterkristall|Monster crystal', m: null, s: 1, kg: 3, v: [3500, 6500], f: .5, snd: 'glass', t: '', w: 0, kind: 'val', shape: 'ball', size: [.32, .32, .32] },

  // things you can pocket and use; uses = shots or swings
  bat: { n: 'Beyzbol sopası|Baseballschläger|Baseball bat', m: 'baseball_bat', s: 1, kg: 2, kind: 'tool', use: 'melee', dmg: 34, reach: 2.3, cd: .62, uses: 28, price: 6500, snd: 'wood' },
  sledge: { n: 'Balyoz|Vorschlaghammer|Sledgehammer', m: 'sledgehammer_01', s: 1, kg: 8, kind: 'tool', use: 'melee', dmg: 85, reach: 2.4, cd: 1.25, uses: 18, price: 14500, snd: 'metal' },
  machete: { n: 'Pala|Machete|Machete', m: 'machete', s: 1, kg: 2, kind: 'tool', use: 'melee', dmg: 48, reach: 2.1, cd: .5, uses: 24, price: 11000, snd: 'metal' },
  pistol: { n: 'Tabanca|Pistole|Pistol', m: 'service_pistol', s: 1, kg: 2, kind: 'tool', use: 'gun', dmg: 55, cd: .35, uses: 12, price: 19000, snd: 'metal' },
  grenade: { n: 'El bombası|Stielgranate|Stick grenade', m: 'stick_grenade', s: 1, kg: 1, kind: 'tool', use: 'throw', uses: 1, price: 7000, snd: 'metal', tint: null },
  stun: { n: 'Şok bombası|Schockgranate|Stun grenade', m: 'stick_grenade', s: 1, kg: 1, kind: 'tool', use: 'throw', uses: 1, price: 4500, snd: 'metal', tint: '#59c8ff' },
  med1: { n: 'İlk yardım (50)|Verbandskasten (50)|Medkit (50)', m: 'medical_box', s: .6, kg: 2, kind: 'tool', use: 'heal', heal: 50, uses: 1, price: 3500, snd: 'metal' },
  med2: { n: 'Büyük ilk yardım (100)|Großer Verbandskasten (100)|Large medkit (100)', m: 'medical_box', s: 1, kg: 3, kind: 'tool', use: 'heal', heal: 100, uses: 1, price: 6500, snd: 'metal' },
  tracker: { n: 'Canavar dedektörü|Monsterdetektor|Monster detector', m: 'retro_multimeter', s: .8, kg: 2, kind: 'tool', use: 'track', uses: 60, price: 9000, snd: 'plastic' },
  bubble: { n: 'Koruma köpüğü|Schutzschaum|Protection foam', m: 'korean_fire_extinguisher_01', s: .7, kg: 3, kind: 'tool', use: 'foam', uses: 5, price: 8000, snd: 'metal' },
  cart2: { n: 'Yedek araba|Ersatzwagen|Spare cart', m: 'vintage_suitcase', s: .55, kg: 6, kind: 'buy', price: 24000, snd: 'metal' },

  up_hp: { n: 'Can +20|Leben +20|Health +20', kind: 'up', up: 'hp', kg: 1, price: 6000, color: '#e5533d' },
  up_st: { n: 'Enerji +20|Ausdauer +20|Stamina +20', kind: 'up', up: 'st', kg: 1, price: 4500, color: '#f2b632' },
  up_str: { n: 'Güç +|Kraft +|Strength +', kind: 'up', up: 'str', kg: 1, price: 9000, color: '#c86bd6' },
  up_rng: { n: 'Menzil +|Reichweite +|Range +', kind: 'up', up: 'rng', kg: 1, price: 6500, color: '#3fa7d6' },
  up_spd: { n: 'Koşu hızı +|Sprinttempo +|Sprint speed +', kind: 'up', up: 'spd', kg: 1, price: 6000, color: '#59b368' },
  up_jmp: { n: 'Havada zıplama +1|Sprung in der Luft +1|Air jump +1', kind: 'up', up: 'jmp', kg: 1, price: 9500, color: '#e8e4da' },
  head: { n: 'Kafa|Kopf|Head', kind: 'head', kg: 4, snd: 'metal', size: [.36, .34, .34] },
  cart: { n: 'Taşıma arabası|Transportwagen|Haul cart', kind: 'cart', kg: 30, snd: 'metal', size: [.95, .95, 1.5] },
};
for (const k in ITEMS) ITEMS[k].id = k;
export const ITEM_IDS = Object.keys(ITEMS);
export const VALUABLES = Object.values(ITEMS).filter(i => i.kind === 'val' && i.w > 0);
export const SHOP_TOOLS = ['bat', 'sledge', 'machete', 'pistol', 'grenade', 'stun', 'med1', 'med2', 'tracker', 'bubble', 'cart2'];
export const SHOP_UPS = ['up_hp', 'up_st', 'up_str', 'up_rng', 'up_spd', 'up_jmp'];

// Furniture. top: [height, width, depth, x offset, headroom] surfaces that can carry loot, measured on the unscaled model. col: collider kind. wall: stands with its back to a wall.
const F = (o = {}) => ({ s: 1, col: 'box', ...o });
export const FURN = {
  ArmChair_01: F({ col: 'chair', seat: .45 }), Sofa_01: F({ s: 1.25, col: 'chair', seat: .38, top: [[.38, 1.1, .35]] }), Ottoman_01: F({ top: [[.63, .6, .4]] }),
  ClassicConsole_01: F({ col: 'table', top: [[.95, 1.3, .4]] }), ClassicNightstand_01: F({ top: [[.7, .4, .3]] }),
  GothicBed_01: F({ s: 1.12, top: [[.45, 1, .9]], colH: .45 }), GothicCabinet_01: F({}), GothicCommode_01: F({ top: [[1.21, .9, .4]] }),
  gothic_coffee_table: F({ s: .85, col: 'table', top: [[.525, 1, 1]] }), dining_table: F({ s: 1.1, col: 'table', top: [[.82, 1.9, .9]] }), dining_chair_02: F({ col: 'chair', seat: .5 }),
  Rockingchair_01: F({ col: 'chair', seat: .4 }), wooden_bookshelf_worn: F({ col: 'shelf', top: [[.4, 1.1, .35], [.68, 1.1, .35], [.96, 1.1, .35], [1.28, 1.1, .35], [1.66, 1.1, .35]] }), vintage_cabinet_01: F({ top: [[.92, 1.6, .3, 0, .4]], colH: .92 }),
  scandinavian_masonry_heater: F({}), chinese_screen_panels: F({ s: 1.15 }),
  old_bed_frame: F({ colH: .5 }), SchoolDesk_01: F({ col: 'table', top: [[.88, .55, .4]] }), SchoolChair_01: F({ col: 'chair', seat: .5 }),
  metal_office_desk: F({ top: [[.79, 1.7, .7]] }), drawer_cabinet: F({ top: [[1.13, .9, .35, 0, .3]], colH: 1.13 }), metal_stool_01: F({ s: .85 }), painted_wooden_cabinet: F({ top: [[1.18, .9, .45]] }),
  BarberShopChair_01: F({ col: 'chair', seat: .6 }), trashbag: F({ s: 1.2 }), metal_trash_can: F({ s: .85 }), WetFloorSign_01: F({}), vintage_wooden_drawer_01: F({ s: .9, top: [[1.09, 1.3, .7]] }),
  korean_fire_extinguisher_01: F({}), standing_chalkboard_01: F({}), steel_frame_shelves_02: F({ col: 'shelf', top: [[.64, .45, .35], [1.14, .45, .35], [1.66, .45, .35]] }),
  steel_frame_shelves_03: F({ col: 'shelf', top: [[.66, 1.9, .5], [1.08, .9, .5, .55], [1.32, .9, .5, -.58], [1.76, .9, .5, .55]] }), worn_metal_rack: F({ col: 'shelf', top: [[.44, .7, .45], [.92, .7, .45], [1.42, .7, .45]] }),
  Barrel_01: F({ top: [[.88, .3, .3]] }), barrel_03: F({ top: [[.93, .3, .3]] }), wooden_crate_01: F({ s: 1.4, top: [[.35, .65, .3]] }), wooden_crate_02: F({ s: 1.4, top: [[.46, .4, .95]] }),
  plastic_crate_01: F({ s: 1.4 }), old_military_crate: F({ s: 1.4, top: [[.3, .6, .38]] }), industrial_storage_cart: F({ top: [[1.29, 1.2, .8]], colH: 1.29 }), tool_cart: F({ top: [[.9, .9, .5]], colH: .9 }),
  metal_tool_chest: F({ s: 1.3 }), drill_press_01: F({ s: 1.6 }), concrete_road_barrier: F({}), cement_bag: F({ s: 1.2 }), wooden_ladder: F({ s: 1.4 }),
  utility_box_01: F({ s: 1.3 }), cardboard_box_01: F({ s: 1.4, top: [[.33, .28, .38]] }), hand_truck: F({}), wine_barrel_01: F({ top: [[.87, .4, .4]] }), modular_industrial_pipes_01: F({ s: 1.2 }),
  Shelf_01: F({ s: 1.05, col: 'shelf', top: [[.38, .75, .2], [.66, .75, .2], [.94, .75, .2], [1.22, .75, .2], [1.5, .75, .2]] }),
};

// Room recipes: wall/center/corner lists; "set" is a table with chairs around it. n = [min,max] pieces
const R = (id, min, o) => ({ id, min, ...o });
export const THEMES = {
  konak: {
    n: 'Hacıbey Konağı|Villa Hacıbey|Hacıbey Mansion', key: 'k', step: 'w', amb: 'tone_konak', lamp: 'chandelier', lampCol: [1, .66, .34], bounce: [1, .72, .45], fog: 0x0b0806, fill: [.010, .010, .016],
    rooms: [
      R('salon', 40, { wall: ['Sofa_01', 'wooden_bookshelf_worn', 'ClassicConsole_01', 'GothicCommode_01', 'vintage_cabinet_01'], corner: ['ArmChair_01', 'scandinavian_masonry_heater', 'Rockingchair_01'], set: ['gothic_coffee_table', 'ArmChair_01', 4, 1.25], rug: 1 }),
      R('yemek', 40, { wall: ['vintage_cabinet_01', 'ClassicConsole_01', 'GothicCommode_01', 'GothicCabinet_01'], corner: ['chinese_screen_panels'], set: ['dining_table', 'dining_chair_02', 6, 1.05], rug: 1 }),
      R('yatak', 24, { wall: ['GothicBed_01', 'ClassicNightstand_01', 'GothicCabinet_01', 'GothicCommode_01', 'Ottoman_01'], corner: ['ArmChair_01', 'chinese_screen_panels', 'Rockingchair_01'], rug: 1, need: 'GothicBed_01' }),
      R('kitap', 24, { wall: ['wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'Shelf_01', 'wooden_bookshelf_worn', 'ClassicConsole_01'], corner: ['ArmChair_01', 'Rockingchair_01'], set: ['gothic_coffee_table', 'ArmChair_01', 2, 1.2], rug: 1 }),
      R('kiler', 0, { wall: ['Shelf_01', 'wine_barrel_01', 'wine_barrel_01', 'wooden_crate_01', 'ClassicNightstand_01'], corner: ['wine_barrel_01', 'Ottoman_01'], plain: 1 }),
    ],
    corr: ['ClassicConsole_01', 'ClassicNightstand_01', 'GothicCommode_01', 'Ottoman_01'],
    walls: [['floral_jacquard', [.42, .72, .5]], ['floral_jacquard', [1.05, .36, .33]], ['floral_jacquard', [.5, .62, .95]], ['floral_jacquard', [1.05, .86, .5]]], wains: ['dark_paneled_wood', [1.7, 1.5, 1.4], 1.05], floors: ['herringbone_parquet', 'old_wood_floor'], hall: 'marble_mosaic_tiles', ceil: ['ceiling_interior', [.8, .75, .68]], trim: [.16, .085, .05], plainWall: ['damaged_plaster', [.8, .75, .7]], pics: 1,
  },
  sanat: {
    n: 'Çamlıtepe Sanatoryumu|Sanatorium Çamlıtepe|Çamlıtepe Sanatorium', key: 's', step: 'c', amb: 'tone_konak', lamp: 'tube', lampCol: [.72, .95, 1], bounce: [.7, .95, .95], fog: 0x060a0b, fill: [.008, .013, .015],
    rooms: [
      R('kogus', 40, { wall: ['old_bed_frame', 'old_bed_frame', 'old_bed_frame', 'old_bed_frame', 'painted_wooden_cabinet', 'drawer_cabinet'], corner: ['metal_trash_can', 'metal_stool_01'], need: 'old_bed_frame' }),
      R('sinif', 40, { wall: ['drawer_cabinet', 'painted_wooden_cabinet', 'metal_office_desk', 'vintage_wooden_drawer_01'], corner: ['standing_chalkboard_01', 'metal_trash_can'], grid: ['SchoolDesk_01', 'SchoolChair_01'] }),
      R('labor', 24, { wall: ['metal_office_desk', 'metal_office_desk', 'steel_frame_shelves_02', 'steel_frame_shelves_02', 'drawer_cabinet', 'painted_wooden_cabinet'], corner: ['metal_stool_01', 'korean_fire_extinguisher_01'], set: ['metal_office_desk', 'metal_stool_01', 2, .95] }),
      R('muayene', 24, { wall: ['old_bed_frame', 'painted_wooden_cabinet', 'metal_office_desk', 'steel_frame_shelves_02', 'vintage_wooden_drawer_01'], corner: ['BarberShopChair_01', 'metal_stool_01'], center: 'BarberShopChair_01' }),
      R('depo', 0, { wall: ['steel_frame_shelves_02', 'drawer_cabinet', 'cardboard_box_01', 'painted_wooden_cabinet'], corner: ['trashbag', 'cardboard_box_01', 'metal_trash_can'], plain: 1 }),
    ],
    corr: ['metal_trash_can', 'SchoolChair_01', 'drawer_cabinet', 'WetFloorSign_01', 'korean_fire_extinguisher_01', 'old_bed_frame'],
    walls: [['peeling_painted_wall', [.62, 1.02, .98]], ['peeling_painted_wall', [.75, 1.15, .85]], ['peeling_painted_wall', [.95, 1.2, 1.25]], ['damaged_plaster', [.9, .95, .95]]], wains: ['long_white_tiles', [.85, .92, .88], 1.5], floors: ['old_mosaic_floor', 'concrete_floor_painted'], hall: 'marble_mosaic_tiles', ceil: ['grey_plaster', [.8, .85, .85]], trim: [.32, .36, .34], plainWall: ['damaged_plaster', [.85, .9, .9]],
  },
  depo: {
    n: '9 No.lu Liman Deposu|Hafenlager Nr. 9|Harbour Warehouse 9', key: 'd', step: 'c', amb: 'tone_depo', lamp: 'industrial', lampCol: [1, .82, .52], bounce: [1, .85, .6], fog: 0x090908, fill: [.012, .012, .014],
    rooms: [
      R('hangar', 40, { wall: ['steel_frame_shelves_03', 'steel_frame_shelves_03', 'worn_metal_rack', 'industrial_storage_cart', 'utility_box_01', 'wooden_crate_02'], corner: ['Barrel_01', 'barrel_03', 'wooden_crate_01'], pile: ['wooden_crate_01', 'wooden_crate_02', 'old_military_crate', 'cardboard_box_01', 'Barrel_01'], hi: 1 }),
      R('atolye', 24, { wall: ['metal_tool_chest', 'metal_office_desk', 'tool_cart', 'drill_press_01', 'steel_frame_shelves_03', 'vintage_wooden_drawer_01'], corner: ['Barrel_01', 'wooden_ladder', 'hand_truck'], set: ['tool_cart', 'metal_stool_01', 2, .9] }),
      R('raf', 24, { wall: ['steel_frame_shelves_03', 'worn_metal_rack', 'steel_frame_shelves_03', 'worn_metal_rack', 'steel_frame_shelves_02'], corner: ['cardboard_box_01', 'cement_bag', 'plastic_crate_01'], pile: ['cardboard_box_01', 'plastic_crate_01', 'wooden_crate_01'] }),
      R('kazan', 24, { wall: ['modular_industrial_pipes_01', 'utility_box_01', 'modular_industrial_pipes_01', 'barrel_03', 'worn_metal_rack'], corner: ['barrel_03', 'Barrel_01', 'trashbag'], pile: ['barrel_03', 'Barrel_01'] }),
      R('kucuk', 0, { wall: ['worn_metal_rack', 'cement_bag', 'wooden_crate_01', 'metal_tool_chest'], corner: ['barrel_03', 'plastic_crate_01'], plain: 1 }),
    ],
    corr: ['barrel_03', 'cardboard_box_01', 'utility_box_01', 'cement_bag', 'hand_truck', 'plastic_crate_01'],
    walls: [['corrugated_iron', [.62, .72, .74]], ['concrete_wall_006', [1.2, 1.15, 1.1]], ['factory_wall', [.8, .85, .8]], ['concrete_wall_006', [.95, 1, 1.05]]], wains: ['rust_coarse_01', [.9, .85, .8], .5], floors: ['hangar_concrete_floor', 'concrete_floor_worn_001'], hall: 'hangar_concrete_floor', ceil: ['corrugated_iron', [.34, .36, .38]], trim: [.2, .16, .08], plainWall: ['concrete_wall_006', [1, 1, 1]],
  },
};
export const THEME_IDS = ['konak', 'sanat', 'depo'];

// hp, walk/run speed, dmg per hit, r body radius, h height, min first level, w spawn weight
export const MONS = {
  boga: { n: 'Boğa|Der Stier|The Bull', hp: 260, walk: 1.5, run: 6.4, dmg: 45, r: .45, h: 2.3, min: 1, w: 1, tip: 'Düz koşar. Yana kaç, duvara tosla sersemlesin.|Rennt stur geradeaus. Weich seitlich aus, an der Wand ist er benommen.|Charges straight. Sidestep and let it hit a wall.' },
  maske: { n: 'Kör Maske|Blinde Maske|Blind Mask', hp: 200, walk: 1.15, run: 5.6, dmg: 40, r: .4, h: 2.1, min: 1, w: 1, tip: 'Görmez ama duyar. Çömel, sus, bir şey düşürme.|Sieht nichts, hört alles. Ducken, schweigen, nichts fallen lassen.|Blind but hears all. Crouch, stay silent, drop nothing.' },
  bust: { n: 'Mermer Hanım|Marmordame|Marble Lady', hp: 320, walk: 0, run: 7.2, dmg: 60, r: .35, h: 2.2, min: 1, w: .9, tip: 'Sen bakarken kıpırdamaz. Gözünü ayırma.|Bewegt sich nie, solange du hinsiehst.|Never moves while you look at it.' },
  cuce: { n: 'Hırsız Cüce|Diebischer Zwerg|Thief Gnome', hp: 45, walk: 1.8, run: 5.2, dmg: 6, r: .25, h: 1, min: 1, w: 1.1, tip: 'Mal çalıp kaçar. Vur, bıraksın.|Klaut Ware und rennt weg. Schlag zu, dann lässt er los.|Steals loot and runs. Hit it and it lets go.' },
  tv: { n: 'Ekran|Der Bildschirm|The Screen', hp: 170, walk: 1.3, run: 2.2, dmg: 9, r: .38, h: 2, min: 2, w: .9, tip: 'Bakışı yakar. Araya duvar sok.|Sein Blick verbrennt. Bring eine Wand dazwischen.|Its stare burns. Break line of sight.' },
  avize: { n: 'Avize|Der Lüster|The Chandelier', hp: 150, walk: 1.6, run: 5, dmg: 30, r: .4, h: 1.2, min: 2, w: .9, tip: 'Tavanda bekler. Yukarı bak.|Wartet an der Decke. Schau nach oben.|Waits on the ceiling. Look up.' },
  gelin: { n: 'Gelin|Die Braut|The Bride', hp: 9999, walk: 1.35, run: 2.5, dmg: 25, r: .35, h: 2, min: 3, w: .8, tip: 'Duvardan geçer. Fenerini yüzüne tut, kaybolsun.|Geht durch Wände. Leuchte ihr ins Gesicht, dann verschwindet sie.|Walks through walls. Shine your light in her face.' },
  gozcu: { n: 'Gözcü|Der Späher|The Watcher', hp: 60, walk: 1.9, run: 2.6, dmg: 0, r: .3, h: 1.1, min: 2, w: .8, tip: 'Seni görürse alarm çalar, herkesi çağırır.|Schlägt Alarm und ruft alle anderen.|Raises the alarm and calls the others.' },
  taklit: { n: 'Taklitçi|Der Nachahmer|The Mimic', hp: 90, walk: 0, run: 4.6, dmg: 28, r: .3, h: .7, min: 3, w: .8, tip: 'Değerli eşya kılığına girer. Değeri yazmıyorsa dokunma.|Tarnt sich als Beute. Kein Preis? Finger weg.|Disguises as loot. No price tag? Do not touch.' },
};
export const MON_IDS = Object.keys(MONS);
export const HATS = [null, ['fishermans_hat', 1.05, .0, 0], ['wooden_bucket_01', .62, .02, 0], ['WetFloorSign_01', .5, 0, 0], ['garden_gnome', .55, 0, 0], ['rubber_duck_toy', .8, 0, 0], ['brass_candleholders', .9, 0, 0], ['bull_head', .7, 0, 0], ['jug_01', .8, 0, 0], ['vintage_oil_lamp', .45, 0, 0], ['alarm_clock_01', 1.4, 0, 0], ['boombox', .5, 0, 0]];
export const UP_BASE = { hp: 0, st: 0, str: 0, rng: 0, spd: 0, jmp: 0 };
