/**
 * AutoApply AI — ML Service Client
 * Calls the Python FastAPI ML service
 */
const axios = require('axios');
const logger = require('../utils/logger');

const mlClient = axios.create({
  baseURL: process.env.ML_SERVICE_URL || 'http://localhost:8001',
  timeout: 120000, // 2 min for browser automation
});

mlClient.interceptors.response.use(
  res => res,
  err => {
    logger.error('ML Service error', {
      url: err.config?.url,
      status: err.response?.status,
      data: err.response?.data,
    });
    throw err;
  }
);

module.exports = mlClient;
