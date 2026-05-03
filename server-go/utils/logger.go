package utils

import (
	"os"

	"github.com/sirupsen/logrus"
)

var Log *logrus.Logger

// InitLogger initializes the logger
func InitLogger() {
	Log = logrus.New()

	// Set log format
	Log.SetFormatter(&logrus.JSONFormatter{
		TimestampFormat: "2006-01-02 15:04:05",
	})

	// Set log level
	level := os.Getenv("LOG_LEVEL")
	switch level {
	case "debug":
		Log.SetLevel(logrus.DebugLevel)
	case "info":
		Log.SetLevel(logrus.InfoLevel)
	case "warn":
		Log.SetLevel(logrus.WarnLevel)
	case "error":
		Log.SetLevel(logrus.ErrorLevel)
	default:
		Log.SetLevel(logrus.InfoLevel)
	}

	// Output to stdout
	Log.SetOutput(os.Stdout)

	// Also log to files
	logFile, err := os.OpenFile("logs/app.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err == nil {
		Log.SetOutput(logFile)
	}

	Log.Info("Logger initialized successfully")
}

// LogInfo logs an info message
func LogInfo(message string, fields ...map[string]interface{}) {
	if Log == nil {
		InitLogger()
	}
	if len(fields) > 0 {
		Log.WithFields(logrus.Fields(fields[0])).Info(message)
	} else {
		Log.Info(message)
	}
}

// LogError logs an error message
func LogError(message string, fields ...map[string]interface{}) {
	if Log == nil {
		InitLogger()
	}
	if len(fields) > 0 {
		Log.WithFields(logrus.Fields(fields[0])).Error(message)
	} else {
		Log.Error(message)
	}
}

// LogDebug logs a debug message
func LogDebug(message string, fields ...map[string]interface{}) {
	if Log == nil {
		InitLogger()
	}
	if len(fields) > 0 {
		Log.WithFields(logrus.Fields(fields[0])).Debug(message)
	} else {
		Log.Debug(message)
	}
}

// LogWarn logs a warning message
func LogWarn(message string, fields ...map[string]interface{}) {
	if Log == nil {
		InitLogger()
	}
	if len(fields) > 0 {
		Log.WithFields(logrus.Fields(fields[0])).Warn(message)
	} else {
		Log.Warn(message)
	}
}
