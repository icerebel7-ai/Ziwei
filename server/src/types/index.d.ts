// src/types/index.d.ts

// Type definitions and interfaces used throughout the application

export interface User {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Card {
    id: string;
    title: string;
    description: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Fortune {
    id: string;
    message: string;
    createdAt: Date;
}

export interface AuthResponse {
    user: User;
    token: string;
}

export interface ErrorResponse {
    status: number;
    message: string;
}