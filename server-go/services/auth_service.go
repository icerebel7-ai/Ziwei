package services

import (
	"errors"
	"fmt"
	"ziwei-server/config"
	"ziwei-server/models"
	"ziwei-server/utils"
)

// Register creates a new user account
func Register(username, email, password string) (*models.User, string, error) {
	db := config.GetDB()

	// Check if user already exists
	var existingUser models.User
	if err := db.Where("email = ?", email).First(&existingUser).Error; err == nil {
		return nil, "", fmt.Errorf("user with email %s already exists", email)
	}

	// Check if username already exists
	if err := db.Where("username = ?", username).First(&models.User{}).Error; err == nil {
		return nil, "", errors.New("username already taken")
	}

	// Create new user
	user := &models.User{
		Username:     username,
		Email:        email,
		PasswordHash: password, // Will be hashed by BeforeCreate hook
		Role:         "user",
	}

	// Save user to database
	if err := db.Create(user).Error; err != nil {
		return nil, "", fmt.Errorf("failed to create user: %w", err)
	}

	// Generate JWT token
	token, err := utils.GenerateToken(user.ID, user.Email, user.Role)
	if err != nil {
		return nil, "", fmt.Errorf("failed to generate token: %w", err)
	}

	return user, token, nil
}

// Login authenticates a user and returns a JWT token
func Login(email, password string) (*models.User, string, error) {
	db := config.GetDB()

	// Find user by email
	var user models.User
	result := db.Where("email = ?", email).First(&user)
	if result.Error != nil {
		return nil, "", fmt.Errorf("invalid credentials")
	}

	// Verify password
	if !user.CheckPassword(password) {
		return nil, "", errors.New("invalid email or password")
	}

	// Generate JWT token
	token, err := utils.GenerateToken(user.ID, user.Email, user.Role)
	if err != nil {
		return nil, "", fmt.Errorf("failed to generate token: %w", err)
	}

	return &user, token, nil
}

// ResetPassword resets a user's password
func ResetPassword(email, newPassword string) error {
	db := config.GetDB()

	var user models.User
	if err := db.Where("email = ?", email).First(&user).Error; err != nil {
		return fmt.Errorf("user not found")
	}

	// Set new password (will be hashed automatically)
	if err := user.SetPassword(newPassword); err != nil {
		return fmt.Errorf("failed to hash password: %w", err)
	}

	// Update user in database
	if err := db.Save(&user).Error; err != nil {
		return fmt.Errorf("failed to update password: %w", err)
	}

	// TODO: Send password reset confirmation email
	utils.LogInfo("Password reset for user", map[string]interface{}{
		"email": user.Email,
	})

	return nil
}
