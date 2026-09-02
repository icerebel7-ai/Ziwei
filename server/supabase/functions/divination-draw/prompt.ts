export interface StarInput {
  main_stars: string;
  main_stars_position: "正位" | "逆位";
  support_stars: string;
  support_stars_position: "正位" | "逆位";
  life_stage: string;
  stage_star_position: "正位" | "逆位";
  main_star_id?: string;
  support_star_id?: string;
  life_stage_id?: string;
}

const POSITION_VALUES = new Set(["正位", "逆位"]);
const CARD_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLACEHOLDER_PATTERN = /\{[a-zA-Z_][a-zA-Z0-9_]*\}/g;

type CardLayer = "main" | "auxiliary" | "stage";
type CardDefinition = { name: string; layer: CardLayer };

const cardCatalog = new Map<string, CardDefinition>([
  ...[
    ["ziwei", "紫微"],
    ["ziwei-qisha", "紫微·七杀"],
    ["ziwei-tianfu", "紫微·天府"],
    ["ziwei-tianxiang", "紫微·天相"],
    ["ziwei-pojun", "紫微·破军"],
    ["ziwei-tanlang", "紫微·贪狼"],
    ["tianji", "天机"],
    ["tianji-taiyin", "天机·太阴"],
    ["tianji-tianliang", "天机·天梁"],
    ["tianji-jumen", "天机·巨门"],
    ["taiyang", "太阳"],
    ["taiyang-taiyin", "太阳·太阴"],
    ["taiyang-jumen", "太阳·巨门"],
    ["taiyang-tianliang", "太阳·天梁"],
    ["wuqu", "武曲"],
    ["wuqu-qisha", "武曲·七杀"],
    ["wuqu-tanlang", "武曲·贪狼"],
    ["wuqu-tianfu", "武曲·天府"],
    ["wuqu-tianxiang", "武曲·天相"],
    ["wuqu-pojun", "武曲·破军"],
    ["tiantong", "天同"],
    ["tiantong-taiyin", "天同·太阴"],
    ["tiantong-tianliang", "天同·天梁"],
    ["tiantong-jumen", "天同·巨门"],
    ["lianzhen", "廉贞"],
    ["lianzhen-qisha", "廉贞·七杀"],
    ["lianzhen-pojun", "廉贞·破军"],
    ["lianzhen-tanlang", "廉贞·贪狼"],
    ["lianzhen-tianfu", "廉贞·天府"],
    ["lianzhen-tianxiang", "廉贞·天相"],
    ["tianfu", "天府"],
    ["taiyin", "太阴"],
    ["tanlang", "贪狼"],
    ["jumen", "巨门"],
    ["tianxiang", "天相"],
    ["tianliang", "天梁"],
    ["qisha", "七杀"],
    ["pojun", "破军"],
    ["konggong", "空宫"],
  ].map(([id, name]) => [id, { name, layer: "main" as const }] as const),
  ...[
    ["zuofu", "左辅"],
    ["youbi", "右弼"],
    ["wenchang", "文昌"],
    ["wenqu", "文曲"],
    ["tiankui", "天魁"],
    ["tianyue", "天钺"],
    ["lucun", "禄存"],
    ["qingyang", "擎羊"],
    ["tuoluo", "陀罗"],
    ["huoxing", "火星"],
    ["lingxing", "铃星"],
    ["tianxing", "天刑"],
    ["yinsha", "阴煞"],
    ["kongjie", "空劫"],
    ["hongluan-tianxi", "红鸾·天喜"],
    ["hualu", "化禄"],
    ["huaquan", "化权"],
    ["huake", "化科"],
    ["huaji", "化忌"],
  ].map(([id, name]) => [id, { name, layer: "auxiliary" as const }] as const),
  ...[
    ["changsheng", "长生"],
    ["muyu", "沐浴"],
    ["guandai", "冠带"],
    ["linguan", "临官"],
    ["diwang", "帝旺"],
    ["shuai", "衰"],
    ["bing", "病"],
    ["si", "死"],
    ["mu", "墓"],
    ["jue", "绝"],
    ["tai", "胎"],
    ["yang", "养"],
  ].map(([id, name]) => [id, { name, layer: "stage" as const }] as const),
]);

