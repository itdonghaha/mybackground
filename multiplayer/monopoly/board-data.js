/* ==========================================================================
   墨韵富甲 · 九州商道 — 棋盘、商区与奇遇签数据
   ========================================================================== */
window.MONOPOLY_DATA = (function () {
  const PLAYER_PALETTES = [
    { id: 0, seal: '董', label: '朱砂商', color: '#a93429' },
    { id: 1, seal: '儒', label: '青瓷儒', color: '#3c6458' },
    { id: 2, seal: '墨', label: '黛蓝墨', color: '#39556d' },
    { id: 3, seal: '侠', label: '鎏金侠', color: '#a67c37' }
  ];

  const AI_NAMES = ['苏墨卿', '沈万三', '白居易', '陆羽茶仙', '杜甫工部', '范蠡陶朱'];

  const BUILD_NAMES = ['空地契', '茶肆', '客栈', '酒楼', '鎏金大钱庄'];
  const BUILD_SHORT = ['', '茶', '客', '楼', '★庄'];

  const DISTRICTS = {
    huaiyang:  { name: '淮扬商区', short: '淮扬', color: '#4f8574', tiles: [1, 3] },
    wuyue:     { name: '吴越商区', short: '吴越', color: '#456b88', tiles: [6, 8, 10] },
    zhongyuan: { name: '中原商区', short: '中原', color: '#9c6f44', tiles: [11, 13] },
    bashu:     { name: '巴蜀商区', short: '巴蜀', color: '#5c7c48', tiles: [15, 17] },
    guanzhong: { name: '关中商区', short: '关中', color: '#a93429', tiles: [18, 20] },
    haisi:     { name: '海丝商区', short: '海丝', color: '#6b4c7a', tiles: [22, 24] },
    imperial:  { name: '皇城御坊', short: '皇城', color: '#b5842a', tiles: [27] },
    station:   { name: '九州驿站', short: '驿站', color: '#4d5359', tiles: [5, 12, 19, 26] },
    guild:     { name: '官营特许', short: '官营', color: '#3c6458', tiles: [9, 23] }
  };

  // 28 tiles around an 8x8 perimeter (clockwise starting at bottom-right corner 0)
  const TILES = [
    // Bottom row (right -> left): 0..7
    { id: 0,  row: 8, col: 8, type: 'start',   name: '京城启程', icon: '🏯', desc: '经此领俸禄 +300 两，停留再犒赏 +100 两' },
    { id: 1,  row: 8, col: 7, type: 'city',    name: '扬州', district: 'huaiyang', price: 120, buildCost: 80,  rents: [18, 55, 130, 240, 380] },
    { id: 2,  row: 8, col: 6, type: 'fate',    name: '奇遇签', icon: '🎋', desc: '抽取一张商道奇遇签' },
    { id: 3,  row: 8, col: 5, type: 'city',    name: '苏州', district: 'huaiyang', price: 140, buildCost: 80,  rents: [22, 65, 150, 270, 420] },
    { id: 4,  row: 8, col: 4, type: 'tax',     name: '市舶司税', icon: '⚖️', amount: 150, desc: '按总资产 8% 缴纳商税（80~150 两，汇入兰亭赏银池）' },
    { id: 5,  row: 8, col: 3, type: 'station', name: '江南驿', district: 'station', icon: '🐎', price: 200 },
    { id: 6,  row: 8, col: 2, type: 'city',    name: '杭州', district: 'wuyue',    price: 180, buildCost: 100, rents: [28, 85, 190, 330, 500] },
    { id: 7,  row: 8, col: 1, type: 'jail',    name: '大理寺', icon: '🏮', desc: '路过探访无碍；禁足需双骰或缴 100 两保释' },

    // Left col (bottom -> top): 8..14
    { id: 8,  row: 7, col: 1, type: 'city',    name: '绍兴', district: 'wuyue',    price: 200, buildCost: 100, rents: [30, 95, 210, 360, 540] },
    { id: 9,  row: 6, col: 1, type: 'guild',   name: '盐政司', district: 'guild',  icon: '🧂', price: 220 },
    { id: 10, row: 5, col: 1, type: 'city',    name: '金陵', district: 'wuyue',    price: 220, buildCost: 120, rents: [35, 105, 230, 390, 580] },
    { id: 11, row: 4, col: 1, type: 'city',    name: '洛阳', district: 'zhongyuan', price: 240, buildCost: 120, rents: [38, 115, 255, 430, 640] },
    { id: 12, row: 3, col: 1, type: 'station', name: '中原驿', district: 'station', icon: '🐎', price: 200 },
    { id: 13, row: 2, col: 1, type: 'city',    name: '开封', district: 'zhongyuan', price: 260, buildCost: 140, rents: [42, 125, 275, 460, 680] },
    { id: 14, row: 1, col: 1, type: 'park',    name: '兰亭雅集', icon: '🍵', desc: '免费憩息，并领走当前全部兰亭赏银池' },

    // Top row (left -> right): 15..21
    { id: 15, row: 1, col: 2, type: 'city',    name: '成都', district: 'bashu',    price: 280, buildCost: 150, rents: [46, 140, 300, 500, 740] },
    { id: 16, row: 1, col: 3, type: 'fate',    name: '奇遇签', icon: '🎋', desc: '抽取一张商道奇遇签' },
    { id: 17, row: 1, col: 4, type: 'city',    name: '重庆', district: 'bashu',    price: 300, buildCost: 150, rents: [50, 150, 325, 540, 790] },
    { id: 18, row: 1, col: 5, type: 'city',    name: '长安', district: 'guanzhong', price: 340, buildCost: 180, rents: [58, 175, 370, 610, 880] },
    { id: 19, row: 1, col: 6, type: 'station', name: '关中驿', district: 'station', icon: '🐎', price: 200 },
    { id: 20, row: 1, col: 7, type: 'city',    name: '敦煌', district: 'guanzhong', price: 360, buildCost: 180, rents: [62, 185, 395, 650, 940] },
    { id: 21, row: 1, col: 8, type: 'gotojail', name: '官府稽查', icon: '📜', desc: '账目待查，直接移送大理寺禁足' },

    // Right col (top -> bottom): 22..27
    { id: 22, row: 2, col: 8, type: 'city',    name: '泉州', district: 'haisi',    price: 380, buildCost: 200, rents: [68, 200, 420, 690, 980] },
    { id: 23, row: 3, col: 8, type: 'guild',   name: '漕运司', district: 'guild',  icon: '⛵', price: 220 },
    { id: 24, row: 4, col: 8, type: 'city',    name: '广州', district: 'haisi',    price: 400, buildCost: 200, rents: [74, 215, 450, 740, 1060] },
    { id: 25, row: 5, col: 8, type: 'fate',    name: '奇遇签', icon: '🎋', desc: '抽取一张商道奇遇签' },
    { id: 26, row: 6, col: 8, type: 'station', name: '海丝驿', district: 'station', icon: '🐎', price: 200 },
    { id: 27, row: 7, col: 8, type: 'city',    name: '紫禁坊', district: 'imperial', price: 480, buildCost: 240, rents: [95, 270, 560, 900, 1280] }
  ];

  const FATE_CARDS = [
    { id: 'tea-harvest', title: '春茶丰收', text: '今年江南明前茶品质上乘，茶商争相竞购，净赚一笔红利。', kind: 'cash', value: 260, effect: '获银 +260 两' },
    { id: 'silk-caravan', title: '丝路驼队归来', text: '西域商队满载香料与玉器平安抵京，分红丰厚。', kind: 'cash', value: 320, effect: '获银 +320 两' },
    { id: 'imperial-grant', title: '皇商嘉奖', text: '商号诚信经营，获朝廷赐匾嘉奖纹银。', kind: 'cash', value: 200, effect: '获银 +200 两' },
    { id: 'festival-gift', title: '上元灯会分红', text: '商铺灯市大卖，各路同行纷纷登门贺喜，每人奉上贺礼 80 两。', kind: 'collectAll', value: 80, effect: '向每位同行收礼 +80 两' },
    { id: 'charity-banquet', title: '曲水流觞雅宴', text: '你做东邀请诸位商贾雅集赋诗，向每位同行各赠茶资 60 两。', kind: 'payAll', value: 60, effect: '赠予每位同行 -60 两' },
    { id: 'canal-repair', title: '运河疏浚捐银', text: '江南漕运修缮河堤，商号按例捐助工银，汇入兰亭赏银池。', kind: 'tax', value: 180, effect: '捐银 -180 两' },
    { id: 'storm-delay', title: '风雨阻道', text: '突逢急雨，货船延误赔付违约金，汇入兰亭赏银池。', kind: 'tax', value: 140, effect: '赔付 -140 两' },
    { id: 'roof-tax', title: '商铺修缮令', text: '入冬前检修商号屋檐，每座已建商铺（每级）需花修缮费 45 两。', kind: 'repair', value: 45, effect: '每级商铺支出 45 两' },
    { id: 'go-start', title: '快马返京', text: '接京城急书，快马直奔「京城启程」，经起点领 300 两俸禄，停驻再赏 100 两！', kind: 'moveTo', target: 0, collectStart: true, effect: '直达京城启程（共得 +400 两）' },
    { id: 'go-lanting', title: '兰亭赴约', text: '友人邀你共赴「兰亭雅集」，径直前往领走赏银池！', kind: 'moveTo', target: 14, collectStart: true, effect: '直达兰亭雅集' },
    { id: 'go-changan', title: '长安盛会', text: '西市万商云集，乘驿车直赴「长安」，若途经起点可领俸禄。', kind: 'moveTo', target: 18, collectStart: true, effect: '直达长安' },
    { id: 'go-zijin', title: '御赐巡坊', text: '奉旨巡察「紫禁坊」，看看皇城绝版商坊花落谁家。', kind: 'moveTo', target: 27, collectStart: true, effect: '直达紫禁坊' },
    { id: 'step-back', title: '折返寻墨', text: '行囊遗落诗卷，回退 3 步寻回。', kind: 'moveRel', delta: -3, effect: '后退 3 格' },
    { id: 'step-forward', title: '顺风扬帆', text: '东风助力，轻舟疾行前进 3 步！', kind: 'moveRel', delta: 3, effect: '前进 3 格' },
    { id: 'go-jail', title: '账簿抽检', text: '突遇官府临时抽核商税，须赴「大理寺」配合核查。', kind: 'jail', effect: '移送大理寺禁足' },
    { id: 'lucky-dice', title: '墨竹呈祥', text: '偶得名家墨竹真迹转手卖出，获利 220 两并获额外行动气运。', kind: 'cash', value: 220, extraRoll: true, effect: '获银 +220 两 · 再掷一次' }
  ];

  return {
    PLAYER_PALETTES,
    AI_NAMES,
    BUILD_NAMES,
    BUILD_SHORT,
    DISTRICTS,
    TILES,
    FATE_CARDS
  };
})();
