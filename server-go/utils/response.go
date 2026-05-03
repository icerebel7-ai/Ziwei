package utils

import (
	"github.com/gin-gonic/gin"
)

// SuccessResponse sends a success response with data
func SuccessResponse(c *gin.Context, code int, data interface{}) {
	c.JSON(code, gin.H{
		"success": true,
		"data":    data,
	})
}

// SuccessResponseWithMessage sends a success response with a message and optional data
func SuccessResponseWithMessage(c *gin.Context, code int, message string, data interface{}) {
	response := gin.H{
		"success": true,
		"message": message,
	}

	if data != nil {
		response["data"] = data
	}

	c.JSON(code, response)
}

// ErrorResponse sends an error response with a message
func ErrorResponse(c *gin.Context, code int, message string) {
	c.JSON(code, gin.H{
		"success": false,
		"error":   message,
	})
}

// ErrorResponseWithDetails sends an error response with detailed information
func ErrorResponseWithDetails(c *gin.Context, code int, message string, details interface{}) {
	c.JSON(code, gin.H{
		"success": false,
		"error":   message,
		"details": details,
	})
}

// ValidationErrorResponse sends a validation error response
func ValidationErrorResponse(c *gin.Context, errors interface{}) {
	c.JSON(400, gin.H{
		"success": false,
		"error":   "Validation failed",
		"details": errors,
	})
}
