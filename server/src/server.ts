import express from 'express';
import { json, urlencoded } from 'body-parser';
import { authRoutes } from './routes/auth';
import { cardsRoutes } from './routes/cards';
import { adminRoutes } from './routes/admin';
import { errorHandler } from './middleware/errorHandler';
import { connectToDatabase } from './services/supabaseService';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(json());
app.use(urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/cards', cardsRoutes);
app.use('/api/admin', adminRoutes);

// Error handling middleware
app.use(errorHandler);

// Start server and connect to database
const startServer = async () => {
    try {
        await connectToDatabase();
        app.listen(PORT, () => {
            console.log(`Server is running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Failed to connect to the database:', error);
        process.exit(1);
    }
};

startServer();