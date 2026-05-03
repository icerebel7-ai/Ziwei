import { createClient } from '@supabase/supabase-js';
import { SupabaseClient } from '@supabase/supabase-js';

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL as string;
const supabaseKey = process.env.SUPABASE_KEY as string;
const supabase: SupabaseClient = createClient(supabaseUrl, supabaseKey);

// Function to fetch data from a specified table
export const fetchData = async (table: string) => {
    const { data, error } = await supabase.from(table).select('*');
    if (error) {
        throw new Error(`Error fetching data from ${table}: ${error.message}`);
    }
    return data;
};

// Function to insert data into a specified table
export const insertData = async (table: string, data: any) => {
    const { data: insertedData, error } = await supabase.from(table).insert(data);
    if (error) {
        throw new Error(`Error inserting data into ${table}: ${error.message}`);
    }
    return insertedData;
};

// Function to update data in a specified table
export const updateData = async (table: string, id: string, updates: any) => {
    const { data: updatedData, error } = await supabase.from(table).update(updates).eq('id', id);
    if (error) {
        throw new Error(`Error updating data in ${table}: ${error.message}`);
    }
    return updatedData;
};

// Function to delete data from a specified table
export const deleteData = async (table: string, id: string) => {
    const { data: deletedData, error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
        throw new Error(`Error deleting data from ${table}: ${error.message}`);
    }
    return deletedData;
};

// Function to sign up a user
export const signUpUser = async (email: string, password: string) => {
    const { user, error } = await supabase.auth.signUp({ email, password });
    if (error) {
        throw new Error(`Error signing up user: ${error.message}`);
    }
    return user;
};

// Function to sign in a user
export const signInUser = async (email: string, password: string) => {
    const { user, error } = await supabase.auth.signIn({ email, password });
    if (error) {
        throw new Error(`Error signing in user: ${error.message}`);
    }
    return user;
};

// Export the Supabase client for use in other services
export default supabase;