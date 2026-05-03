package controllers

import (
	"strconv"
	"ziwei-server/models"
	"ziwei-server/services"
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
)

// GetAllUsers retrieves all users (admin only)
func GetAllUsers(c *gin.Context) {
	users, err := services.GetAllUsers()
	if err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, users)
}

// GetUserByID retrieves a single user by ID (admin only)
func GetUserByID(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid user ID")
		return
	}

	user, err := services.GetUserByID(uint(id))
	if err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, user)
}

// CreateUser creates a new user (admin only)
func CreateUser(c *gin.Context) {
	var user models.User

	// Bind and validate request
	if err := c.ShouldBindJSON(&user); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Create user
	if err := services.CreateUser(&user); err != nil {
		utils.ErrorResponse(c, 400, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 201, "User created successfully", user)
}

// UpdateUser updates an existing user (admin only)
func UpdateUser(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid user ID")
		return
	}

	// Bind updates
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Update user
	user, err := services.UpdateUser(uint(id), updates)
	if err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 200, "User updated successfully", user)
}

// DeleteUser deletes a user by ID (admin only)
func DeleteUser(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid user ID")
		return
	}

	// Delete user
	if err := services.DeleteUser(uint(id)); err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 200, "User deleted successfully", nil)
}

// GetAnalytics returns analytics data (admin only)
func GetAnalytics(c *gin.Context) {
	analytics, err := services.GetAnalytics()
	if err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, analytics)
}
