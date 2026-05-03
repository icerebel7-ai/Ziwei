import { Card } from '../types'; // Assuming Card is a type defined in your types/index.d.ts

const fortunes: string[] = [
    "You will have a great day!",
    "Success is on the horizon.",
    "A surprise is waiting for you.",
    "You will find what you seek.",
    "Happiness is coming your way."
];

export const getRandomFortune = (): string => {
    const randomIndex = Math.floor(Math.random() * fortunes.length);
    return fortunes[randomIndex];
};

export const getFortuneCards = (): Card[] => {
    return fortunes.map((fortune, index) => ({
        id: index + 1,
        message: fortune
    }));
};