// 优美的格言和散文句子库

export const BLESSINGS_ZH = [
  '人生若只如初见，何事秋风悲画扇。愿你心中有光，眼里有笑，脚下有风。',
  '云在青天水在瓶，心无挂碍自从容。今日所遇，皆是善缘。',
  '山有木兮木有枝，心悦君兮君不知。但愿人长久，千里共婵娟。',
  '世事如棋，不过一局。人生如茶，不过一杯。愿你从容对待每一场相遇。',
  '花开堪折直须折，莫待无花空折枝。把握当下，珍惜眼前人。',
  '海上生明月，天涯共此时。远方虽远，心意相通。',
  '采菊东篱下，悠然见南山。愿你寻得心中那片净土。',
  '春有百花秋有月，夏有凉风冬有雪。若无闲事挂心头，便是人间好时节。',
  '行到水穷处，坐看云起时。人生不如意事十之八九，唯有豁达从容。',
  '竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。',
  '纵使人生如逆旅，我亦是行人。愿你在尘世里，活成一束光。',
  '山高水长，终有归期。所有的相遇都是久别重逢。',
  '愿你历经千帆，归来仍是少年。保持初心，方得始终。',
  '人间烟火气，最抚凡人心。愿你三冬暖，春不寒。',
  '岁月不居，时节如流。愿你珍惜当下，不负韶华。',
  '云淡风轻近午天，傍花随柳过前川。愿你心怀阳光，温暖前行。',
  '浮生若梦，为欢几何。愿你把握当下，活出精彩。',
  '世间万物，唯有爱与美食不可辜负。愿你被这个世界温柔相待。',
  '花有重开日，人无再少年。珍惜眼前，莫负光阴。',
  '红尘紫陌，蓦然回首，多少相逢在梦中。愿你遇见美好。',
  '心若向阳，无谓悲伤。愿你眼里有光，心中有暖。',
  '一花一世界，一叶一菩提。愿你在平凡中发现不凡。',
  '清风徐来，水波不兴。愿你内心平和，岁月静好。',
  '落霞与孤鹜齐飞，秋水共长天一色。愿你欣赏生命中的每一道风景。',
  '人生天地间，忽如远行客。愿你不忘初心，勇敢前行。',
  '明月几时有，把酒问青天。愿你常怀喜乐，不负流年。',
  '天生我材必有用，千金散尽还复来。相信自己，未来可期。',
  '长风破浪会有时，直挂云帆济沧海。愿你乘风破浪，一往无前。',
  '山重水复疑无路，柳暗花明又一村。困境之后，必有转机。',
  '草木有本心，何求美人折。做真实的自己，才是最美。',
];

export const BLESSINGS_EN = [
  'Life is a journey, not a destination. May you find joy in every step you take.',
  'Like clouds in the sky and water in the jar, may your heart be free and at peace.',
  'The best time to plant a tree was 20 years ago. The second best time is now.',
  'In the midst of chaos, there is also opportunity. Embrace every challenge with grace.',
  'May you be brave enough to start and strong enough to continue.',
  'Stars can\'t shine without darkness. Your light will guide you through.',
  'The flower that blooms in adversity is the most rare and beautiful of all.',
  'May you find serenity in every season of life, for each brings its own beauty.',
  'When you reach the end of your rope, tie a knot and hold on. Better days are coming.',
  'Life is not about waiting for the storm to pass, but learning to dance in the rain.',
  'May you return with the same wonder in your eyes, despite the miles traveled.',
  'Mountains and rivers never meet, but people do. Every meeting is a precious reunion.',
  'May you sail through a thousand storms and still return with hope in your heart.',
  'The warmth of human connection is life\'s greatest comfort. May you always find it.',
  'Time flows like water. May you cherish each moment as it passes.',
  'Gentle winds and clear skies await you. May warmth guide your path forward.',
  'Life is but a fleeting dream. Make it a beautiful one worth remembering.',
  'In this world, love and kindness should never be taken for granted. May you receive both.',
  'Flowers bloom again, but youth does not return. Cherish the present moment.',
  'Looking back through the purple paths of life, may you find beauty in every memory.',
  'If your heart faces the sun, sadness will always fall behind you.',
  'In every flower lies a universe, in every leaf a sacred truth. Find wonder in the ordinary.',
  'May gentle breezes calm your waters, and may your life be filled with serenity.',
  'Like sunset and solitary birds flying together, may you appreciate every vista of life.',
  'We are all travelers passing through. May your journey be filled with purpose.',
  'Under the same moon, across different skies, may you find joy in simple pleasures.',
  'Your unique talents are needed in this world. Believe in yourself and your future.',
  'When the time comes to break through, your sails will catch the wind. Keep moving forward.',
  'After the winding mountain paths, a bright village awaits. Hope follows hardship.',
  'Be yourself. Authentic beauty needs no embellishment.',
];

// 随机获取一条寄语
export function getRandomBlessing(language: 'zh' | 'en' = 'zh'): string {
  const blessings = language === 'zh' ? BLESSINGS_ZH : BLESSINGS_EN;
  const randomIndex = Math.floor(Math.random() * blessings.length);
  return blessings[randomIndex];
}

// 基于日期获取固定的寄语（用户每天只能抽取一次）
export function getDailyBlessing(date: Date, language: 'zh' | 'en' = 'zh'): string {
  const blessings = language === 'zh' ? BLESSINGS_ZH : BLESSINGS_EN;
  const dayOfYear = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
  const index = dayOfYear % blessings.length;
  return blessings[index];
}
