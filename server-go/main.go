package main

import (
	"log"
	"ziwei-server/config"
	"ziwei-server/middleware"
	"ziwei-server/models"
	"ziwei-server/routes"
	"ziwei-server/utils"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

func main() {
	// Load .env file (ignore error if file doesn't exist)
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	// Load configuration
	cfg := config.LoadConfig()

	// Initialize logger
	utils.InitLogger()
	utils.LogInfo("Starting Ziwei Server...")

	// Connect to database
	if err := config.ConnectDatabase(); err != nil {
		utils.LogError("Failed to connect to database: " + err.Error())
		log.Fatal("Failed to connect to database:", err)
	}

	// Auto-migrate database models
	if err := config.AutoMigrate(
		&models.User{},
		&models.Card{},
		&models.Fortune{},
	); err != nil {
		utils.LogError("Failed to migrate database: " + err.Error())
		log.Fatal("Failed to migrate database:", err)
	}

	// Set Gin mode
	gin.SetMode(cfg.GinMode)

	// Create Gin router
	router := gin.New()

	// Global middleware
	router.Use(gin.Logger())
	router.Use(gin.Recovery())
	router.Use(middleware.ErrorHandler())
	router.Use(middleware.RecoveryHandler())

	// CORS middleware (allow all origins for development)
	router.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, accept, origin, Cache-Control, X-Requested-With")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT, DELETE, PATCH")

		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}

		c.Next()
	})

	// Setup routes
	routes.SetupRoutes(router)

	// Start server
	port := cfg.Port
	if port == "" {
		port = "8080"
	}

	addr := ":" + port
	utils.LogInfo("Server starting on http://localhost:" + port)
	log.Printf("Server is running on http://localhost:%s", port)
	log.Println("Press Ctrl+C to stop")

	// Run server
	if err := router.Run(addr); err != nil {
		utils.LogError("Failed to start server: " + err.Error())
		log.Fatal("Failed to start server:", err)
	}
}
