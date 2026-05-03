package controllers

import (
	"strconv"
	"ziwei-server/models"
	"ziwei-server/services"
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
)

// GetAllCards retrieves all cards
func GetAllCards(c *gin.Context) {
	cards, err := services.GetAllCards()
	if err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, cards)
}

// GetCardByID retrieves a single card by ID
func GetCardByID(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid card ID")
		return
	}

	card, err := services.GetCardByID(uint(id))
	if err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, card)
}

// CreateCard creates a new card
func CreateCard(c *gin.Context) {
	var card models.Card

	// Bind and validate request
	if err := c.ShouldBindJSON(&card); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Create card
	if err := services.CreateCard(&card); err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 201, "Card created successfully", card)
}

// UpdateCard updates an existing card
func UpdateCard(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid card ID")
		return
	}

	// Bind updates
	var updates map[string]interface{}
	if err := c.ShouldBindJSON(&updates); err != nil {
		utils.ValidationErrorResponse(c, err.Error())
		return
	}

	// Update card
	card, err := services.UpdateCard(uint(id), updates)
	if err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 200, "Card updated successfully", card)
}

// DeleteCard deletes a card by ID
func DeleteCard(c *gin.Context) {
	// Parse ID from URL params
	idParam := c.Param("id")
	id, err := strconv.ParseUint(idParam, 10, 32)
	if err != nil {
		utils.ErrorResponse(c, 400, "Invalid card ID")
		return
	}

	// Delete card
	if err := services.DeleteCard(uint(id)); err != nil {
		utils.ErrorResponse(c, 404, err.Error())
		return
	}

	utils.SuccessResponseWithMessage(c, 200, "Card deleted successfully", nil)
}

// GetRandomFortune returns a random fortune
func GetRandomFortune(c *gin.Context) {
	fortune, err := services.GetRandomFortune()
	if err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, fortune)
}

// GetAllFortunes returns all fortunes
func GetAllFortunes(c *gin.Context) {
	fortunes, err := services.GetAllFortunes()
	if err != nil {
		utils.ErrorResponse(c, 500, err.Error())
		return
	}

	utils.SuccessResponse(c, 200, fortunes)
}
