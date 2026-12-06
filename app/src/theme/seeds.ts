export interface ThemeSeed {
  id: string;
  name: string;
  unit: string;
  color: string;
  characterId?: number;
}

export const UNIT_META: Array<{ id: string; label: string; color: string }> = [
  { id: 'default', label: '默认主题', color: '#3bb89e' },
  { id: 'light_sound', label: 'Leo/need', color: '#4455dd' },
  { id: 'idol', label: 'MORE MORE JUMP！', color: '#64dd17' },
  { id: 'street', label: 'Vivid BAD SQUAD', color: '#ee1166' },
  { id: 'theme_park', label: 'Wonderlands×Showtime', color: '#ff9900' },
  { id: 'school_refusal', label: '25点，Nightcord见。', color: '#884499' },
  { id: 'piapro', label: '虚拟歌手', color: '#33ccbb' },
];

export const THEME_SEEDS: ThemeSeed[] = [
  { id: 'mysekai_mint', name: 'MySekai 翠绿', unit: 'default', color: '#1b8c74' },
  // Leo/need
  { id: 'char_1', characterId: 1, name: '星乃一歌', unit: 'light_sound', color: '#33aaee' },
  { id: 'char_2', characterId: 2, name: '天马咲希', unit: 'light_sound', color: '#ffdd44' },
  { id: 'char_3', characterId: 3, name: '望月穗波', unit: 'light_sound', color: '#ee6666' },
  { id: 'char_4', characterId: 4, name: '日野森志步', unit: 'light_sound', color: '#bbdd22' },
  // MORE MORE JUMP!
  { id: 'char_5', characterId: 5, name: '花里实乃理', unit: 'idol', color: '#ffccaa' },
  { id: 'char_6', characterId: 6, name: '桐谷遥', unit: 'idol', color: '#99ccff' },
  { id: 'char_7', characterId: 7, name: '桃井爱莉', unit: 'idol', color: '#ffaacc' },
  { id: 'char_8', characterId: 8, name: '日野森雫', unit: 'idol', color: '#99eedd' },
  // Vivid BAD SQUAD
  { id: 'char_9', characterId: 9, name: '小豆泽心羽', unit: 'street', color: '#ff6699' },
  { id: 'char_10', characterId: 10, name: '白石杏', unit: 'street', color: '#00bbdd' },
  { id: 'char_11', characterId: 11, name: '东云彰人', unit: 'street', color: '#ff7722' },
  { id: 'char_12', characterId: 12, name: '青柳冬弥', unit: 'street', color: '#0077dd' },
  // Wonderlands×Showtime
  { id: 'char_13', characterId: 13, name: '天马司', unit: 'theme_park', color: '#ffbb00' },
  { id: 'char_14', characterId: 14, name: '凤笑梦', unit: 'theme_park', color: '#ff66bb' },
  { id: 'char_15', characterId: 15, name: '草薙宁宁', unit: 'theme_park', color: '#33dd99' },
  { id: 'char_16', characterId: 16, name: '神代类', unit: 'theme_park', color: '#bb88ee' },
  // 25-ji, Nightcord de.
  { id: 'char_17', characterId: 17, name: '宵崎奏', unit: 'school_refusal', color: '#bb6688' },
  { id: 'char_18', characterId: 18, name: '朝比奈真冬', unit: 'school_refusal', color: '#8888cc' },
  { id: 'char_19', characterId: 19, name: '东云绘名', unit: 'school_refusal', color: '#ccaa88' },
  { id: 'char_20', characterId: 20, name: '晓山瑞希', unit: 'school_refusal', color: '#ddaacc' },
  // Virtual Singer
  { id: 'char_21', characterId: 21, name: '初音未来', unit: 'piapro', color: '#33ccbb' },
  { id: 'char_22', characterId: 22, name: '镜音铃', unit: 'piapro', color: '#ffcc11' },
  { id: 'char_23', characterId: 23, name: '镜音连', unit: 'piapro', color: '#ffee11' },
  { id: 'char_24', characterId: 24, name: '巡音流歌', unit: 'piapro', color: '#ffbbcc' },
  { id: 'char_25', characterId: 25, name: 'MEIKO', unit: 'piapro', color: '#dd4444' },
  { id: 'char_26', characterId: 26, name: 'KAITO', unit: 'piapro', color: '#3366cc' },
];

export function findThemeSeed(id: string): ThemeSeed {
  return THEME_SEEDS.find((s) => s.id === id) || THEME_SEEDS[0];
}
