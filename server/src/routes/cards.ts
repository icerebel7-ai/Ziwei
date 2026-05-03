import { Router } from 'express';
import CardsController from '../controllers/cardsController';

const router = Router();
const cardsController = new CardsController();

// Route to fetch all cards
router.get('/', cardsController.getAllCards.bind(cardsController));

// Route to fetch a specific card by ID
router.get('/:id', cardsController.getCardById.bind(cardsController));

// Route to create a new card
router.post('/', cardsController.createCard.bind(cardsController));

// Route to update an existing card by ID
router.put('/:id', cardsController.updateCard.bind(cardsController));

// Route to delete a card by ID
router.delete('/:id', cardsController.deleteCard.bind(cardsController));

export default router;