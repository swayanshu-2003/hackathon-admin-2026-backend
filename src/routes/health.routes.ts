import { Router } from 'express';
import { HealthController } from '../controllers/health.controller';

const healthRouter = Router();
const health = new HealthController();

healthRouter.get(
    '/',
    /* #swagger.path = '/health'
       #swagger.tags = ['Health']
       #swagger.summary = 'Health check'
       #swagger.description = 'Returns the API and database connection status.' */
    health.check.bind(health)
);

export default healthRouter;
