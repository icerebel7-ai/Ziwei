package middleware

import (
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
)

// AuthorizeRoles checks if the authenticated user has one of the required roles
func AuthorizeRoles(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		// Get user role from context (set by AuthMiddleware)
		userRole, exists := GetUserRole(c)
		if !exists {
			utils.ErrorResponse(c, 403, "User role not found. Please authenticate first.")
			c.Abort()
			return
		}

		// Check if user has one of the required roles
		hasRole := false
		for _, role := range roles {
			if userRole == role {
				hasRole = true
				break
			}
		}

		if !hasRole {
			utils.ErrorResponse(c, 403, "Access denied. Insufficient permissions.")
			c.Abort()
			return
		}

		// Continue to next handler
		c.Next()
	}
}

// RequireAdmin is a convenience function that requires admin role
func RequireAdmin() gin.HandlerFunc {
	return AuthorizeRoles("admin")
}

// RequireUser is a convenience function that requires user or admin role
func RequireUser() gin.HandlerFunc {
	return AuthorizeRoles("user", "admin")
}
