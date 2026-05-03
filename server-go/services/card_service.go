package services

import (
	"fmt"
	"ziwei-server/config"
	"ziwei-server/models"
)

// GetAllCards fetches all cards from the database
func GetAllCards() ([]models.Card, error) {
	db := config.GetDB()

	var cards []models.Card
	if err := db.Find(&cards).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch cards: %w", err)
	}

	return cards, nil
}

// GetCardByID fetches a single card by ID
func GetCardByID(id uint) (*models.Card, error) {
	db := config.GetDB()

	var card models.Card
	if err := db.First(&card, id).Error; err != nil {
		return nil, fmt.Errorf("card not found")
	}

	return &card, nil
}

// CreateCard creates a new card
func CreateCard(card *models.Card) error {
	db := config.GetDB()

	if err := db.Create(card).Error; err != nil {
		return fmt.Errorf("failed to create card: %w", err)
	}

	return nil
}

// UpdateCard updates an existing card by ID
func UpdateCard(id uint, updates map[string]interface{}) (*models.Card, error) {
	db := config.GetDB()

	var card models.Card
	if err := db.First(&card, id).Error; err != nil {
		return nil, fmt.Errorf("card not found")
	}

	// Update fields
	if err := db.Model(&card).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("failed to update card: %w", err)
	}

	// Fetch updated card
	if err := db.First(&card, id).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch updated card: %w", err)
	}

	return &card, nil
}

// DeleteCard deletes a card by ID
func DeleteCard(id uint) error {
	db := config.GetDB()

	var card models.Card
	if err := db.First(&card, id).Error; err != nil {
		return fmt.Errorf("card not found")
	}

	if err := db.Delete(&card).Error; err != nil {
		return fmt.Errorf("failed to delete card: %w", err)
	}

	return nil
}
