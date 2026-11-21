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

// 1. Trust reverse proxy (for accurate IP extraction behind load balancers/proxies)
app.set('trust proxy', 1);

// 2. Security Headers (Helmet)
app.use(helmetSecurity());

// 3. Strict CORS Allowlist
app.use(corsHandler());

// 4. Body Parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 5. Request Logging & Correlation ID
app.use(requestLogger());

// 6. Global API Rate Limiting
app.use('/api', apiLimiter);

// 7. Root Health probe (for load balancers expecting /health)
app.use('/health', healthRoutes);

// 8. API v1 Routes
app.use('/api/v1', v1Router);

// 9. Legacy Route Redirect / Notice (Gracefully inform clients to use /api/v1)
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/v1')) {
    return res.status(308).json({
      success: false,
      error: {
        code: 'API_VERSION_REQUIRED',
        message: 'Legacy endpoint path. All APIs are strictly mounted under /api/v1'
      }
    });
  }
  next();
});

// 10. 404 Not Found Handler
app.use(notFoundHandler);

// 11. Centralized Error Handler
app.use(errorHandler);

module.exports = app;
