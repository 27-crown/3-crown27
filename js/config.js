/* 全局配置：难度、武器、技能、商店、勋章 */

/* ---------- 5 级难度 ---------- */
const DIFFICULTIES = [
  { id: 'easy', name: '新兵', desc: '敌人较少较弱，适合上手', hpMul: 0.7, dmgMul: 0.7, countMul: 0.7, dropMul: 1.3, bossHpMul: 0.8, enemyFireMul: 0.7 },
  { id: 'normal', name: '老兵', desc: '标准难度', hpMul: 1, dmgMul: 1, countMul: 1, dropMul: 1, bossHpMul: 1, enemyFireMul: 1 },
  { id: 'hard', name: '精英', desc: '敌人更多、更凶', hpMul: 1.25, dmgMul: 1.2, countMul: 1.2, dropMul: 0.9, bossHpMul: 1.25, enemyFireMul: 1.2 },
  { id: 'expert', name: '王牌', desc: '高难度挑战', hpMul: 1.45, dmgMul: 1.4, countMul: 1.4, dropMul: 0.8, bossHpMul: 1.45, enemyFireMul: 1.4 },
  { id: 'hell', name: '修罗', desc: '极限难度', hpMul: 1.75, dmgMul: 1.7, countMul: 1.6, dropMul: 0.7, bossHpMul: 1.7, enemyFireMul: 1.6 },
];

/* ---------- 游戏模式 ---------- */
const MODES = {
  story:   { name: '战役模式', desc: '经典战役，共 12 波，含 Boss 战', endless: false, coop: false, duel: false, targetWave: 12 },
  endless: { name: '无尽模式', desc: '无限波次，难度持续攀升，挑战极限', endless: true, coop: false, duel: false, targetWave: Infinity },
  coop:    { name: '双人合作', desc: 'P1(WASD/1-3) + P2(方向键/JKL) 同屏并肩作战', coop: true, duel: false, targetWave: 12 },
  duel:    { name: '双人PK', desc: '同屏对决，可攻击对方，时间到比得分', duel: true, timeLimit: 120, targetWave: Infinity },
  online:  { name: '在线PK', desc: '生成邀请码，邀请好友线上对战', online: true, timeLimit: 120, targetWave: Infinity },
};

/* ---------- 8 种武器（发射方式） ---------- */
const WEAPONS = [
  { id: 'pulse', name: '脉冲激光', desc: '直线连射，升级后多连发', color: '#00e5ff' },
  { id: 'scatter', name: '散射离子炮', desc: '扇形散射，清怪高效', color: '#ffd700' },
  { id: 'missile', name: '追踪导弹', desc: '自动追踪最近敌人', color: '#ff9f1c' },
  { id: 'pierce', name: '穿透激光', desc: '贯穿所有敌人', color: '#7dffb0' },
  { id: 'orbit', name: '环绕浮游炮', desc: '环绕机身旋转射击', color: '#c77dff' },
  { id: 'cross', name: '交叉光束', desc: 'X 型交叉弹幕', color: '#ff5c8a' },
  { id: 'rail', name: '电磁轨道炮', desc: '宽厚高伤激光', color: '#ffb300' },
  { id: 'storm', name: '风暴齐射', desc: '大范围弹幕', color: '#f72585' },
];
/* 各武器解锁所需积分（0 表示默认解锁） */
const WEAPON_UNLOCK = { pulse: 0, scatter: 80, missile: 140, pierce: 200, orbit: 260, cross: 320, rail: 400, storm: 500 };

/* ---------- 战机解锁：关卡数量（wave）或积分（credit）---------- */
const PLANE_UNLOCK = {
  phantom:      { name: '幻影', wave: 0, credit: 0 },
  interceptor:  { name: '掠空者', wave: 0, credit: 0 },
  bulwark:      { name: '堡垒', wave: 0, credit: 0 },
  shadow:       { name: '暗影', wave: 4, credit: 0, desc: '通过 4 关解锁' },
  titan:        { name: '泰坦', wave: 8, credit: 600, desc: '通过 8 关 + 600 积分' },
};

