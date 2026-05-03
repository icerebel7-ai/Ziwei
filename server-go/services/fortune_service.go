package services

import (
	"fmt"
	"math/rand"
	"ziwei-server/config"
	"ziwei-server/models"
)

// GetRandomFortune returns a random fortune from the database
func GetRandomFortune() (*models.Fortune, error) {
	db := config.GetDB()

	var count int64
	if err := db.Model(&models.Fortune{}).Count(&count).Error; err != nil {
		return nil, fmt.Errorf("failed to count fortunes: %w", err)
	}

	if count == 0 {
		// Seed fortunes if none exist
		if err := SeedFortunes(); err != nil {
			return nil, fmt.Errorf("failed to seed fortunes: %w", err)
		}
		count = int64(len(models.GetDefaultFortunes()))
	}

	// Get random fortune using offset
	var fortune models.Fortune
	offset := rand.Intn(int(count))
	if err := db.Offset(offset).Limit(1).First(&fortune).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch random fortune: %w", err)
	}

	return &fortune, nil
}

// GetAllFortunes returns all fortunes from the database
func GetAllFortunes() ([]models.Fortune, error) {
	db := config.GetDB()

	var fortunes []models.Fortune
	if err := db.Find(&fortunes).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch fortunes: %w", err)
	}

	// Seed fortunes if none exist
	if len(fortunes) == 0 {
		if err := SeedFortunes(); err != nil {
			return nil, fmt.Errorf("failed to seed fortunes: %w", err)
		}
		if err := db.Find(&fortunes).Error; err != nil {
			return nil, fmt.Errorf("failed to fetch fortunes after seeding: %w", err)
		}
	}

	return fortunes, nil
}

// SeedFortunes seeds the database with default fortune messages
func SeedFortunes() error {
	db := config.GetDB()

	defaultFortunes := models.GetDefaultFortunes()

	for _, fortune := range defaultFortunes {
		if err := db.Create(&fortune).Error; err != nil {
			return fmt.Errorf("failed to seed fortune: %w", err)
		}
	}

	return nil
}
