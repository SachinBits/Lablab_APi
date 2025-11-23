-- Create saved_reports table in Supabase
-- Run this SQL in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS saved_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_name VARCHAR(255) NOT NULL UNIQUE,
    date_range VARCHAR(100),
    start_date DATE,
    end_date DATE,
    report_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_saved_reports_report_name ON saved_reports(report_name);
CREATE INDEX IF NOT EXISTS idx_saved_reports_updated_at ON saved_reports(updated_at DESC);

-- Add comment
COMMENT ON TABLE saved_reports IS 'Stores generated sales reports for later retrieval';
