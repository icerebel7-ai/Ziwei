export interface User {
  id: string;
  email: string;
  name?: string;
  credits: number;
  createdAt: string;
}

export interface DivinationCard {
  id: string;
  name: {
    zh: string;
    en: string;
  };
  description: {
    zh: string;
    en: string;
  };
  image: string;
  type: 'major' | 'minor';
}

export interface DivinationRecord {
  id: string;
  userId: string;
  question: string;
  cards: DivinationCard[];
  result: string;
  createdAt: string;
  language: 'zh' | 'en';
}

export interface ShowcaseCase {
  id: string;
  question: {
    zh: string;
    en: string;
  };
  result: {
    zh: string;
    en: string;
  };
  feedback: {
    zh: string;
    en: string;
  };
}

export interface DailyFortune {
  date: string;
  fortune: {
    zh: string;
    en: string;
  };
  message: {
    zh: string;
    en: string;
  };
}

export interface CreditPackage {
  id: string;
  credits: number;
  price: number;
  popular?: boolean;
}

export type Language = 'zh' | 'en';
