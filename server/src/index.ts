import express from 'express';
import { createServer } from 'http';
import { connectToDatabase } from './services/supabaseService';
import { setupRoutes } from './routes';

const app = express();
const server = createServer(app);

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

connectToDatabase()
  .then(() => {
    setupRoutes(app);
    server.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Database connection failed:', error);
    process.exit(1);
  });