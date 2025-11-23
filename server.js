// server.js - Sales Analysis API with Supabase
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Supabase Configuration
const supabaseUrl = 'https://nfarzgdbwvogyjjavfow.supabase.co';
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Health check endpoint
app.get('/api/health', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('count')
            .limit(1);

        if (error) throw error;

        res.json({
            status: 'healthy',
            message: 'Supabase connected successfully',
            database: 'sales_details table accessible'
        });
    } catch (error) {
        res.status(500).json({
            status: 'unhealthy',
            error: error.message
        });
    }
});

// Main endpoint: Generate sales report
app.post('/api/sales/generate-report', async (req, res) => {
    try {
        const { query, startDate, endDate } = req.body;

        // Build query with date filters
        let supabaseQuery = supabase
            .from('sales_details')
            .select('*, invoice_details(amount)'); // Join invoice_details to get amount

        // Apply date filters if provided
        if (startDate) {
            supabaseQuery = supabaseQuery.gte('requested_date', startDate);
        }
        if (endDate) {
            supabaseQuery = supabaseQuery.lte('requested_date', endDate);
        }

        const { data: salesData, error } = await supabaseQuery
            .order('requested_date', { ascending: false });

        if (error) throw error;

        // Add date range info to response
        const dateRangeText = startDate && endDate
            ? `From ${startDate} to ${endDate}`
            : 'All time';

        // Calculate summary metrics
        const totalOrders = salesData.length;
        const deliveredOrders = salesData.filter(s => s.delivered === true).length;
        const pendingOrders = totalOrders - deliveredOrders;
        const totalQuantity = salesData.reduce((sum, s) => sum + (s.quantity || 0), 0);
        const deliveryRate = totalOrders > 0 ? ((deliveredOrders / totalOrders) * 100).toFixed(1) : 0;

        // Calculate Revenue
        let totalRevenue = 0;
        salesData.forEach(sale => {
            if (sale.invoice_details && sale.invoice_details.length > 0) {
                // Assuming one invoice per sale for now, or sum them up
                sale.invoice_details.forEach(inv => {
                    totalRevenue += inv.amount || 0;
                });
            }
        });

        // Sales by product
        const productSales = {};
        salesData.forEach(sale => {
            if (sale.product) {
                if (!productSales[sale.product]) {
                    productSales[sale.product] = { quantity: 0, orders: 0, revenue: 0 };
                }
                productSales[sale.product].quantity += sale.quantity || 0;
                productSales[sale.product].orders += 1;

                // Add revenue for this product
                if (sale.invoice_details && sale.invoice_details.length > 0) {
                    sale.invoice_details.forEach(inv => {
                        productSales[sale.product].revenue += inv.amount || 0;
                    });
                }
            }
        });

        const productChartData = Object.entries(productSales)
            .map(([name, data]) => ({
                name,
                value: data.quantity,
                orders: data.orders,
                revenue: data.revenue
            }))
            .sort((a, b) => b.value - a.value);

        // Calculate percentages for pie chart
        const totalProductQty = productChartData.reduce((sum, p) => sum + p.value, 0);
        const productPieData = productChartData.map(p => ({
            ...p,
            value: totalProductQty > 0 ? Math.round((p.value / totalProductQty) * 100) : 0
        }));

        // Sales by customer
        const customerSales = {};
        salesData.forEach(sale => {
            if (sale.customer) {
                if (!customerSales[sale.customer]) {
                    customerSales[sale.customer] = { quantity: 0, orders: 0, revenue: 0 };
                }
                customerSales[sale.customer].quantity += sale.quantity || 0;
                customerSales[sale.customer].orders += 1;
                // Add revenue for this customer
                if (sale.invoice_details && sale.invoice_details.length > 0) {
                    sale.invoice_details.forEach(inv => {
                        customerSales[sale.customer].revenue += inv.amount || 0;
                    });
                }
            }
        });

        const customerChartData = Object.entries(customerSales)
            .map(([name, data]) => ({
                name,
                quantity: data.quantity,
                orders: data.orders,
                revenue: data.revenue
            }))
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 10); // Top 10 customers

        // Delivery status breakdown
        const deliveryStatusData = [
            { name: 'Delivered', value: deliveredOrders, percentage: totalOrders > 0 ? Math.round((deliveredOrders / totalOrders) * 100) : 0 },
            { name: 'Pending', value: pendingOrders, percentage: totalOrders > 0 ? Math.round((pendingOrders / totalOrders) * 100) : 0 }
        ];

        // Monthly trend (if we have date data)
        const monthlyData = {};
        salesData.forEach(sale => {
            if (sale.requested_date) {
                const date = new Date(sale.requested_date);
                const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                const monthName = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

                if (!monthlyData[monthKey]) {
                    monthlyData[monthKey] = {
                        month: monthName,
                        orders: 0,
                        quantity: 0,
                        delivered: 0,
                        revenue: 0
                    };
                }
                monthlyData[monthKey].orders += 1;
                monthlyData[monthKey].quantity += sale.quantity || 0;
                if (sale.delivered) monthlyData[monthKey].delivered += 1;

                if (sale.invoice_details && sale.invoice_details.length > 0) {
                    sale.invoice_details.forEach(inv => {
                        monthlyData[monthKey].revenue += inv.amount || 0;
                    });
                }
            }
        });

        const monthlyChartData = Object.values(monthlyData)
            .sort((a, b) => a.month.localeCompare(b.month))
            .slice(-6); // Last 6 months

        // Top customer and product
        const topCustomer = customerChartData[0]?.name || 'N/A';
        const topProduct = productChartData[0]?.name || 'N/A';

        // Build clean data response - let frontend handle visualization
        const reportData = {
            type: 'sales_report',
            dateRange: dateRangeText,
            generatedAt: new Date().toISOString(),

            // Summary metrics
            summary: {
                totalOrders,
                totalQuantity,
                deliveryRate: parseFloat(deliveryRate),
                deliveredOrders,
                pendingOrders,
                topCustomer,
                topProduct,
                uniqueProducts: Object.keys(productSales).length,
                uniqueCustomers: Object.keys(customerSales).length,
                averageOrderSize: totalOrders > 0 ? parseFloat((totalQuantity / totalOrders).toFixed(2)) : 0,
                totalRevenue: totalRevenue // Added Revenue
            },

            // Raw data for charts - frontend decides visualization
            data: {
                // Monthly trend data
                monthlyTrend: monthlyChartData,

                // Top customers (top 10)
                topCustomers: customerChartData,

                // Top products (top 10)
                topProducts: productChartData.slice(0, 10).map(p => ({
                    name: p.name,
                    quantity: p.value,
                    orders: p.orders,
                    revenue: p.revenue
                })),

                // All products with percentages
                productDistribution: productPieData,

                // Delivery status
                deliveryStatus: deliveryStatusData,

                // Product sales breakdown
                productSales: Object.entries(productSales).map(([name, data]) => ({
                    product: name,
                    quantity: data.quantity,
                    orders: data.orders,
                    revenue: data.revenue
                })),

                // Customer sales breakdown
                customerSales: Object.entries(customerSales).map(([name, data]) => ({
                    customer: name,
                    quantity: data.quantity,
                    orders: data.orders,
                    revenue: data.revenue
                })).sort((a, b) => b.quantity - a.quantity)
            }
        };

        res.json(reportData);

    } catch (error) {
        console.error('Error generating report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get all sales data (for debugging)
app.get('/api/sales/all', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('*')
            .order('requested_date', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            count: data.length,
            data: data
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get sales by product
app.get('/api/sales/by-product', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('product, quantity, delivered');

        if (error) throw error;

        const productStats = {};
        data.forEach(sale => {
            if (!productStats[sale.product]) {
                productStats[sale.product] = {
                    name: sale.product,
                    totalQuantity: 0,
                    totalOrders: 0,
                    delivered: 0
                };
            }
            productStats[sale.product].totalQuantity += sale.quantity || 0;
            productStats[sale.product].totalOrders += 1;
            if (sale.delivered) productStats[sale.product].delivered += 1;
        });

        res.json({
            success: true,
            data: Object.values(productStats)
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get sales by customer
app.get('/api/sales/by-customer', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('customer, quantity, delivered');

        if (error) throw error;

        const customerStats = {};
        data.forEach(sale => {
            if (!customerStats[sale.customer]) {
                customerStats[sale.customer] = {
                    name: sale.customer,
                    totalQuantity: 0,
                    totalOrders: 0,
                    delivered: 0
                };
            }
            customerStats[sale.customer].totalQuantity += sale.quantity || 0;
            customerStats[sale.customer].totalOrders += 1;
            if (sale.delivered) customerStats[sale.customer].delivered += 1;
        });

        res.json({
            success: true,
            data: Object.values(customerStats)
                .sort((a, b) => b.totalQuantity - a.totalQuantity)
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get delivery status summary
app.get('/api/sales/delivery-status', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('delivered');

        if (error) throw error;

        const delivered = data.filter(s => s.delivered === true).length;
        const pending = data.length - delivered;

        res.json({
            success: true,
            data: {
                total: data.length,
                delivered: delivered,
                pending: pending,
                deliveryRate: ((delivered / data.length) * 100).toFixed(1) + '%'
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// FULFILLMENT & REVENUE ENDPOINTS
// ============================================================

// Get pending orders (Invoice not generated)
app.get('/api/fulfillment/pending', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales_details')
            .select('*')
            .eq('INVOICE_GENERATED', false) // Note: Case sensitive column name from user request
            .order('requested_date', { ascending: true });

        if (error) throw error;

        res.json({
            success: true,
            count: data.length,
            data: data
        });
    } catch (error) {
        console.error('Error fetching pending orders:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Process fulfillment (Generate Invoice)
app.post('/api/fulfillment/process', async (req, res) => {
    try {
        const { salesId, amount } = req.body;

        if (!salesId || amount === undefined) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: salesId, amount'
            });
        }

        // 1. Update sales_details to mark invoice as generated
        const { error: updateError } = await supabase
            .from('sales_details')
            .update({ "INVOICE_GENERATED": true })
            .eq('id', salesId);

        if (updateError) throw updateError;

        // 2. Insert into invoice_details
        const { data: invoiceData, error: insertError } = await supabase
            .from('invoice_details')
            .insert([{
                sales_id: salesId,
                amount: parseFloat(amount),
                payment_status: false // Default to unpaid
            }])
            .select();

        if (insertError) throw insertError;

        // TODO: In a real app, you might trigger an SMS/Email here using the mobile_number

        res.json({
            success: true,
            message: 'Invoice generated successfully',
            data: invoiceData[0]
        });
    } catch (error) {
        console.error('Error processing fulfillment:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// NEW ENDPOINTS FOR ORDER MANAGEMENT SYSTEM
// ============================================================

// Create new order
app.post('/api/orders/create', async (req, res) => {
    try {
        const { customer, product, quantity, requestedDate, tentativeDeliveryDate, mobileNumber } = req.body;

        // Validation
        if (!customer || !product || !quantity) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: customer, product, quantity, number'
            });
        }

        // Insert into sales_details table
        const { data, error } = await supabase
            .from('sales_details')
            .insert([{
                customer: customer,
                product: product,
                quantity: parseInt(quantity),
                requested_date: requestedDate || new Date().toISOString().split('T')[0],
                tentative_delivery_date: tentativeDeliveryDate || null,
                delivered: false,  // Default to false for new orders,
                mobile_number: mobileNumber
            }])
            .select();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Order created successfully',
            data: data[0]
        });
    } catch (error) {
        console.error('Error creating order:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get this week's report
app.get('/api/sales/this-week', async (req, res) => {
    try {
        // Calculate this week's Monday and Sunday
        const now = new Date();
        const dayOfWeek = now.getDay();
        const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

        const monday = new Date(now);
        monday.setDate(now.getDate() + diffToMonday);
        monday.setHours(0, 0, 0, 0);

        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);

        const startDate = monday.toISOString().split('T')[0];
        const endDate = sunday.toISOString().split('T')[0];

        // Use existing generate-report logic
        const { data: salesData, error } = await supabase
            .from('sales_details')
            .select('*')
            .gte('requested_date', startDate)
            .lte('requested_date', endDate)
            .order('requested_date', { ascending: false });

        if (error) throw error;

        // Calculate summary metrics (simplified version)
        const totalOrders = salesData.length;
        const deliveredOrders = salesData.filter(s => s.delivered === true).length;
        const totalQuantity = salesData.reduce((sum, s) => sum + (s.quantity || 0), 0);
        const deliveryRate = totalOrders > 0 ? ((deliveredOrders / totalOrders) * 100).toFixed(1) : 0;

        res.json({
            type: 'sales_report',
            dateRange: `This Week (${startDate} to ${endDate})`,
            generatedAt: new Date().toISOString(),
            summary: {
                totalOrders,
                totalQuantity,
                deliveryRate: parseFloat(deliveryRate),
                deliveredOrders,
                pendingOrders: totalOrders - deliveredOrders
            },
            recordCount: salesData.length
        });
    } catch (error) {
        console.error('Error generating this week report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Save report
app.post('/api/reports/save', async (req, res) => {
    try {
        const { reportName, dateRange, startDate, endDate, reportData } = req.body;

        if (!reportName || !reportData) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: reportName, reportData'
            });
        }

        // Check if saved_reports table exists, if not create it
        const { data: existingReport, error: checkError } = await supabase
            .from('saved_reports')
            .select('id')
            .eq('report_name', reportName)
            .single();

        let result;
        if (existingReport) {
            // Update existing report
            const { data, error } = await supabase
                .from('saved_reports')
                .update({
                    date_range: dateRange,
                    start_date: startDate,
                    end_date: endDate,
                    report_data: reportData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', existingReport.id)
                .select();

            if (error) throw error;
            result = data[0];
        } else {
            // Insert new report
            const { data, error } = await supabase
                .from('saved_reports')
                .insert([{
                    report_name: reportName,
                    date_range: dateRange,
                    start_date: startDate,
                    end_date: endDate,
                    report_data: reportData
                }])
                .select();

            if (error) throw error;
            result = data[0];
        }

        res.json({
            success: true,
            message: existingReport ? 'Report updated successfully' : 'Report saved successfully',
            data: result
        });
    } catch (error) {
        console.error('Error saving report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get all saved reports
app.get('/api/reports', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('saved_reports')
            .select('id, report_name, date_range, start_date, end_date, created_at, updated_at')
            .order('updated_at', { ascending: false });

        if (error) throw error;

        res.json({
            success: true,
            count: data.length,
            data: data
        });
    } catch (error) {
        console.error('Error fetching reports:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get specific saved report
app.get('/api/reports/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('saved_reports')
            .select('*')
            .eq('id', id)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Report not found'
            });
        }

        res.json({
            success: true,
            data: data
        });
    } catch (error) {
        console.error('Error fetching report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Delete saved report
app.delete('/api/reports/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const { error } = await supabase
            .from('saved_reports')
            .delete()
            .eq('id', id);

        if (error) throw error;

        res.json({
            success: true,
            message: 'Report deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Webhook for sales agent to push reports
app.post('/api/webhook/agent-report', async (req, res) => {
    try {
        const { reportData, dateRange, startDate, endDate } = req.body;

        if (!reportData) {
            return res.status(400).json({
                success: false,
                error: 'Missing reportData'
            });
        }

        // Save agent-generated report
        const reportName = `Agent Report ${new Date().toISOString().split('T')[0]} ${new Date().toLocaleTimeString()}`;

        const { data, error } = await supabase
            .from('saved_reports')
            .insert([{
                report_name: reportName,
                date_range: dateRange || 'Agent Generated',
                start_date: startDate || null,
                end_date: endDate || null,
                report_data: reportData
            }])
            .select();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Agent report received and saved',
            reportId: data[0].id,
            reportName: reportName
        });
    } catch (error) {
        console.error('Error processing agent report:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// OpenAPI specification
app.get('/api/openapi.json', (req, res) => {
    const spec = {
        openapi: '3.0.0',
        info: {
            title: 'Sales Analysis API',
            version: '2.0.0',
            description: 'API for analyzing sales data with date filtering and comprehensive reporting. Returns structured JSON data for charts and analytics.'
        },
        servers: [
            {
                url: process.env.RENDER_EXTERNAL_URL || 'https://sales-analysis-api.onrender.com',
                description: 'Production server (Render.com)'
            },
            {
                url: `http://localhost:${PORT}`,
                description: 'Local development server'
            }
        ],
        paths: {
            '/api/sales/generate-report': {
                post: {
                    summary: 'Generate comprehensive sales report',
                    description: 'Analyzes sales data and returns summary metrics with chart data. Supports date filtering.',
                    operationId: 'generateSalesReport',
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        query: {
                                            type: 'string',
                                            description: 'Natural language query describing the report request',
                                            example: 'Show sales for January 2025'
                                        },
                                        startDate: {
                                            type: 'string',
                                            format: 'date',
                                            description: 'Start date for filtering (YYYY-MM-DD format). Optional.',
                                            example: '2025-01-01'
                                        },
                                        endDate: {
                                            type: 'string',
                                            format: 'date',
                                            description: 'End date for filtering (YYYY-MM-DD format). Optional.',
                                            example: '2025-01-31'
                                        }
                                    },
                                    required: ['query']
                                },
                                examples: {
                                    withDates: {
                                        summary: 'Report with date range',
                                        value: {
                                            query: 'Show sales for January 2025',
                                            startDate: '2025-01-01',
                                            endDate: '2025-01-31'
                                        }
                                    },
                                    withoutDates: {
                                        summary: 'Report for all time',
                                        value: {
                                            query: 'Show all sales data'
                                        }
                                    }
                                }
                            }
                        }
                    },
                    responses: {
                        '200': {
                            description: 'Sales report generated successfully',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: {
                                            type: {
                                                type: 'string',
                                                example: 'sales_report',
                                                description: 'Report type identifier'
                                            },
                                            dateRange: {
                                                type: 'string',
                                                example: 'From 2025-01-01 to 2025-01-31',
                                                description: 'Date range of the report'
                                            },
                                            generatedAt: {
                                                type: 'string',
                                                format: 'date-time',
                                                description: 'Timestamp when report was generated'
                                            },
                                            summary: {
                                                type: 'object',
                                                description: 'Summary metrics',
                                                properties: {
                                                    totalOrders: {
                                                        type: 'integer',
                                                        example: 30,
                                                        description: 'Total number of orders'
                                                    },
                                                    totalQuantity: {
                                                        type: 'integer',
                                                        example: 868,
                                                        description: 'Total quantity of items'
                                                    },
                                                    deliveryRate: {
                                                        type: 'number',
                                                        example: 51.6,
                                                        description: 'Delivery success rate percentage'
                                                    },
                                                    deliveredOrders: {
                                                        type: 'integer',
                                                        example: 16,
                                                        description: 'Number of delivered orders'
                                                    },
                                                    pendingOrders: {
                                                        type: 'integer',
                                                        example: 15,
                                                        description: 'Number of pending orders'
                                                    },
                                                    topCustomer: {
                                                        type: 'string',
                                                        example: 'StorageHub',
                                                        description: 'Customer with highest order quantity'
                                                    },
                                                    topProduct: {
                                                        type: 'string',
                                                        example: 'Flash Drive',
                                                        description: 'Product with highest sales'
                                                    },
                                                    uniqueProducts: {
                                                        type: 'integer',
                                                        example: 25,
                                                        description: 'Number of unique products sold'
                                                    },
                                                    uniqueCustomers: {
                                                        type: 'integer',
                                                        example: 30,
                                                        description: 'Number of unique customers'
                                                    },
                                                    averageOrderSize: {
                                                        type: 'number',
                                                        example: 28.93,
                                                        description: 'Average quantity per order'
                                                    }
                                                }
                                            },
                                            data: {
                                                type: 'object',
                                                description: 'Detailed data for charts',
                                                properties: {
                                                    monthlyTrend: {
                                                        type: 'array',
                                                        description: 'Monthly sales trend data',
                                                        items: {
                                                            type: 'object',
                                                            properties: {
                                                                month: { type: 'string', example: 'Jan 2025' },
                                                                orders: { type: 'integer', example: 30 },
                                                                quantity: { type: 'integer', example: 868 },
                                                                delivered: { type: 'integer', example: 16 }
                                                            }
                                                        }
                                                    },
                                                    topCustomers: {
                                                        type: 'array',
                                                        description: 'Top customers by quantity',
                                                        items: {
                                                            type: 'object',
                                                            properties: {
                                                                name: { type: 'string', example: 'StorageHub' },
                                                                quantity: { type: 'integer', example: 200 },
                                                                orders: { type: 'integer', example: 1 }
                                                            }
                                                        }
                                                    },
                                                    topProducts: {
                                                        type: 'array',
                                                        description: 'Top products by quantity',
                                                        items: {
                                                            type: 'object',
                                                            properties: {
                                                                name: { type: 'string', example: 'Flash Drive' },
                                                                quantity: { type: 'integer', example: 200 },
                                                                orders: { type: 'integer', example: 1 }
                                                            }
                                                        }
                                                    },
                                                    deliveryStatus: {
                                                        type: 'array',
                                                        description: 'Delivery status distribution',
                                                        items: {
                                                            type: 'object',
                                                            properties: {
                                                                name: { type: 'string', example: 'Delivered' },
                                                                value: { type: 'integer', example: 16 },
                                                                percentage: { type: 'number', example: 51.6 }
                                                            }
                                                        }
                                                    },
                                                    productDistribution: {
                                                        type: 'array',
                                                        description: 'Product distribution percentages',
                                                        items: {
                                                            type: 'object',
                                                            properties: {
                                                                name: { type: 'string', example: 'Flash Drive' },
                                                                value: { type: 'number', example: 23 },
                                                                orders: { type: 'integer', example: 1 }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    },
                                    example: {
                                        type: 'sales_report',
                                        dateRange: 'From 2025-01-01 to 2025-01-31',
                                        generatedAt: '2025-11-23T00:00:00.000Z',
                                        summary: {
                                            totalOrders: 30,
                                            totalQuantity: 868,
                                            deliveryRate: 51.6,
                                            deliveredOrders: 16,
                                            pendingOrders: 14,
                                            topCustomer: 'StorageHub',
                                            topProduct: 'Flash Drive',
                                            uniqueProducts: 25,
                                            uniqueCustomers: 30,
                                            averageOrderSize: 28.93
                                        },
                                        data: {
                                            monthlyTrend: [
                                                { month: 'Jan 2025', orders: 30, quantity: 868, delivered: 16 }
                                            ],
                                            topCustomers: [
                                                { name: 'StorageHub', quantity: 200, orders: 1 }
                                            ],
                                            topProducts: [
                                                { name: 'Flash Drive', quantity: 200, orders: 1 }
                                            ],
                                            deliveryStatus: [
                                                { name: 'Delivered', value: 16, percentage: 51.6 },
                                                { name: 'Pending', value: 14, percentage: 48.4 }
                                            ],
                                            productDistribution: [
                                                { name: 'Flash Drive', value: 23, orders: 1 }
                                            ]
                                        }
                                    }
                                }
                            }
                        },
                        '500': {
                            description: 'Server error',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: {
                                            success: { type: 'boolean', example: false },
                                            error: { type: 'string', example: 'Database connection failed' }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },
            '/api/sales/all': {
                get: {
                    summary: 'Get all sales records',
                    responses: {
                        '200': {
                            description: 'List of all sales records'
                        }
                    }
                }
            },
            '/api/sales/by-product': {
                get: {
                    summary: 'Get sales statistics by product',
                    responses: {
                        '200': {
                            description: 'Product-wise sales statistics'
                        }
                    }
                }
            },
            '/api/sales/by-customer': {
                get: {
                    summary: 'Get sales statistics by customer',
                    responses: {
                        '200': {
                            description: 'Customer-wise sales statistics'
                        }
                    }
                }
            },
            '/api/sales/delivery-status': {
                get: {
                    summary: 'Get delivery status summary',
                    responses: {
                        '200': {
                            description: 'Delivery status breakdown'
                        }
                    }
                }
            },
            '/api/orders/create': {
                post: {
                    summary: 'Create a new sales order',
                    description: `**When to use this tool:**
- User wants to place a new order
- User says "I want to order X units of Y"
- User requests to create an order for a customer
- User asks to add a new sale to the system

**What this tool does:**
Creates a new order record in the database with customer, product, quantity, and delivery date.

**Important:**
- Customer and product names should be clear and specific
- Quantity must be a positive integer
- Tentative delivery date is optional (YYYY-MM-DD format)
- Order will be marked as "Pending" by default`,
                    operationId: 'createOrder',
                    tags: ['Order Management'],
                    requestBody: {
                        required: true,
                        description: 'Order details',
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    required: ['customer', 'product', 'quantity'],
                                    properties: {
                                        customer: {
                                            type: 'string',
                                            description: 'Customer name or company',
                                            example: 'TechCorp Inc'
                                        },
                                        product: {
                                            type: 'string',
                                            description: 'Product name',
                                            example: 'Laptop'
                                        },
                                        quantity: {
                                            type: 'integer',
                                            description: 'Quantity to order (must be positive)',
                                            example: 50,
                                            minimum: 1
                                        },
                                        tentativeDeliveryDate: {
                                            type: 'string',
                                            format: 'date',
                                            description: 'Optional tentative delivery date in YYYY-MM-DD format',
                                            example: '2025-02-15',
                                            pattern: '^\\d{4}-\\d{2}-\\d{2}$'
                                        }
                                    }
                                },
                                examples: {
                                    simpleOrder: {
                                        summary: 'Simple order without delivery date',
                                        value: {
                                            customer: 'TechCorp Inc',
                                            product: 'Laptop',
                                            quantity: 50
                                        }
                                    },
                                    orderWithDelivery: {
                                        summary: 'Order with tentative delivery date',
                                        value: {
                                            customer: 'StorageHub',
                                            product: 'Flash Drive',
                                            quantity: 200,
                                            tentativeDeliveryDate: '2025-02-15'
                                        }
                                    }
                                }
                            }
                        }
                    },
                    responses: {
                        '200': {
                            description: 'Order created successfully',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: {
                                            success: {
                                                type: 'boolean',
                                                example: true
                                            },
                                            message: {
                                                type: 'string',
                                                example: 'Order created successfully'
                                            },
                                            order: {
                                                type: 'object',
                                                description: 'Created order details',
                                                properties: {
                                                    id: {
                                                        type: 'string',
                                                        description: 'Unique order ID'
                                                    },
                                                    customer: {
                                                        type: 'string',
                                                        description: 'Customer name'
                                                    },
                                                    product: {
                                                        type: 'string',
                                                        description: 'Product name'
                                                    },
                                                    quantity: {
                                                        type: 'integer',
                                                        description: 'Order quantity'
                                                    },
                                                    tentative_delivery_date: {
                                                        type: 'string',
                                                        format: 'date',
                                                        description: 'Tentative delivery date',
                                                        nullable: true
                                                    },
                                                    delivered: {
                                                        type: 'boolean',
                                                        description: 'Delivery status (always false for new orders)'
                                                    },
                                                    requested_date: {
                                                        type: 'string',
                                                        format: 'date',
                                                        description: 'Date order was requested'
                                                    }
                                                }
                                            }
                                        }
                                    },
                                    example: {
                                        success: true,
                                        message: 'Order created successfully',
                                        order: {
                                            id: '123e4567-e89b-12d3-a456-426614174000',
                                            customer: 'TechCorp Inc',
                                            product: 'Laptop',
                                            quantity: 50,
                                            tentative_delivery_date: '2025-02-15',
                                            delivered: false,
                                            requested_date: '2025-01-23'
                                        }
                                    }
                                }
                            }
                        },
                        '400': {
                            description: 'Invalid request - missing required fields or invalid data',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: {
                                            success: {
                                                type: 'boolean',
                                                example: false
                                            },
                                            error: {
                                                type: 'string',
                                                example: 'Missing required fields: customer, product, quantity'
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        '500': {
                            description: 'Server error during order creation',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: {
                                            success: {
                                                type: 'boolean',
                                                example: false
                                            },
                                            error: {
                                                type: 'string',
                                                example: 'Database error'
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    };

    res.json(spec);
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log('\n' + '='.repeat(60));
    console.log('🚀 Sales Analysis API (Supabase) is running!');
    console.log('='.repeat(60));
    console.log(`📊 Health Check:  http://localhost:${PORT}/api/health`);
    console.log(`📄 OpenAPI Spec:  http://localhost:${PORT}/api/openapi.json`);
    console.log(`📈 All Sales:     http://localhost:${PORT}/api/sales/all`);
    console.log(`🎯 By Product:    http://localhost:${PORT}/api/sales/by-product`);
    console.log(`👥 By Customer:   http://localhost:${PORT}/api/sales/by-customer`);
    console.log(`✅ Delivery:      http://localhost:${PORT}/api/sales/delivery-status`);
    console.log('='.repeat(60));
    console.log('\n💡 Import OpenAPI spec into watsonx Orchestrate!');
    console.log(`   URL: http://localhost:${PORT}/api/openapi.json\n`);
});