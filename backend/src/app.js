/**
 * Express Application Setup
 * 
 * Configures security headers, CORS allowlist, request logging, rate limiting,
 * routes (/api/v1), 404 handler, and centralized error handling.
 * 
 * Separated from server.listen() for seamless, isolated unit/integration testing.
 */

const express = require('express');
const { helmetSecurity, corsHandler } = require('./middleware/security');
const { requestLogger } = require('./middleware/requestLogger');
const { apiLimiter } = require('./middleware/rateLimiter');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const v1Router = require('./routes/index');
const healthRoutes = require('./routes/health');

const app = express();

// 1. Trust reverse proxy (Configured for standard single-hop or deployment topology)
app.set('trust proxy', 1);

// 2. Security Headers (Helmet)
app.use(helmetSecurity());

// 3. Strict CORS Allowlist
app.use(corsHandler());

// 4. Body Parsing (CommandCode SEC-P2A-009: Tightened from 10mb to 1mb for JSON APIs)
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 5. Request Logging & Correlation ID
app.use(requestLogger());

// 6. Global API Rate Limiting
app.use('/api', apiLimiter);

// 7. Root Health probe (for load balancers expecting /health)
app.use('/health', healthRoutes);

// 8. API v1 Routes
app.use('/api/v1', v1Router);

// 9. Legacy Route Version Check (Codex F-04: Return HTTP 400 with documented error code)
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/v1')) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'API_VERSION_REQUIRED',
        message: 'API version prefix required. All endpoints must be accessed via /api/v1'
      },
      requestId: req.id || 'unknown'
    });
  }
  next();
});

// 10. 404 Not Found Handler
app.use(notFoundHandler);

// 11. Centralized Error Handler
app.use(errorHandler);

module.exports = app;
