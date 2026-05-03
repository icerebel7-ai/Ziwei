import { Request, Response } from 'express';
import { getCards, updateCard } from '../services/supabaseService';

class CardsController {
    async fetchCards(req: Request, res: Response) {
        try {
            const cards = await getCards();
            res.status(200).json(cards);
        } catch (error) {
            res.status(500).json({ message: 'Error fetching cards', error });
        }
    }

    async updateCardData(req: Request, res: Response) {
        const { id } = req.params;
        const cardData = req.body;

        try {
            const updatedCard = await updateCard(id, cardData);
            res.status(200).json(updatedCard);
        } catch (error) {
            res.status(500).json({ message: 'Error updating card', error });
        }
    }
}

export default new CardsController();