package controllers

import (
	"ziwei-server/services"
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
)

// RegisterRequest represents the registration request body
type RegisterRequest struct {
	Username string `json:"username" binding:"required,min=3,max=50"`
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=6"`
}

// LoginRequest represents the login request body
type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

// ResetPasswordRequest represents the password reset request body
type ResetPasswordRequest struct {
	Email       string `json:"email" binding:"required,email"`
	NewPassword string `json:"new_password" binding:"required,min=6"`
}

// Register handles user registration
func Register(c *gin.Context) {
	var req RegisterRequest

	// Bind and validate request
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Register user
	user, token, err := services.Register(req.Username, req.Email, req.Password)
	if err != nil {
		utils.ErrorResponse(c, 400, err.Error())
		return
	}

	// Return success response
	utils.SuccessResponse(c, 201, gin.H{
		"user":  user,
		"token": token,
	})
}

// Login handles user authentication
func Login(c *gin.Context) {
	var req LoginRequest

	// Bind and validate request
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Authenticate user
	user, token, err := services.Login(req.Email, req.Password)
	if err != nil {
		utils.ErrorResponse(c, 401, err.Error())
		return
	}

	// Return success response
	utils.SuccessResponse(c, 200, gin.H{
		"user":  user,
		"token": token,
	})
}

// ResetPassword handles password reset requests
func ResetPassword(c *gin.Context) {
	var req ResetPasswordRequest

	// Bind and validate request
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Reset password
	err := services.ResetPassword(req.Email, req.NewPassword)
	if err != nil {
		utils.ErrorResponse(c, 400, err.Error())
		return
	}

	// Return success response
	utils.SuccessResponseWithMessage(c, 200, "Password reset successfully", nil)
}
