package services

import (
	"fmt"
	"time"
	"ziwei-server/config"
	"ziwei-server/models"
)

// GetAllUsers fetches all users from the database
func GetAllUsers() ([]models.User, error) {
	db := config.GetDB()

	var users []models.User
	if err := db.Find(&users).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch users: %w", err)
	}

	return users, nil
}

// GetUserByID fetches a single user by ID
func GetUserByID(id uint) (*models.User, error) {
	db := config.GetDB()

	var user models.User
	if err := db.First(&user, id).Error; err != nil {
		return nil, fmt.Errorf("user not found")
	}

	return &user, nil
}

// CreateUser creates a new user (admin function)
func CreateUser(user *models.User) error {
	db := config.GetDB()

	// Check if user already exists
	var existingUser models.User
	if err := db.Where("email = ?", user.Email).First(&existingUser).Error; err == nil {
		return fmt.Errorf("user with email %s already exists", user.Email)
	}

	// Check if username already exists
	if err := db.Where("username = ?", user.Username).First(&models.User{}).Error; err == nil {
		return fmt.Errorf("username already taken")
	}

	// Create user
	if err := db.Create(user).Error; err != nil {
		return fmt.Errorf("failed to create user: %w", err)
	}

	return nil
}

// UpdateUser updates an existing user by ID
func UpdateUser(id uint, updates map[string]interface{}) (*models.User, error) {
	db := config.GetDB()

	var user models.User
	if err := db.First(&user, id).Error; err != nil {
		return nil, fmt.Errorf("user not found")
	}

	// If password is being updated, hash it first
	if password, ok := updates["password"].(string); ok {
		if err := user.SetPassword(password); err != nil {
			return nil, fmt.Errorf("failed to hash password: %w", err)
		}
		// Remove password from updates and use PasswordHash instead
		delete(updates, "password")
		updates["password_hash"] = user.PasswordHash
	}

	// Update fields
	if err := db.Model(&user).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("failed to update user: %w", err)
	}

	// Fetch updated user
	if err := db.First(&user, id).Error; err != nil {
		return nil, fmt.Errorf("failed to fetch updated user: %w", err)
	}

	return &user, nil
}

// DeleteUser deletes a user by ID
func DeleteUser(id uint) error {
	db := config.GetDB()

	var user models.User
	if err := db.First(&user, id).Error; err != nil {
		return fmt.Errorf("user not found")
	}

	if err := db.Delete(&user).Error; err != nil {
		return fmt.Errorf("failed to delete user: %w", err)
	}

	return nil
}

// GetAnalytics returns analytics data about users and cards
func GetAnalytics() (map[string]interface{}, error) {
	db := config.GetDB()

	// Count total users
	var totalUsers int64
	if err := db.Model(&models.User{}).Count(&totalUsers).Error; err != nil {
		return nil, fmt.Errorf("failed to count users: %w", err)
	}

	// Count total cards
	var totalCards int64
	if err := db.Model(&models.Card{}).Count(&totalCards).Error; err != nil {
		return nil, fmt.Errorf("failed to count cards: %w", err)
	}

	// Count new users in last 30 days
	thirtyDaysAgo := time.Now().AddDate(0, 0, -30)
	var newUsers int64
	if err := db.Model(&models.User{}).Where("created_at >= ?", thirtyDaysAgo).Count(&newUsers).Error; err != nil {
		return nil, fmt.Errorf("failed to count new users: %w", err)
	}

	// Count admin users
	var adminUsers int64
	if err := db.Model(&models.User{}).Where("role = ?", "admin").Count(&adminUsers).Error; err != nil {
		return nil, fmt.Errorf("failed to count admin users: %w", err)
	}

	analytics := map[string]interface{}{
		"total_users":         totalUsers,
		"total_cards":         totalCards,
		"new_users_30_days":   newUsers,
		"admin_users":         adminUsers,
		"generated_at":        time.Now(),
	}

	return analytics, nil
}
