// World units are radii, displayed length is the diameter in micrometres.
export const species = [
  ["光砂", "ffd173", 0.245, 0.27, 3, "成簇漂流。贴近就能吸收，适合补足连击。"],
  ["青簇藻", "50f1a3", 0.47, 0.65, 5, "六片叶绿体围成花冠。受惊时整群散开。"],
  ["弧菌", "5ccfff", 0.67, 1.28, 8, "蓝色短杆。遇到大生物会折线逃跑。"],
  ["绣球孢", "dd92ff", 0.93, 0.52, 12, "带着紫色囊泡，随潮水缓慢起伏。"],
  [
    "彗尾虫",
    "69f5db",
    1.21,
    1.65,
    16,
    "尾鞭摆动时会突然加速，常追食小型细胞。",
  ],
  ["琉璃水母", "91a9ff", 1.58, 1.15, 24, "收缩伞膜间歇推进，捕食藻类和细菌。"],
  [
    "赤镰",
    "ff5466",
    1.66,
    2.24,
    34,
    "锁定后沿红线扑击。横移躲开，金环亮起时贴身反猎。",
  ],
  [
    "金灯星",
    "ffb748",
    0.57,
    2.32,
    26,
    "金色五角稀有种。逃得很快，吃掉可额外恢复生命与体力。",
  ],
  [
    "棘冠王",
    "ff7653",
    2.65,
    1.95,
    55,
    "精英捕食者。追踪更久、扑得更远，失手后的虚弱期较短。",
  ],
].map(([name, color, r, speed, xp, note], id) => ({
  id,
  name,
  color,
  r,
  speed,
  xp,
  note,
  enemy: id === 6 || id === 8,
}));
export const stages = ["芽生体", "游光体", "花冠体", "辉潮体"];
export const goals = [155, 365, 765, 1350],
  radii = [1, 1.35, 1.84, 2.48, 3.25];
export const skills = [
  { name: "冲刺", key: "Space", icon: "dash", cost: 22, cd: 1.8 },
  { name: "引潮", key: "KeyQ", icon: "pull", cost: 34, cd: 8 },
  { name: "鲸吞", key: "KeyE", icon: "wave", cost: 48, cd: 12 },
];
export const traits = [
  ["silk", "滤食触须", "吸附距离增加 40%", "pull"],
  ["jet", "流线尾鳍", "游速提升 22%，冲刺冷却缩短 25%", "dash"],
  ["shield", "珍珠甲", "扑击伤害降低 38%，受击保护延长", "shield"],
  ["gill", "储能鳃", "体力恢复加快 55%，技能消耗降低 15%", "energy"],
  ["heart", "共生核", "每次吞噬恢复 2 点生命，饥饿减慢 25%", "hp"],
  ["chain", "光合链", "连击窗口延长 1.4 秒，连击成长奖励翻倍", "star"],
  ["tide", "潮汐环", "引潮持续增加 1 秒，鲸吞半径增加 40%", "wave"],
].map(([key, name, desc, icon]) => ({ key, name, desc, icon }));
export const events = ["缺氧云团", "强劲洋流", "赤镰群游"];
