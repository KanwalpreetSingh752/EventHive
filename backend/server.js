require('dotenv').config();

const app = require('./app');
const prisma = require('./util/prisma');

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be configured before starting the API');
}

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured before starting the API');
}

prisma
  .$connect()
  .then(() => {
    const server = app.listen(port, () => {
      console.log(`EventHive API listening on port ${server.address().port}`);
    });
  })
  .catch((error) => {
    console.error('Failed to connect to PostgreSQL:', error.message);
    process.exitCode = 1;
  });
