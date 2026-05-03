package models

import (
	"time"
)

// Fortune represents a fortune message
type Fortune struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Message   string    `gorm:"not null" json:"message" binding:"required,min=1,max=500"`
	Category  string    `json:"category" binding:"max=50"`
	CreatedAt time.Time `json:"created_at"`
}

// TableName specifies the table name for the Fortune model
func (Fortune) TableName() string {
	return "fortunes"
}

// GetDefaultFortunes returns a set of default fortune messages for seeding
func GetDefaultFortunes() []Fortune {
	return []Fortune{
		{Message: "You will have a great day!", Category: "general"},
		{Message: "Success is on the horizon.", Category: "career"},
		{Message: "A surprise is waiting for you.", Category: "life"},
		{Message: "You will find what you seek.", Category: "wisdom"},
		{Message: "Happiness is coming your way.", Category: "joy"},
		{Message: "Good fortune follows you everywhere.", Category: "luck"},
		{Message: "Your hard work will soon pay off.", Category: "career"},
		{Message: "Love and prosperity are in your future.", Category: "love"},
		{Message: "Trust your intuition today.", Category: "wisdom"},
		{Message: "A new opportunity will present itself.", Category: "general"},
	}
}