const isNonEmptyString = (value: unknown, maxLength: number): value is string =>
  typeof value === "string" && value.trim().length > 0 &&
  value.length <= maxLength;

export function parseDivinationInput(body: unknown): {
  question: string;
  starInput: StarInput;
} {
  if (!body || typeof body !== "object") {
    throw new Error("Invalid request: question and starInput required");
  }

  const { question, starInput } = body as Record<string, unknown>;
  if (
    !isNonEmptyString(question, 2000) || !starInput ||
    typeof starInput !== "object"
  ) {
    throw new Error("Invalid request: question and starInput required");
  }

  const input = starInput as Record<string, unknown>;
  const nameFields = ["main_stars", "support_stars", "life_stage"] as const;
  const positionFields = [
    "main_stars_position",
    "support_stars_position",
    "stage_star_position",
  ] as const;
  const idFields = [
    "main_star_id",
    "support_star_id",
    "life_stage_id",
  ] as const;

  for (const field of nameFields) {
    if (!isNonEmptyString(input[field], 100)) {
      throw new Error(`Invalid starInput.${field}`);
    }
  }
  for (const field of positionFields) {
    if (
      typeof input[field] !== "string" || !POSITION_VALUES.has(input[field])
    ) {
      throw new Error(`Invalid starInput.${field}`);
    }
  }
  for (const field of idFields) {
    const value = input[field];
    if (
      value !== undefined && (
        typeof value !== "string" || value.length > 100 ||
        !CARD_ID_PATTERN.test(value)
      )
    ) {
      throw new Error(`Invalid starInput.${field}`);
    }
  }

  const canonicalCards = [
    ["main_star_id", "main_stars", "main"],
    ["support_star_id", "support_stars", "auxiliary"],
    ["life_stage_id", "life_stage", "stage"],
  ] as const;
  for (const [idField, nameField, expectedLayer] of canonicalCards) {
    const id = input[idField];
    const card = typeof id === "string"
      ? cardCatalog.get(id)
      : [...cardCatalog.values()].find(({ name, layer }) =>
        name === input[nameField] && layer === expectedLayer
      );
    if (
      !card || card.name !== input[nameField] || card.layer !== expectedLayer
    ) {
      throw new Error(
        `Mismatched starInput.${idField} and starInput.${nameField}`,
      );
    }
  }

  return {
    question: question.trim(),
    starInput: input as unknown as StarInput,
  };
}

export function renderPrompt(
  template: string,
  question: string,
  starInput: StarInput,
): string {
  const stars = [
    `主星：${starInput.main_stars}（${starInput.main_stars_position}）`,
    `辅星：${starInput.support_stars}（${starInput.support_stars_position}）`,
    `十二长生：${starInput.life_stage}（${starInput.stage_star_position}）`,
  ].join("\n");
  const replacements: Record<string, string> = {
    stars,
    question,
    main_stars: starInput.main_stars,
    main_stars_position: starInput.main_stars_position,
    support_stars: starInput.support_stars,
    support_stars_position: starInput.support_stars_position,
    life_stage: starInput.life_stage,
    stage_star_position: starInput.stage_star_position,
  };

  const unsupported = (template.match(PLACEHOLDER_PATTERN) || [])
    .filter((placeholder) => !(placeholder.slice(1, -1) in replacements));
  if (unsupported.length > 0) {
    throw new Error(
      `Unsupported prompt placeholders: ${
        [...new Set(unsupported)].join(", ")
      }`,
    );
  }

  return template.replace(
    PLACEHOLDER_PATTERN,
    (placeholder) => replacements[placeholder.slice(1, -1)],
  );
}

const persistedPosition = (position: "正位" | "逆位") =>
  position === "逆位" ? "reversed" : "upright";

export function buildPersistedCards(starInput: StarInput): string[] {
  const cards = [
    [
      starInput.main_star_id,
      starInput.main_stars,
      starInput.main_stars_position,
    ],
    [
      starInput.support_star_id,
      starInput.support_stars,
      starInput.support_stars_position,
    ],
    [
      starInput.life_stage_id,
      starInput.life_stage,
      starInput.stage_star_position,
    ],
  ] as const;

  return cards.map(([id, name, position]) =>
    id ? `${id}:${persistedPosition(position)}` : `${name}:${position}`
  );
}
