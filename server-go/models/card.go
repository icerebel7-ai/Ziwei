package models

import (
	"time"
)

// Card represents a tarot or fortune card in the system
type Card struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Title       string    `gorm:"not null" json:"title" binding:"required,min=1,max=200"`
	Description string    `json:"description" binding:"max=1000"`
	ImageURL    string    `json:"image_url" binding:"omitempty,url"`
	Category    string    `json:"category" binding:"max=50"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TableName specifies the table name for the Card model
func (Card) TableName() string {
	return "cards"
}
