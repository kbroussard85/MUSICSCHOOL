import { PrismaClient } from '@prisma/client';

/**
 * Prisma Client Singleton pattern for Next.js and serverless runtime.
 * Prevents instantiating excessive client instances during Fast Refresh / HMR in development,
 * which would otherwise exhaust PostgreSQL / Supavisor connection pools.
 */
const prismaClientSingleton = () => {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
  });
};

declare global {
  var prismaGlobal: undefined | ReturnType<typeof prismaClientSingleton>;
}

export const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}
