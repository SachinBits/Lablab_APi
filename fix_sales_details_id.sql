-- Fix sales_details table to auto-generate ID
-- Run this SQL in your Supabase SQL Editor

-- First, check if the table has an id column
-- If it doesn't have one, add it with auto-generation
-- If it has one but it's not auto-generating, fix it

-- Option 1: If id column doesn't exist, add it
ALTER TABLE sales_details 
ADD COLUMN IF NOT EXISTS id UUID PRIMARY KEY DEFAULT gen_random_uuid();

-- Option 2: If id column exists but is not auto-generating, set default
ALTER TABLE sales_details 
ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Make sure id is the primary key
-- ALTER TABLE sales_details ADD PRIMARY KEY (id);

-- Verify the change
SELECT column_name, column_default, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'sales_details' AND column_name = 'id';
