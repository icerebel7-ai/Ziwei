package middleware

import (
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
)

// ErrorHandler is a middleware that catches and handles errors
func ErrorHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Process request
		c.Next()

		// Check if there are any errors
		if len(c.Errors) > 0 {
			// Get the last error
			err := c.Errors.Last()

			// Log the error
			utils.LogError("Request error", map[string]interface{}{
				"error":  err.Error(),
				"path":   c.Request.URL.Path,
				"method": c.Request.Method,
			})

			// If response was not written, send error response
			if !c.Writer.Written() {
				utils.ErrorResponse(c, 500, "An internal server error occurred")
			}
		}
	}
}

// RecoveryHandler recovers from panics and returns a 500 error
func RecoveryHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				// Log the panic
				utils.LogError("Panic recovered", map[string]interface{}{
					"error":  err,
					"path":   c.Request.URL.Path,
					"method": c.Request.Method,
				})

				// Return error response
				utils.ErrorResponse(c, 500, "An unexpected error occurred")
				c.Abort()
			}
		}()

		c.Next()
	}
}
