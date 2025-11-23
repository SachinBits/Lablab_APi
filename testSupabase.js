import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load .env variables
dotenv.config();

// Initialize Supabase
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function runTest() {
    console.log("Testing Supabase connection...");

    // Basic query to test connectivity
    const { data, error } = await supabase
        .from('sales_details')   // 👈 your table name
        .select('*')
        .limit(5);

    if (error) {
        console.error("❌ Error:", error);
    } else {
        console.log("✅ Success! Retrieved data:");
        console.log(data);
    }
}

runTest();
