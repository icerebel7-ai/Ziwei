import { createClient as createSupabaseClient } from '@supabase/supabase-js';

const projectId = "tltblvklpoacqdhvzldi";
const publicAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsdGJsdmtscG9hY3FkaHZ6bGRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4NzExMjksImV4cCI6MjA3OTQ0NzEyOX0.l-sIhHdhvqbTr12lazREiS5njrjdc04NKxSVzxVzJYQ";

// Create a single instance of Supabase client
export const supabase = createSupabaseClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey
);
