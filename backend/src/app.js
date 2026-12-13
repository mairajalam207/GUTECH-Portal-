import { randomUUID } from 'node:crypto';
import express from 'express';
import { ApiError, sendApiError } from './middleware/apiErrors.js';
import { requireMutationOrigin } from './middleware/requestValidation.js';
import { authRoutes } from './routes/auth.js';
import { staffRecordRoutes } from './routes/staffRecords.js';
import { staffRegistrationRoutes } from './routes/staffRegistrations.js';
import { studentCourseRoutes } from './routes/studentCourses.js';
import { studentProfileRoutes } from './routes/studentProfile.js';
import { studentRecordRoutes } from './routes/studentRecords.js';

export function createApp(config, dependencies) {
  const { appOrigin } = config;
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');

  app.use('/api', (req, res, next) => {
    res.locals.requestId = randomUUID();
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Request-Id': res.locals.requestId,
    });
    next();
  });
  app.use('/api', requireMutationOrigin(appOrigin), express.json({ limit: '16kb', inflate: false }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  if (dependencies) {
    app.use('/api', authRoutes(config, dependencies));
    app.use('/api/student', studentCourseRoutes(config, dependencies));
    app.use('/api/student/profile', studentProfileRoutes(config, dependencies));
    app.use('/api/student/records', studentRecordRoutes(config, dependencies));
    app.use('/api/staff/records', staffRecordRoutes(config, dependencies));
    app.use('/api/staff/registrations', staffRegistrationRoutes(config, dependencies));
  }
  app.use((req, res, next) => next(new ApiError('NOT_FOUND')));
  app.use(sendApiError);
  return app;
}
