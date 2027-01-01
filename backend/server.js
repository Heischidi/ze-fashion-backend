require("dotenv").config();
const express = require("express");
const path = require("path");
const cors = require("cors");
const fs = require("fs");

const app = express();
app.set('trust proxy', 1); // Trust first proxy (Render/Heroku/etc)
const { seed } = require('./migrate');
seed().catch(err => console.error("Migration failed:", err));

const PORT = process.env.PORT || 4000;
const IMAGES_DIR = path.join(__dirname, "images");


const session = require('express-session');
const passport = require('./config/passport');

const allowedOrigins = [
  'https://houseofze.com',
  'https://www.houseofze.com',
  'https://ze-fashion-backend.vercel.app',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/$/, '') : ''
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));
app.use(express.json({
  limit: "10mb",
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true }));

// Session config
app.use(session({
  secret: process.env.JWT_SECRET || 'super_secret_jwt_key_for_ze_fashion_brand_2024_production_ready',
  resave: false,
  saveUninitialized: false
}));

// Passport middleware
app.use(passport.initialize());
app.use(passport.session());

const paymentRoutes = require('./routes/payment');
app.use('/api/payment', paymentRoutes);

// Serve static frontend files and images
// Serve images if available (e.g. uploads), but disable full frontend serving for production API
// app.use("/", express.static(FRONTEND_DIR));
app.use("/images", express.static(IMAGES_DIR));
if (!fs.existsSync(IMAGES_DIR)) {
  // Try to create it silently or ignore
  try { fs.mkdirSync(IMAGES_DIR, { recursive: true }); } catch (e) { }
}

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/palettes', require('./routes/palettes'));
app.use('/api/curations', require('./routes/curations'));
app.use('/api/cms', require('./routes/cms'));
app.use('/api/consultations', require('./routes/consultations'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/wishlist', (req, res) => {
  res.status(410).json({ error: 'Wishlist is disabled for launch' });
});
app.use('/api/profile', require('./routes/profile'));
app.use('/api/waitlist', require('./routes/waitlist'));
app.use('/api/media', require('./routes/media'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/style-assistant', require('./routes/styleAssistant'));

// Health check
app.get("/api/health", (req, res) => res.json({ ok: true }));

// Root route - Just say API is running
app.get("/", (req, res) => {
  res.send("Ze Fashion Backend API is running. Access endpoints at /api/...");
});

app.listen(PORT, () => {
  console.log("Server running on port", PORT);
});
