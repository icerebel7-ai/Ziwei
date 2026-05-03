package routes

import (
	"ziwei-server/controllers"
	"ziwei-server/middleware"

	"github.com/gin-gonic/gin"
)

// SetupRoutes configures all API routes
func SetupRoutes(router *gin.Engine) {
	// Health check endpoint
	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"status":  "ok",
			"message": "Server is running",
		})
	})

	// API v1 group
	api := router.Group("/api")
	{
		// Authentication routes (public)
		auth := api.Group("/auth")
		{
			auth.POST("/register", controllers.Register)
			auth.POST("/login", controllers.Login)
			auth.POST("/reset-password", controllers.ResetPassword)
		}

		// Cards routes
		cards := api.Group("/cards")
		{
			// Public routes
			cards.GET("", controllers.GetAllCards)
			cards.GET("/:id", controllers.GetCardByID)

			// Protected routes (require authentication)
			cards.POST("", middleware.AuthMiddleware(), controllers.CreateCard)
			cards.PUT("/:id", middleware.AuthMiddleware(), controllers.UpdateCard)
			cards.DELETE("/:id", middleware.AuthMiddleware(), controllers.DeleteCard)
		}

		// Admin routes (require authentication and admin role)
		admin := api.Group("/admin")
		admin.Use(middleware.AuthMiddleware(), middleware.AuthorizeRoles("admin"))
		{
			// User management
			admin.GET("/users", controllers.GetAllUsers)
			admin.GET("/users/:id", controllers.GetUserByID)
			admin.POST("/users", controllers.CreateUser)
			admin.PUT("/users/:id", controllers.UpdateUser)
			admin.DELETE("/users/:id", controllers.DeleteUser)

			// Analytics
			admin.GET("/analytics", controllers.GetAnalytics)
		}

		// Fortune routes (public)
		api.GET("/fortune/random", controllers.GetRandomFortune)
		api.GET("/fortunes", controllers.GetAllFortunes)
	}
}