/* ---------- 技能（电脑端 1/2/3） ---------- */
const SKILLS = [
  { id: 'bomb', key: 1, name: '必杀', desc: '全屏清屏并重创敌人', color: '#ffd700', cd: 12 },
  { id: 'shield', key: 2, name: '护盾', desc: '3 秒无敌护盾', color: '#00e5ff', cd: 15 },
  { id: 'wing', key: 3, name: '僚机', desc: '召唤僚机火力 6 秒', color: '#7dffb0', cd: 18 },
];
/* 双人本地 P2 技能键位 */
const SKILLS_P2 = [
  { id: 'bomb', key: 'KeyJ', name: '必杀', color: '#ffd700', cd: 12 },
  { id: 'shield', key: 'KeyK', name: '护盾', color: '#00e5ff', cd: 15 },
  { id: 'wing', key: 'KeyL', name: '僚机', color: '#7dffb0', cd: 18 },
];

/* ---------- 商店（积分兑换永久强化） ---------- */
const SHOP = [
  { id: 'hp', name: '装甲强化', base: 50, step: 1.6, max: 10, desc: '+20 最大生命', apply: (s) => { s.bonusHp += 20; } },
  { id: 'dmg', name: '火力强化', base: 60, step: 1.6, max: 10, desc: '+8% 伤害', apply: (s) => { s.bonusDmg += 0.08; } },
  { id: 'rate', name: '射速强化', base: 70, step: 1.6, max: 10, desc: '+6% 射速', apply: (s) => { s.bonusRate += 0.06; } },
  { id: 'spd', name: '引擎强化', base: 50, step: 1.5, max: 8, desc: '+20 移速', apply: (s) => { s.bonusSpd += 20; } },
  { id: 'cd', name: '冷却芯片', base: 90, step: 1.7, max: 6, desc: '技能冷却 -1 秒', apply: (s) => { s.bonusCd += 1; } },
  { id: 'lv', name: '初始火力', base: 120, step: 2, max: 5, desc: '初始武器等级 +1', apply: (s) => { s.startLv += 1; } },
];

/* ---------- 勋章（达成条件获得永久加成） ---------- */
const MEDALS = [
  { id: 'm_win1', name: '初战告捷', desc: '任意模式通过第 1 波', cond: 'wave', n: 1, bonus: { dmg: 0.02 } },
  { id: 'm_wave10', name: '十波老兵', desc: '单局通过 10 波', cond: 'wave', n: 10, bonus: { dmg: 0.03, hp: 10 } },
  { id: 'm_kill100', name: '百人斩', desc: '累计击杀 100', cond: 'kills', n: 100, bonus: { rate: 0.02 } },
  { id: 'm_kill500', name: '千机斩', desc: '累计击杀 500', cond: 'kills', n: 500, bonus: { dmg: 0.05 } },
  { id: 'm_combo10', name: '连杀风暴', desc: '达成 10 连杀', cond: 'combo', n: 10, bonus: { rate: 0.03 } },
  { id: 'm_combo30', name: '无双连杀', desc: '达成 30 连杀', cond: 'combo', n: 30, bonus: { dmg: 0.06 } },
  { id: 'm_boss3', name: '屠龙者', desc: '累计击败 3 个 Boss', cond: 'boss', n: 3, bonus: { hp: 20 } },
  { id: 'm_endless20', name: '无尽猎人', desc: '无尽模式到达 20 波', cond: 'endless', n: 20, bonus: { rate: 0.04 } },
  { id: 'm_score50k', name: '高分传说', desc: '单局得分 50000', cond: 'score', n: 50000, bonus: { dmg: 0.04 } },
  { id: 'm_duel5', name: '决斗者', desc: '双人PK获胜 5 场', cond: 'duel', n: 5, bonus: { hp: 10, rate: 0.02 } },
  { id: 'm_shop5', name: '精打细算', desc: '累计购买 5 次商店强化', cond: 'shop', n: 5, bonus: { cd: 1 } },
  { id: 'm_total100k', name: '苍穹王者', desc: '累计获得 100000 分', cond: 'totalScore', n: 100000, bonus: { dmg: 0.08, hp: 30 } },
];
