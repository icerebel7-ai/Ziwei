import { Request, Response } from 'express';
import { supabase } from '../services/supabaseService';

class AuthController {
    async register(req: Request, res: Response) {
        const { email, password } = req.body;

        const { user, error } = await supabase.auth.signUp({
            email,
            password,
        });

        if (error) {
            return res.status(400).json({ error: error.message });
        }

        return res.status(201).json({ user });
    }

    async login(req: Request, res: Response) {
        const { email, password } = req.body;

        const { user, error } = await supabase.auth.signIn({
            email,
            password,
        });

        if (error) {
            return res.status(401).json({ error: error.message });
        }

        return res.status(200).json({ user });
    }

    async logout(req: Request, res: Response) {
        const { error } = await supabase.auth.signOut();

        if (error) {
            return res.status(400).json({ error: error.message });
        }

        return res.status(200).json({ message: 'Logged out successfully' });
    }
}

export default new AuthController();