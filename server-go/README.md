# Ziwei Server - Go Implementation

A modern REST API server built with Go, Gin framework, and GORM for managing cards, users, and fortunes.

## Features

- User authentication with JWT
- Role-based authorization (user, admin)
- Card management (CRUD operations)
- Fortune generation system
- Admin panel with analytics
- MySQL database with GORM
- Comprehensive logging
- RESTful API design

## Tech Stack

- **Go 1.21+**
- **Gin** - Web framework
- **GORM** - ORM
- **MySQL** - Database
- **JWT** - Authentication
- **bcrypt** - Password hashing
- **Logrus** - Logging

## Directory Structure

```
server-go/
├── config/          # Configuration and database setup
├── controllers/     # HTTP request handlers
├── middleware/      # Auth, authorization, error handling
├── models/          # Database models
├── routes/          # Route definitions
├── services/        # Business logic
├── utils/           # Helper utilities (JWT, logger, response)
├── logs/            # Log files
├── main.go          # Application entry point
├── go.mod           # Go module definition
└── .env.example     # Environment variables template
```

## Getting Started

### Prerequisites

- Go 1.21 or higher
- MySQL database
- Git

### Installation

1. **Clone the repository** (if not already done)
   ```bash
   cd server-go
   ```

2. **Install dependencies**
   ```bash
   go mod download
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```

4. **Configure your `.env` file**
   ```env
   DATABASE_URL=root:password@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   PORT=8080
   GIN_MODE=debug
   LOG_LEVEL=info
   ```

5. **Create MySQL database**
   ```sql
   CREATE DATABASE ziwei_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

6. **Run the server**
   ```bash
   go run main.go
   ```

   The server will start on `http://localhost:8080`

### Build for Production

```bash
go build -o ziwei-server main.go
./ziwei-server
```

## API Endpoints

### Authentication

| Method | Endpoint                | Description           | Auth Required |
|--------|-------------------------|-----------------------|---------------|
| POST   | `/api/auth/register`    | Register new user     | No            |
| POST   | `/api/auth/login`       | Login user            | No            |
| POST   | `/api/auth/reset-password` | Reset password     | No            |

### Cards

| Method | Endpoint            | Description         | Auth Required |
|--------|---------------------|---------------------|---------------|
| GET    | `/api/cards`        | Get all cards       | No            |
| GET    | `/api/cards/:id`    | Get card by ID      | No            |
| POST   | `/api/cards`        | Create new card     | Yes           |
| PUT    | `/api/cards/:id`    | Update card         | Yes           |
| DELETE | `/api/cards/:id`    | Delete card         | Yes           |

### Admin (Admin Role Required)

| Method | Endpoint                  | Description           | Auth Required |
|--------|---------------------------|-----------------------|---------------|
| GET    | `/api/admin/users`        | Get all users         | Yes (Admin)   |
| GET    | `/api/admin/users/:id`    | Get user by ID        | Yes (Admin)   |
| POST   | `/api/admin/users`        | Create user           | Yes (Admin)   |
| PUT    | `/api/admin/users/:id`    | Update user           | Yes (Admin)   |
| DELETE | `/api/admin/users/:id`    | Delete user           | Yes (Admin)   |
| GET    | `/api/admin/analytics`    | Get analytics data    | Yes (Admin)   |

### Fortunes

| Method | Endpoint                 | Description              | Auth Required |
|--------|--------------------------|--------------------------|---------------|
| GET    | `/api/fortune/random`    | Get random fortune       | No            |
| GET    | `/api/fortunes`          | Get all fortunes         | No            |

### Health Check

| Method | Endpoint   | Description      | Auth Required |
|--------|------------|------------------|---------------|
| GET    | `/health`  | Server status    | No            |

## Authentication

The API uses JWT (JSON Web Tokens) for authentication. To access protected endpoints:

1. Register or login to get a token
2. Include the token in the Authorization header:
   ```
   Authorization: Bearer <your-token>
   ```

## Example Requests

### Register a User

```bash
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe",
    "email": "john@example.com",
    "password": "password123"
  }'
```

### Login

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "password123"
  }'
```

### Create a Card (Authenticated)

```bash
curl -X POST http://localhost:8080/api/cards \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{
    "title": "The Magician",
    "description": "Manifestation and resourcefulness",
    "category": "Major Arcana"
  }'
```

## Database Migration

The application automatically migrates the database schema on startup using GORM's AutoMigrate feature. The following tables will be created:

- `users` - User accounts
- `cards` - Card data
- `fortunes` - Fortune messages

## Development

### Running Tests

```bash
go test ./...
```

### Code Formatting

```bash
go fmt ./...
```

### Linting

```bash
go vet ./...
```

## Environment Variables

| Variable      | Description                        | Default   | Required |
|---------------|------------------------------------|-----------|----------|
| DATABASE_URL  | MySQL connection string            | -         | Yes      |
| JWT_SECRET    | Secret key for JWT signing         | -         | Yes      |
| PORT          | Server port                        | 8080      | No       |
| GIN_MODE      | Gin mode (debug/release)           | debug     | No       |
| LOG_LEVEL     | Logging level (info/debug/error)   | info      | No       |

## Migration from TypeScript

This Go implementation is a complete rewrite of the original TypeScript/Express server with the following improvements:

- ✅ Better performance with Go's concurrency
- ✅ Type safety at compile time
- ✅ All previously incomplete features now implemented
- ✅ Improved error handling
- ✅ Better structured codebase
- ✅ Same API endpoints for frontend compatibility

## License

MIT

## Contributors

Converted from TypeScript to Go by Claude Code
