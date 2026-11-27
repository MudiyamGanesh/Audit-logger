/**
 * Root Server Delegation Shim
 * 
 * Preserves backwards compatibility with npm start / nodemon configurations
 * by delegating to the modularized backend/src/server.js entrypoint.
 */

require('./src/server');
